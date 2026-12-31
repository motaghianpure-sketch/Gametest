import { GameSimulation } from '../shared/simulation.ts';
import type {
  FighterInput,
  HeroStyle,
  LobbyPlayer,
  MatchRuleMode,
  MatchSnapshot,
  RealmId,
  RoomState,
  TeamId,
} from '../shared/types.ts';
import { MAX_PLAYERS_PER_TEAM } from '../shared/types.ts';

type LanPacket =
  | { type: 'hello'; name: string; style: HeroStyle }
  | { type: 'welcome'; playerId: string; room: RoomState }
  | { type: 'room_state'; room: RoomState }
  | { type: 'switch_team'; team: TeamId }
  | { type: 'change_style'; style: HeroStyle }
  | { type: 'match_started'; playerId: string; snapshot: MatchSnapshot }
  | { type: 'snapshot'; snapshot: MatchSnapshot }
  | { type: 'input'; input: FighterInput };

export interface WifiLanCallbacks {
  onRoomState: (room: RoomState, localPlayerId: string) => void;
  onMatchStarted: (localPlayerId: string, snapshot: MatchSnapshot) => void;
  onSnapshot: (snapshot: MatchSnapshot) => void;
  onStatus?: (message: string) => void;
  onError?: (message: string) => void;
  onDisconnected?: () => void;
}

interface HostPeerSlot {
  slotId: string;
  playerId: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  connected: boolean;
}

function encodeSignal(prefix: 'O' | 'A', desc: RTCSessionDescriptionInit): string {
  const payload = JSON.stringify({ t: desc.type, s: desc.sdp });
  const bytes = new TextEncoder().encode(payload);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `CHOGAN-${prefix}:${btoa(bin)}`;
}

function decodeSignal(code: string): RTCSessionDescriptionInit {
  const trimmed = code.trim();
  const colonIdx = trimmed.indexOf(':');
  const b64 = colonIdx >= 0 ? trimmed.slice(colonIdx + 1).trim() : trimmed;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as {
    t: RTCSdpType;
    s: string;
  };
  if (!parsed || !parsed.t || !parsed.s) {
    throw new Error('کد اتصال وای‌فای نامعتبر است.');
  }
  return { type: parsed.t, sdp: parsed.s };
}

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 1100): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      window.clearTimeout(timer);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
    pc.addEventListener('icegatheringstatechange', onState);
    const timer = window.setTimeout(done, timeoutMs);
  });
}

/**
 * Real offline Wi-Fi Direct / LAN P2P multiplayer engine over WebRTC DataChannel
 * (iceServers: [] -> gathers local Wi-Fi / Personal Hotspot candidates with zero internet!)
 */
class WifiLanClient {
  private role: 'none' | 'host' | 'guest' = 'none';
  private callbacks: WifiLanCallbacks | null = null;
  private localPlayerId = 'wifi_host';
  private room: RoomState | null = null;

  // Host state
  private hostPeers = new Map<string, HostPeerSlot>();
  private nextSlotNum = 1;
  private sim: GameSimulation | null = null;
  private simLoopId: number | null = null;

  // Guest state
  private guestPc: RTCPeerConnection | null = null;
  private guestDc: RTCDataChannel | null = null;
  private guestName = 'مهمان وای‌فای';
  private guestStyle: HeroStyle = 'beanie';

  public isActive(): boolean {
    return this.role !== 'none';
  }

  public isHost(): boolean {
    return this.role === 'host';
  }

  public getRoom(): RoomState | null {
    return this.room;
  }

  public getLocalPlayerId(): string {
    return this.localPlayerId;
  }

  public createHostSession(
    hostName: string,
    hostStyle: HeroStyle,
    realm: RealmId,
    teamSize: number,
    callbacks: WifiLanCallbacks,
    ruleMode: MatchRuleMode = 'classic'
  ): RoomState {
    this.disconnect();
    this.role = 'host';
    this.callbacks = callbacks;
    this.localPlayerId = 'wifi_host';
    const clampedSize = Math.max(1, Math.min(MAX_PLAYERS_PER_TEAM, Math.floor(teamSize || 2)));
    const safeStyle: HeroStyle = hostStyle === 'custom' ? 'beanie' : hostStyle;

    this.room = {
      code: 'WIFI',
      hostId: this.localPlayerId,
      realm,
      ruleMode,
      teamSize: clampedSize,
      status: 'lobby',
      players: [
        {
          id: this.localPlayerId,
          name: hostName.trim().slice(0, 18) || 'میزبان وای‌فای',
          team: 'blue',
          style: safeStyle,
          isHost: true,
        },
      ],
    };
    this.callbacks.onRoomState(this.cloneRoom(), this.localPlayerId);
    return this.cloneRoom();
  }

