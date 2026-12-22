import Peer, { type DataConnection } from 'peerjs';
import type {
  Bullet,
  Explosion,
  Grenade,
  Mine,
  NukePuck,
  Player,
  PlayerInput,
  PodEntity,
  PodSpawner,
  Pole,
  RoundPhase,
  TntPack,
  WeaponPack,
} from './types';

export type NetRole = 'none' | 'host' | 'guest';

export interface ArenaSnapshot {
  arenaName: string;
  /** Compact 24x14 string of '1' (solid) and '0' (empty) */
  tileMask: string;
  poles: Pole[];
  spawners: Array<{ side: PodSpawner['side']; x: number; y: number }>;
}

export interface NetEventSfx {
  name: string;
  flag?: boolean;
}

export interface WorldSnapshot {
  tick: number;
  time: number;
  phase: RoundPhase;
  roundNumber: number;
  winTarget: number;
  scores: [number, number];
  winnerId: 0 | 1 | null;
  roundBanner: string;
  roundSubtext: string;
  seriesLine: string;
  players: [Player, Player];
  spawnerStates: Array<{ openAmount: number; chargeTimer: number }>;
  pods: PodEntity[];
  bullets: Bullet[];
  mines: Mine[];
  tnts: TntPack[];
  grenades: Grenade[];
  pucks: NukePuck[];
  explosions: Explosion[];
  destroyedTiles: Array<[number, number]>;
  sfx: NetEventSfx[];
  splashes: Array<[number, number, number]>;
  texts: Array<{ x: number; y: number; text: string; color: string }>;
  shakeStrength: number;
  shakeTime: number;
}

export interface GuestInputPacket {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpSeq: number;
  actionSeq: number;
}

export interface LobbyState {
  hostName: string;
  guestName: string | null;
  weaponPack: WeaponPack;
  winTarget: number;
}

export type NetMessage =
  | { type: 'hello'; name: string; profileId: string }
  | { type: 'lobby'; lobby: LobbyState }
  | { type: 'arena'; arena: ArenaSnapshot }
  | { type: 'state'; world: WorldSnapshot }
  | { type: 'input'; input: GuestInputPacket }
  | { type: 'ping'; t: number }
  | { type: 'pong'; t: number }
  | { type: 'rematch' };

const ROOM_PREFIX = 'mduel-room-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

export function buildInviteUrl(code: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', code);
  return url.toString();
}

export interface NetCallbacks {
  onStatus: (status: string, isError?: boolean) => void;
  onPeerConnected: (role: NetRole) => void;
  onPeerDisconnected: (reason: string) => void;
  onLobbyUpdate: (lobby: LobbyState) => void;
  onGuestHello: (name: string, profileId: string) => void;
  onArenaSnapshot: (arena: ArenaSnapshot) => void;
  onWorldSnapshot: (world: WorldSnapshot) => void;
  onRematchRequest: () => void;
  onPingUpdate: (ms: number) => void;
}

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

/**
 * Jackbox-style 4-letter Room Code P2P Multiplayer over WebRTC (PeerJS).
 * Zero backend server required — works directly on GitHub Pages!
 */
export class OnlineSession {
  public role: NetRole = 'none';
  public roomCode = '';
  public connected = false;
  public pingMs = 0;

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: NetCallbacks;
  private pingInterval: number | null = null;

  // Host receives guest input with sequence numbers so taps are never dropped
  private remoteHeld = { left: false, right: false, up: false, down: false };
  private lastProcessedJumpSeq = 0;
  private lastProcessedActionSeq = 0;
  private latestJumpSeq = 0;
  private latestActionSeq = 0;

  // Guest tracks its own monotonic press counters
  private localJumpSeq = 0;
  private localActionSeq = 0;
  private lastSentInputKey = '';
  private lastInputSendAt = 0;

  constructor(callbacks: NetCallbacks) {
    this.callbacks = callbacks;
  }

