export type GameMode = 'bot' | 'local' | 'online';
export type BotDifficulty = 'chill' | 'fierce';
export type WeaponPack = 'full12' | 'classic6';

/**
 * The authentic 12 Marshmallow Duel pod weapons/gadgets:
 * Base 6: gun, volts (1000V), invis, mine, tnt, death (Skull)
 * Full 6: boots, grenade, puck, warp, chute, hook
 */
export type PickupKind =
  | 'gun'
  | 'volts'
  | 'invis'
  | 'mine'
  | 'tnt'
  | 'death'
  | 'boots'
  | 'grenade'
  | 'puck'
  | 'warp'
  | 'chute'
  | 'hook';

export type ActiveItemKind = 'gun' | 'mine' | 'tnt' | 'grenade' | 'puck' | 'warp' | 'hook';

export const CLASSIC_6_WEAPONS: PickupKind[] = [
  'gun',
  'volts',
  'invis',
  'mine',
  'tnt',
  'death',
];

export const FULL_12_WEAPONS: PickupKind[] = [
  ...CLASSIC_6_WEAPONS,
  'boots',
  'grenade',
  'puck',
  'warp',
  'chute',
  'hook',
];

export interface PlayerInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  actionPressed: boolean;
}

export interface Pole {
  col: number;
  x: number; // Center X in pixels
  topY: number;
  bottomY: number;
}

export type SpawnerSide = 'top' | 'left' | 'right';

export interface PodSpawner {
  side: SpawnerSide;
  x: number;
  y: number;
  openAmount: number; // 0 = closed pincer, 1 = wide open releasing pod
  chargeTimer: number; // > 0 when telegraphing a pod release
  pendingKind: PickupKind | null;
}

export interface TileCell {
  solid: boolean;
  destructible: boolean;
  variant: number;
}

export interface GrappleHook {
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: 'extending' | 'latched';
  timer: number;
}

export interface Player {
  id: 0 | 1;
  profileId: string;
  name: string;
  color: string;
  glowColor: string;
  x: number; // Center X
  y: number; // Bottom Y (feet position)
  vx: number;
  vy: number;
  facing: -1 | 1;
  alive: boolean;
  deathCause: string;
  fellInPit: boolean;
  sinkTimer: number;
  celebrating: boolean; // Overhead double-arm victory flex!

  // Movement states
  grounded: boolean;
  ducking: boolean;
  onPole: boolean;
  poleCooldown: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dazeTimer: number;
  bumpCooldown: number;
  animTime: number;
  squash: number; // Visual squash & stretch (>1 tall on jump, <1 flat on landing)

  // Held active weapon / gadget
  heldItem: ActiveItemKind | null;
  ammo: number;
  grapple: GrappleHook | null;

  // Active timed power-ups
  voltsTimer: number;
  bootsTimer: number;
  chuteTimer: number;
  chuteOpen: boolean;
  invisTimer: number;
  invisRevealTimer: number;
}

export interface PodEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bobPhase: number;
  age: number;
  spiked: boolean; // Distorted/green-spiked end-of-round pod homage!
}

export interface Bullet {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vx: number;
  life: number;
}

export interface Mine {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vy: number;
  armTimer: number;
  armed: boolean;
  pulsePhase: number;
}

export interface TntPack {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vy: number;
  fuseTimer: number;
}

export interface Grenade {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuseTimer: number;
  spin: number;
}

export interface NukePuck {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  spin: number;
}

export interface Explosion {
  x: number;
  y: number;
  radius: number;
  age: number;
  duration: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  glow?: boolean;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface GooColumn {
  height: number;
  velocity: number;
}

export interface GooBubble {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
}

export type RoundPhase = 'menu' | 'matchup' | 'intro' | 'fighting' | 'round_over' | 'match_over';

export interface HudSnapshot {
  p1Name: string;
  p2Name: string;
  p1Score: number;
  p2Score: number;
  p1Item: string;
  p2Item: string;
  roundNumber: number;
  winTarget: number;
  mode: GameMode;
  phase: RoundPhase;
  winnerId: 0 | 1 | null;
}
