import {
  ClientMessage,
  FighterInput,
  HeroStyle,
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

  public connect(callbacks: NetworkCallbacks): Promise<string> {
    this.callbacks = callbacks;

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.playerId) {
      return Promise.resolve(this.playerId);
    }

    this.disconnect();

    return new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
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

  public createRoom(name: string, style: HeroStyle, realm: RealmId): void {
    this.send({ type: 'create_room', name, style, realm });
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
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.playerId = null;
  }
}

export const multiplayerClient = new MultiplayerClient();