  public async createInviteOffer(): Promise<{ slotId: string; offerCode: string }> {
    if (this.role !== 'host' || !this.room) {
      throw new Error('ابتدا اتاق وای‌فای را بسازید.');
    }
    if (this.room.players.length >= this.room.teamSize * 2) {
      throw new Error('ظرفیت تیم‌های اتاق وای‌فای تکمیل است.');
    }

    const slotId = `slot_${this.nextSlotNum++}`;
    const playerId = `wifi_p_${this.nextSlotNum}`;
    const pc = new RTCPeerConnection({ iceServers: [] });
    const dc = pc.createDataChannel('chogan_lan', { ordered: true });

    const slot: HostPeerSlot = {
      slotId,
      playerId,
      pc,
      dc,
      connected: false,
    };
    this.hostPeers.set(slotId, slot);

    dc.onopen = () => {
      slot.connected = true;
      this.callbacks?.onStatus?.('یک دوست از طریق وای‌فای متصل شد!');
    };

    dc.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      try {
        const msg = JSON.parse(ev.data) as LanPacket;
        this.handleHostPacket(slot, msg);
      } catch {
        // ignore malformed packet
      }
    };

    dc.onclose = () => {
      this.removeHostPeer(slotId);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.removeHostPeer(slotId);
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc);

