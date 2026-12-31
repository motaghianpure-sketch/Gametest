import {
  ClientMessage,
  FighterInput,
  HeroStyle,
  MatchRuleMode,
  MatchSnapshot,
  RealmId,
  RoomState,
  ServerMessage,
  TeamId,
} from '../shared/types.ts';

export interface NetworkCallbacks {
  onConnected?: (playerId: string) => void;
  onDisconnected?: () => void;
  onRoomState?: (room: RoomState) => void;
  onMatchStarted?: (playerId: string, snapshot: MatchSnapshot) => void;
  onSnapshot?: (snapshot: MatchSnapshot) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: NetworkCallbacks = {};
  public playerId: string | null = null;
  public connected = false;

  private currentUrl: string | null = null;

  public connect(callbacks: NetworkCallbacks, customHostOrUrl?: string): Promise<string> {
    this.callbacks = callbacks;

    if (
      !customHostOrUrl &&
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.playerId
    ) {
      return Promise.resolve(this.playerId);
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let url = `${protocol}//${window.location.host}/ws`;
    if (customHostOrUrl && customHostOrUrl.trim()) {
      const cleaned = customHostOrUrl.trim().replace(/\/+$/, '');
      if (cleaned.startsWith('ws://') || cleaned.startsWith('wss://')) {
        url = cleaned.endsWith('/ws') ? cleaned : `${cleaned}/ws`;
      } else if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
        const wsPref = cleaned.startsWith('https://') ? 'wss://' : 'ws://';
        const bare = cleaned.replace(/^https?:\/\//, '');
        url = bare.endsWith('/ws') ? `${wsPref}${bare}` : `${wsPref}${bare}/ws`;
      } else {
        url = `ws://${cleaned}/ws`;
      }
    }

    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.playerId &&
      this.currentUrl === url
    ) {
      return Promise.resolve(this.playerId);
    }

    this.disconnect();
    this.currentUrl = url;

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;

      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('زمان اتصال به سرور آنلاین به پایان رسید.'));
        }
      }, 6000);

      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'welcome') {
          this.playerId = msg.playerId;
          this.connected = true;
          this.callbacks.onConnected?.(msg.playerId);
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            resolve(msg.playerId);
          }
        } else if (msg.type === 'room_state') {
          this.callbacks.onRoomState?.(msg.room);
        } else if (msg.type === 'match_started') {
          this.playerId = msg.playerId;
          this.callbacks.onMatchStarted?.(msg.playerId, msg.snapshot);
        } else if (msg.type === 'snapshot') {
          this.callbacks.onSnapshot?.(msg.snapshot);
        } else if (msg.type === 'error') {
          this.callbacks.onError?.(msg.message);
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error('اتصال به سرور آنلاین برقرار نشد.'));
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.callbacks.onDisconnected?.();
      };
    });
  }

  public setCallbacks(callbacks: NetworkCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  private send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public createRoom(
    name: string,
    style: HeroStyle,
    realm: RealmId,
    teamSize = 2,
    ruleMode: MatchRuleMode = 'classic'
  ): void {
    this.send({ type: 'create_room', name, style, realm, teamSize, ruleMode });
  }

  public joinRoom(code: string, name: string, style: HeroStyle): void {
    this.send({ type: 'join_room', code, name, style });
  }

  public switchTeam(team: TeamId): void {
    this.send({ type: 'switch_team', team });
  }

  public changeStyle(style: HeroStyle): void {
    this.send({ type: 'change_style', style });
  }

  public changeRealm(realm: RealmId): void {
    this.send({ type: 'change_realm', realm });
  }

  public changeRuleMode(ruleMode: MatchRuleMode): void {
    this.send({ type: 'change_rule_mode', ruleMode });
  }

  public changeTeamSize(teamSize: number): void {
    this.send({ type: 'change_team_size', teamSize });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  public sendInput(input: FighterInput): void {
    this.send({ type: 'input', input });
  }

  public disconnect(): void {
    if (this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      oldWs.onmessage = null;
      oldWs.onerror = null;
      oldWs.onclose = null;
      try {
        oldWs.close();
      } catch {
        // ignore
      }
    }
    this.connected = false;
    this.playerId = null;
    this.currentUrl = null;
  }
}

export const multiplayerClient = new MultiplayerClient();