  public hostRoom(retryCount = 0): void {
    this.disconnect(false);
    this.role = 'host';
    this.roomCode = generateRoomCode();
    this.callbacks.onStatus('Opening room...');

    const peer = new Peer(`${ROOM_PREFIX}${this.roomCode}`, {
      config: ICE_CONFIG,
      debug: 0,
    });
    this.peer = peer;

    peer.on('open', () => {
      this.callbacks.onStatus(`Room ${this.roomCode} ready! Waiting for challenger...`);
    });

    peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      const type = (err as { type?: string }).type ?? '';
      if (type === 'unavailable-id' && retryCount < 4) {
        this.hostRoom(retryCount + 1);
        return;
      }
      this.callbacks.onStatus(`Connection error: ${err.message || type || 'network issue'}`, true);
    });
  }

  public joinRoom(rawCode: string, guestName: string, profileId: string): void {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      this.callbacks.onStatus('Enter a 4-letter room code!', true);
      return;
    }

    this.disconnect(false);
    this.role = 'guest';
    this.roomCode = code;
    this.callbacks.onStatus(`Joining room ${code}...`);

    const peer = new Peer({
      config: ICE_CONFIG,
      debug: 0,
    });
    this.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(`${ROOM_PREFIX}${code}`, {
        reliable: true,
        serialization: 'json',
      });
      this.attachConnection(conn, () => {
        this.send({ type: 'hello', name: guestName, profileId });
      });
    });

    peer.on('error', (err) => {
      const type = (err as { type?: string }).type ?? '';
      if (type === 'peer-unavailable') {
        this.callbacks.onStatus(`Room "${code}" not found — check the 4-letter code!`, true);
      } else {
        this.callbacks.onStatus(`Connection error: ${err.message || type || 'unable to connect'}`, true);
      }
    });
  }

  private attachConnection(conn: DataConnection, onOpenExtra?: () => void): void {
    this.conn = conn;

    conn.on('open', () => {
      this.connected = true;
      this.remoteHeld = { left: false, right: false, up: false, down: false };
      this.lastProcessedJumpSeq = 0;
      this.lastProcessedActionSeq = 0;
      this.latestJumpSeq = 0;
      this.latestActionSeq = 0;
      this.localJumpSeq = 0;
      this.localActionSeq = 0;

      onOpenExtra?.();
      this.startPingLoop();
      this.callbacks.onPeerConnected(this.role);
    });

    conn.on('data', (raw) => {
      const msg = raw as NetMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      switch (msg.type) {
        case 'hello':
          this.callbacks.onGuestHello(msg.name, msg.profileId);
          break;
        case 'lobby':
          this.callbacks.onLobbyUpdate(msg.lobby);
          break;
        case 'arena':
          this.callbacks.onArenaSnapshot(msg.arena);
          break;
        case 'state':
          this.callbacks.onWorldSnapshot(msg.world);
          break;
        case 'input':
          this.remoteHeld.left = msg.input.left;
          this.remoteHeld.right = msg.input.right;
          this.remoteHeld.up = msg.input.up;
          this.remoteHeld.down = msg.input.down;
          if (msg.input.jumpSeq > this.latestJumpSeq) this.latestJumpSeq = msg.input.jumpSeq;
          if (msg.input.actionSeq > this.latestActionSeq) this.latestActionSeq = msg.input.actionSeq;
          break;
        case 'ping':
          this.send({ type: 'pong', t: msg.t });
          break;
        case 'pong':
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
          this.callbacks.onPingUpdate(this.pingMs);
          break;
        case 'rematch':
          this.callbacks.onRematchRequest();
          break;
      }
    });

    conn.on('close', () => {
      const wasConnected = this.connected;
      this.connected = false;
      this.stopPingLoop();
      if (wasConnected) {
        this.callbacks.onPeerDisconnected('Opponent disconnected.');
      }
    });

    conn.on('error', () => {
      this.callbacks.onStatus('Link hiccup — peer connection error.', true);
    });
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingInterval = window.setInterval(() => {
      if (this.connected) {
        this.send({ type: 'ping', t: performance.now() });
      }
    }, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingInterval !== null) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  public send(msg: NetMessage): void {
    if (this.conn && this.conn.open) {
      this.conn.send(msg);
    }
  }

  /** Guest calls this every fixed tick to stream local controls to Host. */
  public sendGuestInput(input: PlayerInput): void {
    if (!this.connected || this.role !== 'guest') return;
    if (input.jumpPressed) this.localJumpSeq += 1;
    if (input.actionPressed) this.localActionSeq += 1;

    const key = `${input.left ? 1 : 0}${input.right ? 1 : 0}${input.up ? 1 : 0}${input.down ? 1 : 0}:${this.localJumpSeq}:${this.localActionSeq}`;
    const now = performance.now();
    // Send immediately on any change, or heartbeat every 100ms
    if (key !== this.lastSentInputKey || now - this.lastInputSendAt > 100) {
      this.lastSentInputKey = key;
      this.lastInputSendAt = now;
      this.send({
        type: 'input',
        input: {
          left: input.left,
          right: input.right,
          up: input.up,
          down: input.down,
          jumpSeq: this.localJumpSeq,
          actionSeq: this.localActionSeq,
        },
      });
    }
  }

  /** Host calls this every fixed tick to consume Guest's latest controls. */
  public readRemoteGuestInput(): PlayerInput {
    const jumpPressed = this.latestJumpSeq > this.lastProcessedJumpSeq;
    const actionPressed = this.latestActionSeq > this.lastProcessedActionSeq;
    if (jumpPressed) this.lastProcessedJumpSeq = this.latestJumpSeq;
    if (actionPressed) this.lastProcessedActionSeq = this.latestActionSeq;

    return {
      left: this.remoteHeld.left,
      right: this.remoteHeld.right,
      up: this.remoteHeld.up,
      down: this.remoteHeld.down,
      jumpPressed,
      actionPressed,
    };
  }

  public disconnect(notify = false): void {
    this.stopPingLoop();
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // Ignore close errors
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore destroy errors
      }
      this.peer = null;
    }
    const wasConnected = this.connected;
    this.connected = false;
    this.role = 'none';
    this.roomCode = '';
    this.pingMs = 0;
    if (notify && wasConnected) {
      this.callbacks.onPeerDisconnected('Left online room.');
    }
  }
}