    if (!pc.localDescription) {
      throw new Error('ساخت کد دعوت وای‌فای ناموفق بود.');
    }
    return { slotId, offerCode: encodeSignal('O', pc.localDescription) };
  }

  public async acceptGuestAnswer(slotId: string, answerCode: string): Promise<void> {
    const slot = this.hostPeers.get(slotId);
    if (!slot) {
      throw new Error('دعوت‌نامه فعال پیدا نشد. دوباره کد دعوت بسازید.');
    }
    const desc = decodeSignal(answerCode);
    await slot.pc.setRemoteDescription(desc);
  }

  public async joinWithOffer(
    offerCode: string,
    playerName: string,
    style: HeroStyle,
    callbacks: WifiLanCallbacks
  ): Promise<string> {
    this.disconnect();
    this.role = 'guest';
    this.callbacks = callbacks;
    this.guestName = playerName.trim().slice(0, 18) || 'بازیکن وای‌فای';
    this.guestStyle = style === 'custom' ? 'beanie' : style;

    const offerDesc = decodeSignal(offerCode);
    const pc = new RTCPeerConnection({ iceServers: [] });
    this.guestPc = pc;

    pc.ondatachannel = (ev) => {
      const dc = ev.channel;
      this.guestDc = dc;
      dc.onopen = () => {
        this.sendToHost({
          type: 'hello',
          name: this.guestName,
          style: this.guestStyle,
        });
        this.callbacks?.onStatus?.('اتصال وای‌فای برقرار شد!');
      };
      dc.onmessage = (msgEv) => {
        if (typeof msgEv.data !== 'string') return;
        try {
          const msg = JSON.parse(msgEv.data) as LanPacket;
          this.handleGuestPacket(msg);
        } catch {
          // ignore
        }
      };
      dc.onclose = () => {
        this.callbacks?.onDisconnected?.();
      };
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.callbacks?.onDisconnected?.();
      }
    };

    await pc.setRemoteDescription(offerDesc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc);

    if (!pc.localDescription) {
      throw new Error('ساخت کد پاسخ وای‌فای ناموفق بود.');
    }
    return encodeSignal('A', pc.localDescription);
  }

  public setRealm(realm: RealmId): void {
    if (this.role !== 'host' || !this.room || this.room.status === 'playing') return;
    this.room.realm = realm;
    this.broadcastRoomState();
  }

  public setRuleMode(ruleMode: MatchRuleMode): void {
    if (this.role !== 'host' || !this.room || this.room.status === 'playing') return;
    this.room.ruleMode = ruleMode;
    this.broadcastRoomState();
  }

  public setTeamSize(size: number): void {
    if (this.role !== 'host' || !this.room || this.room.status === 'playing') return;
    const clamped = Math.max(1, Math.min(MAX_PLAYERS_PER_TEAM, Math.floor(size || 2)));
    const blueCount = this.room.players.filter((p) => p.team === 'blue').length;
    const redCount = this.room.players.filter((p) => p.team === 'red').length;
    if (clamped < Math.max(blueCount, redCount)) return;
    this.room.teamSize = clamped;
    this.broadcastRoomState();
  }

  public switchTeam(team: TeamId): void {
    if (this.role === 'host' && this.room && this.room.status !== 'playing') {
      this.applySwitchTeam(this.localPlayerId, team);
    } else if (this.role === 'guest') {
      this.sendToHost({ type: 'switch_team', team });
    }
  }

  public changeStyle(style: HeroStyle): void {
    const safeStyle: HeroStyle = style === 'custom' ? 'beanie' : style;
    if (this.role === 'host' && this.room) {
      const me = this.room.players.find((p) => p.id === this.localPlayerId);
      if (me) {
        me.style = safeStyle;
        this.broadcastRoomState();
      }
    } else if (this.role === 'guest') {
      this.guestStyle = safeStyle;
      this.sendToHost({ type: 'change_style', style: safeStyle });
    }
  }

  public startHostMatch(): void {
    if (this.role !== 'host' || !this.room) return;
    this.stopSimLoop();
    this.room.status = 'playing';
    this.sim = new GameSimulation('normal');
    this.sim.initMatch(
      this.room.players,
      this.room.realm,
      this.room.teamSize,
      this.room.ruleMode ?? 'classic'
    );
    const initialSnap = this.sim.getSnapshot(true);

    this.broadcastRoomState();
    for (const slot of this.hostPeers.values()) {
      if (slot.dc && slot.dc.readyState === 'open') {
        this.sendToPeer(slot, {
          type: 'match_started',
          playerId: slot.playerId,
          snapshot: initialSnap,
        });
      }
    }
    this.callbacks?.onMatchStarted(this.localPlayerId, initialSnap);

    this.simLoopId = window.setInterval(() => {
      if (!this.sim || !this.room) return;
      const snap = this.sim.step(0.05);
      this.callbacks?.onSnapshot(snap);
      const packet = JSON.stringify({ type: 'snapshot', snapshot: snap } satisfies LanPacket);
      for (const slot of this.hostPeers.values()) {
        if (slot.dc && slot.dc.readyState === 'open') {
          try {
            slot.dc.send(packet);
          } catch {
            // peer busy
          }
        }
      }
      if (snap.winner) {
        this.room.status = 'lobby';
        this.stopSimLoop();
        this.broadcastRoomState();
      }
    }, 50);
  }

  public sendInput(input: FighterInput): void {
    if (this.role === 'host') {
      this.sim?.setInput(this.localPlayerId, input);
    } else if (this.role === 'guest') {
      this.sendToHost({ type: 'input', input });
    }
  }

  public disconnect(): void {
    this.stopSimLoop();
    for (const slot of this.hostPeers.values()) {
      try {
        slot.dc?.close();
        slot.pc.close();
      } catch {
        // ignore
      }
    }
    this.hostPeers.clear();
    if (this.guestDc) {
      try {
        this.guestDc.close();
      } catch {
        // ignore
      }
      this.guestDc = null;
    }
    if (this.guestPc) {
      try {
        this.guestPc.close();
      } catch {
        // ignore
      }
      this.guestPc = null;
    }
    this.sim = null;
    this.room = null;
    this.role = 'none';
  }

  private stopSimLoop(): void {
    if (this.simLoopId !== null) {
      window.clearInterval(this.simLoopId);
      this.simLoopId = null;
    }
  }

  private handleHostPacket(slot: HostPeerSlot, msg: LanPacket): void {
    if (!this.room) return;
    if (msg.type === 'hello') {
      const existing = this.room.players.find((p) => p.id === slot.playerId);
      if (!existing) {
        const blueCount = this.room.players.filter((p) => p.team === 'blue').length;
        const redCount = this.room.players.filter((p) => p.team === 'red').length;
        const assignedTeam: TeamId =
          redCount < this.room.teamSize && redCount <= blueCount
            ? 'red'
            : blueCount < this.room.teamSize
              ? 'blue'
              : 'red';
        const player: LobbyPlayer = {
          id: slot.playerId,
          name: msg.name.trim().slice(0, 18) || 'دوست وای‌فای',
          team: assignedTeam,
          style: msg.style === 'custom' ? 'beanie' : msg.style,
          isHost: false,
        };
        this.room.players.push(player);
      }
      this.sendToPeer(slot, {
        type: 'welcome',
        playerId: slot.playerId,
        room: this.cloneRoom(),
      });
      this.broadcastRoomState();
    } else if (msg.type === 'switch_team' && this.room.status !== 'playing') {
      this.applySwitchTeam(slot.playerId, msg.team);
    } else if (msg.type === 'change_style') {
      const p = this.room.players.find((pl) => pl.id === slot.playerId);
      if (p) {
        p.style = msg.style === 'custom' ? 'beanie' : msg.style;
        this.broadcastRoomState();
      }
    } else if (msg.type === 'input' && this.sim) {
      this.sim.setInput(slot.playerId, msg.input);
    }
  }

  private handleGuestPacket(msg: LanPacket): void {
    if (msg.type === 'welcome') {
      this.localPlayerId = msg.playerId;
      this.room = msg.room;
      this.callbacks?.onRoomState(msg.room, this.localPlayerId);
    } else if (msg.type === 'room_state') {
      this.room = msg.room;
      this.callbacks?.onRoomState(msg.room, this.localPlayerId);
    } else if (msg.type === 'match_started') {
      this.localPlayerId = msg.playerId;
      this.callbacks?.onMatchStarted(msg.playerId, msg.snapshot);
    } else if (msg.type === 'snapshot') {
      this.callbacks?.onSnapshot(msg.snapshot);
    }
  }

  private applySwitchTeam(playerId: string, team: TeamId): void {
    if (!this.room) return;
    const targetCount = this.room.players.filter((p) => p.team === team).length;
    if (targetCount >= this.room.teamSize) return;
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;
    player.team = team;
    this.broadcastRoomState();
  }

  private removeHostPeer(slotId: string): void {
    const slot = this.hostPeers.get(slotId);
    if (!slot) return;
    this.hostPeers.delete(slotId);
    try {
      slot.dc?.close();
      slot.pc.close();
    } catch {
      // ignore
    }
    if (this.room) {
      this.room.players = this.room.players.filter((p) => p.id !== slot.playerId);
      this.broadcastRoomState();
    }
  }

  private broadcastRoomState(): void {
    if (!this.room) return;
    const cloned = this.cloneRoom();
    this.callbacks?.onRoomState(cloned, this.localPlayerId);
    const packet = JSON.stringify({ type: 'room_state', room: cloned } satisfies LanPacket);
    for (const slot of this.hostPeers.values()) {
      if (slot.dc && slot.dc.readyState === 'open') {
        try {
          slot.dc.send(packet);
        } catch {
          // ignore
        }
      }
    }
  }

  private sendToPeer(slot: HostPeerSlot, packet: LanPacket): void {
    if (slot.dc && slot.dc.readyState === 'open') {
      try {
        slot.dc.send(JSON.stringify(packet));
      } catch {
        // ignore
      }
    }
  }

  private sendToHost(packet: LanPacket): void {
    if (this.guestDc && this.guestDc.readyState === 'open') {
      try {
        this.guestDc.send(JSON.stringify(packet));
      } catch {
        // ignore
      }
    }
  }

  private cloneRoom(): RoomState {
    if (!this.room) {
      return {
        code: 'WIFI',
        hostId: this.localPlayerId,
        realm: 'glacier',
        teamSize: 2,
        status: 'lobby',
        players: [],
      };
    }
    return {
      ...this.room,
      players: this.room.players.map((p) => ({ ...p })),
    };
  }
}

export const wifiLanClient = new WifiLanClient();
