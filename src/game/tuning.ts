/**
 * Marshmallow Duel — Game Feel & Physics Tuning
 *
 * All core numbers live in one place so you can experiment easily!
 * Try tweaking AIR_ACCEL or BUMP_HORIZONTAL to feel how much
 * Marshmallow Duel's "limitations" define its strategy.
 */

export const GAME_WIDTH = 384;
export const GAME_HEIGHT = 224;
export const TILE_SIZE = 16;
export const GRID_COLS = GAME_WIDTH / TILE_SIZE; // 24
export const GRID_ROWS = GAME_HEIGHT / TILE_SIZE; // 14

/** Y coordinate where the bubbling marshmallow pit surface rests. */
export const PIT_SURFACE_Y = GAME_HEIGHT - 26;

/** Fixed simulation step (60 updates per second). */
export const FIXED_DT = 1 / 60;

export const PHYSICS = {
  // Asymmetric gravity (pixels / second^2) — crisp launch, snappy weighty fall!
  GRAVITY: 960, // Base / rising gravity (used for props & rising arcs)
  GRAVITY_FALL: 1380, // Heavier descent kills moon-gravity floatiness
  JUMP_RELEASE_GRAVITY: 1620, // Releasing Jump early produces a crisp short hop
  FAST_FALL_GRAVITY: 1760, // Holding Down mid-air snaps you down fast
  CHUTE_MAX_FALL: 48, // Slow descent when Parachute is deployed
  MAX_FALL_SPEED: 380,

  // Ground movement
  RUN_SPEED: 118,
  GROUND_ACCEL: 1180,
  GROUND_FRICTION: 1050,
  DUCK_FRICTION: 480,

  // Committed jump arc — the iconic Marshmallow Duel limitation!
  // Low AIR_ACCEL means you must commit to your jump trajectory.
  AIR_ACCEL: 165,
  CHUTE_AIR_ACCEL: 560, // Parachute breaks the air-control limitation!
  JUMP_VELOCITY: -294, // ~45px crisp peak height, ~0.56s total airtime
  BOOTS_JUMP_VELOCITY: -386, // Jump Boots ~78px peak height
  POLE_JUMP_VX: 112,
  POLE_JUMP_VY: -258,
  POLE_CLIMB_SPEED: 82,

  // Forgiveness timers (keeps strict physics snappy, not frustrating)
  COYOTE_TIME: 0.065,
  JUMP_BUFFER: 0.085,

  // Player hitbox sizes
  PLAYER_W: 10,
  PLAYER_H: 15,
  PLAYER_DUCK_H: 8, // Half-height: ducks cleanly under horizontal bullets!

  // Bouncy sumo bumping
  BUMP_HORIZONTAL: 152,
  BUMP_VERTICAL: -162,
  STOMP_BOOST_VX: 184,
  STOMP_BOOST_VY: -205,
  DAZE_DURATION: 0.36, // Brief tumble/flail when knocked away
  BUMP_COOLDOWN: 0.16,
  WALL_BOUNCE: 0.55,

  // Grappling Hook
  HOOK_SPEED: 330,
  HOOK_PULL_SPEED: 255,
  HOOK_MAX_TIME: 0.42,
};

export const PICKUP_CONFIG = {
  FIRST_SPAWN_DELAY: 1.8,
  SPAWN_INTERVAL_MIN: 3.4,
  SPAWN_INTERVAL_MAX: 5.6,
  SPAWNER_TELEGRAPH: 0.55,
  MAX_ON_ARENA: 4,
  POD_DRIFT_SPEED: 22,
  POD_LIFETIME: 17,

  GUN_AMMO: 3,
  BULLET_SPEED: 278,
  VOLTS_DURATION: 6.5, // 1000 Volts!
  INVIS_DURATION: 6.5,
  BOOTS_DURATION: 9.0,
  CHUTE_DURATION: 12.0,

  MINE_ARM_TIME: 0.65,
  MINE_TRIGGER_RADIUS: 13,
  EXPLOSION_RADIUS: 34,

  TNT_FUSE: 2.1,
  TNT_RADIUS: 52, // Massive classic T.N.T blast!

  GRENADE_FUSE: 1.55,
  GRENADE_RADIUS: 36,
  GRENADE_THROW_VX: 145,
  GRENADE_THROW_VY: -204,

  PUCK_SPEED: 162,
  PUCK_LIFETIME: 5.2,
};

export const ROUND_CONFIG = {
  MATCHUP_DURATION: 1.65,
  INTRO_DURATION: 0.85,
  OUTRO_DURATION: 2.15, // Time to admire the victory flex & read the series card!
  HITSTOP_BUMP: 0.032,
  HITSTOP_KILL: 0.075,
};
