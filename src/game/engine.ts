import { Arena } from './arena';
import { RetroAudio } from './audio';
import { BotBrain } from './bot';
import type { ArenaSnapshot, NetEventSfx, WorldSnapshot } from './net';
import { computeRank, RosterManager } from './roster';
import {
  GAME_WIDTH,
  PHYSICS,
  PICKUP_CONFIG,
  PIT_SURFACE_Y,
  ROUND_CONFIG,
  TILE_SIZE,
} from './tuning';
import {
  CLASSIC_6_WEAPONS,
  FULL_12_WEAPONS,
  type BotDifficulty,
  type Bullet,
  type Explosion,
  type FloatingText,
  type GameMode,
  type Grenade,
  type HudSnapshot,
  type Mine,
  type NukePuck,
  type Particle,
  type PickupKind,
  type Player,
  type PlayerInput,
  type PodEntity,
  type RoundPhase,
  type TntPack,
  type WeaponPack,
} from './types';

export class GameEngine {
  public arena = new Arena();
  public audio = new RetroAudio();
  public bot = new BotBrain();
  public roster = new RosterManager();

  public players: [Player, Player];
  public fighterIds: [string, string] = ['percy', 'clifford'];
  public p2OverrideName: string | null = null;
  public scores: [number, number] = [0, 0];
  public mode: GameMode = 'bot';
  public botDifficulty: BotDifficulty = 'chill';
  public weaponPack: WeaponPack = 'full12';
  public winTarget = 5;
  public roundNumber = 1;
  public phase: RoundPhase = 'menu';
  public phaseTimer = 0;
  public winnerId: 0 | 1 | null = null;
  public roundBanner = '';
  public roundSubtext = '';
  public seriesLine = ''; // Authentic series line: "Clifford leads series, 1 - 0."

  public pods: PodEntity[] = [];
  public bullets: Bullet[] = [];
  public mines: Mine[] = [];
  public tnts: TntPack[] = [];
  public grenades: Grenade[] = [];
  public pucks: NukePuck[] = [];
  public explosions: Explosion[] = [];
  public particles: Particle[] = [];
  public texts: FloatingText[] = [];

  public time = 0;
  public shakeTime = 0;
  public shakeStrength = 0;
  public hitstopTimer = 0;

  // Online sync queues (drained by host when broadcasting 30Hz snapshots)
  public netArenaDirty = false;
  private netTick = 0;
  private netDestroyedTiles: Array<[number, number]> = [];
  private netSfxQueue: NetEventSfx[] = [];
  private netSplashQueue: Array<[number, number, number]> = [];
  private netTextQueue: Array<{ x: number; y: number; text: string; color: string }> = [];

  private nextEntityId = 1;
  private podSpawnTimer = PICKUP_CONFIG.FIRST_SPAWN_DELAY;

  constructor() {
    this.players = [this.createPlayer(0), this.createPlayer(1)];
    this.resetRoundEntities();
  }

  private createPlayer(id: 0 | 1): Player {
    const spawn = this.arena.spawns[id];
    const profile = this.roster.getById(this.fighterIds[id]);
    return {
      id,
      profileId: profile.id,
      name: id === 1 && this.p2OverrideName ? this.p2OverrideName : profile.name,
      color: id === 0 ? '#ff4d6d' : '#38e8ff',
      glowColor: id === 0 ? 'rgba(255,77,109,0.55)' : 'rgba(56,232,255,0.55)',
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: id === 0 ? 1 : -1,
      alive: true,
      deathCause: '',
      fellInPit: false,
      sinkTimer: 0,
      celebrating: false,

      grounded: false,
      ducking: false,
      onPole: false,
      poleCooldown: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dazeTimer: 0,
      bumpCooldown: 0,
      animTime: 0,
      squash: 1,

      heldItem: null,
      ammo: 0,
      grapple: null,

      voltsTimer: 0,
      bootsTimer: 0,
      chuteTimer: 0,
      chuteOpen: false,
      invisTimer: 0,
      invisRevealTimer: 0,
    };
  }

  public startMatch(opts: {
    mode: GameMode;
    difficulty: BotDifficulty;
    winTarget: number;
    weaponPack: WeaponPack;
    p1FighterId: string;
    p2FighterId: string;
    p2OverrideName?: string | null;
  }): void {
    this.audio.unlock();
    this.mode = opts.mode;
    this.botDifficulty = opts.difficulty;
    this.winTarget = opts.winTarget;
    this.weaponPack = opts.weaponPack;
    this.fighterIds = [opts.p1FighterId, opts.p2FighterId];
    this.p2OverrideName = opts.p2OverrideName ?? null;
    this.scores = [0, 0];
    this.roundNumber = 1;
    this.winnerId = null;

    this.arena.generate();
    this.netArenaDirty = true;
    this.resetRoundEntities();

    // Classic Marshmallow Duel matchup splash screen ("Percy vs. Clifford")!
    const p1 = this.roster.getById(this.fighterIds[0]);
    const p2 = this.roster.getById(this.fighterIds[1]);
    const p2Display = this.p2OverrideName ?? p2.name;
    this.phase = 'matchup';
    this.phaseTimer = ROUND_CONFIG.MATCHUP_DURATION;
    this.roundBanner = `${p1.name.toUpperCase()} vs. ${p2Display.toUpperCase()}`;
    this.roundSubtext = `${computeRank(p1)}  •  FIRST TO ${this.winTarget}  •  ${this.p2OverrideName ? 'Challenger' : computeRank(p2)}`;
    this.seriesLine = `${this.weaponPack === 'classic6' ? 'CLASSIC 6 WEAPONS' : 'FULL 12 ARSENAL'}  •  ${this.arena.arenaName}`;
    this.playSfx('roundStart');
  }

  public startNewRound(regenerateArena = true): void {
    if (regenerateArena) {
      this.arena.generate();
      this.netArenaDirty = true;
    }
    this.resetRoundEntities();
    this.phase = 'intro';
    this.phaseTimer = ROUND_CONFIG.INTRO_DURATION;
    this.roundBanner = `ROUND ${this.roundNumber}`;
    this.roundSubtext = this.arena.arenaName;
    this.seriesLine = this.formatSeriesLine();
    this.playSfx('roundStart');
  }

  private resetRoundEntities(): void {
    this.players = [this.createPlayer(0), this.createPlayer(1)];
    this.pods = [];
    this.bullets = [];
    this.mines = [];
    this.tnts = [];
    this.grenades = [];
    this.pucks = [];
    this.explosions = [];
    this.particles = [];
    this.texts = [];
    this.bot.reset();
    this.podSpawnTimer = PICKUP_CONFIG.FIRST_SPAWN_DELAY;
  }

  private formatSeriesLine(): string {
    const p1 = this.players[0].name;
    const p2 = this.players[1].name;
    const [s1, s2] = this.scores;
    if (s1 === 0 && s2 === 0) return 'Series begins.';
    if (s1 === s2) return `Series tied, ${s1} - ${s2}.`;
    if (s1 > s2) return `${p1} leads series, ${s1} - ${s2}.`;
    return `${p2} leads series, ${s2} - ${s1}.`;
  }

  public getHudSnapshot(): HudSnapshot {
    const formatItem = (p: Player): string => {
      const tags: string[] = [];
      if (p.heldItem === 'gun') tags.push(`GUN x${p.ammo}`);
      else if (p.heldItem === 'mine') tags.push('MINE');
      else if (p.heldItem === 'tnt') tags.push('T.N.T');
      else if (p.heldItem === 'grenade') tags.push('GRENADE');
      else if (p.heldItem === 'puck') tags.push('PUCK');
      else if (p.heldItem === 'warp') tags.push('WARP');
      else if (p.heldItem === 'hook') tags.push('HOOK');

      if (p.voltsTimer > 0) tags.push(`1000V ${Math.ceil(p.voltsTimer)}s`);
      if (p.bootsTimer > 0) tags.push('BOOTS');
      if (p.chuteTimer > 0) tags.push('CHUTE');
      if (p.invisTimer > 0) tags.push('INVIS');

      return tags.length > 0 ? tags.join(' + ') : '—';
    };

    return {
      p1Name: this.players[0].name.toUpperCase(),
      p2Name:
        this.mode === 'bot'
          ? `${this.players[1].name.toUpperCase()} (CPU)`
          : this.players[1].name.toUpperCase(),
      p1Score: this.scores[0],
      p2Score: this.scores[1],
      p1Item: formatItem(this.players[0]),
      p2Item: formatItem(this.players[1]),
      roundNumber: this.roundNumber,
      winTarget: this.winTarget,
      mode: this.mode,
      phase: this.phase,
      winnerId: this.winnerId,
    };
  }

  public step(dt: number, p1Input: PlayerInput, p2HumanInput: PlayerInput): void {
    this.time += dt;
    this.arena.updateGoo(dt, this.time);

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateExplosions(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.phase === 'menu') {
      return;
    }

    if (this.phase === 'matchup') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.roundBanner = '';
        this.roundSubtext = '';
        this.seriesLine = '';
      }
      return;
    }

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.roundBanner = '';
        this.roundSubtext = '';
        this.seriesLine = '';
      }
      return;
    }

    if (this.phase === 'round_over') {
      this.updateDeadPlayers(dt);
      this.updatePodsDriftOnly(dt);
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        if (this.scores[0] >= this.winTarget || this.scores[1] >= this.winTarget) {
          this.phase = 'match_over';
          this.winnerId = this.scores[0] >= this.winTarget ? 0 : 1;
          const loserIdx: 0 | 1 = this.winnerId === 0 ? 1 : 0;
          this.roster.recordSeriesResult(
            this.players[this.winnerId].profileId,
            this.players[loserIdx].profileId,
          );
          const winProfile = this.roster.getById(this.players[this.winnerId].profileId);
          this.roundBanner = `${winProfile.name.toUpperCase()} WINS SERIES!`;
          this.seriesLine = `Final Score: ${this.scores[this.winnerId]} - ${this.scores[loserIdx]}  •  Rank: ${computeRank(winProfile)}`;
          this.roundSubtext = 'PRESS ENTER OR CLICK TO REMATCH';
        } else {
          this.roundNumber += 1;
          this.startNewRound(true);
        }
      }
      return;
    }

    if (this.phase === 'match_over') {
      this.updateDeadPlayers(dt);
      this.updatePodsDriftOnly(dt);
      return;
    }

    // --- FIGHTING PHASE ---
    const p2Input =
      this.mode === 'bot'
        ? this.bot.think({
            self: this.players[1],
            enemy: this.players[0],
            arena: this.arena,
            pods: this.pods,
            bullets: this.bullets,
            mines: this.mines,
            tnts: this.tnts,
            grenades: this.grenades,
            pucks: this.pucks,
            difficulty: this.botDifficulty,
            dt,
          })
        : p2HumanInput;

    const inputs: [PlayerInput, PlayerInput] = [p1Input, p2Input];

    for (let i = 0; i < 2; i++) {
      this.updatePlayer(this.players[i], inputs[i], dt);
    }

    this.resolvePlayerBump();
    this.updateSpawnersAndPods(dt);
    this.updateBullets(dt);
    this.updateMines(dt);
    this.updateTnts(dt);
    this.updateGrenades(dt);
    this.updatePucks(dt);
    this.checkRoundOutcome();
  }

  private updateDeadPlayers(dt: number): void {
    for (const p of this.players) {
      if (!p.alive) {
        p.sinkTimer += dt;
        if (p.fellInPit) {
          p.y += 14 * dt;
        }
      } else {
        p.animTime += dt;
      }
    }
  }

  private updatePodsDriftOnly(dt: number): void {
    for (const pk of this.pods) {
      pk.age += dt;
      pk.x += pk.vx * dt * 0.4;
      pk.y += Math.sin(this.time * 4 + pk.bobPhase) * 8 * dt;
    }
  }

  private getPlayerHitbox(p: Player): { left: number; right: number; top: number; bottom: number } {
    const h = p.ducking ? PHYSICS.PLAYER_DUCK_H : PHYSICS.PLAYER_H;
    const hw = PHYSICS.PLAYER_W / 2;
    return {
      left: p.x - hw,
      right: p.x + hw,
      top: p.y - h,
      bottom: p.y,
    };
  }

  private updatePlayer(p: Player, input: PlayerInput, dt: number): void {
    if (!p.alive) {
      p.sinkTimer += dt;
      return;
    }

    p.animTime += dt;
    p.squash += (1 - p.squash) * Math.min(1, dt * 18);
    p.poleCooldown = Math.max(0, p.poleCooldown - dt);
    p.dazeTimer = Math.max(0, p.dazeTimer - dt);
    p.bumpCooldown = Math.max(0, p.bumpCooldown - dt);
    p.invisRevealTimer = Math.max(0, p.invisRevealTimer - dt);

    p.voltsTimer = Math.max(0, p.voltsTimer - dt);
    p.bootsTimer = Math.max(0, p.bootsTimer - dt);
    p.chuteTimer = Math.max(0, p.chuteTimer - dt);
    p.invisTimer = Math.max(0, p.invisTimer - dt);

    // Blue/cyan sparks while electrified (1000 Volts!)
    if (p.voltsTimer > 0 && Math.random() < 0.5) {
      this.spawnParticle({
        x: p.x + (Math.random() - 0.5) * 14,
        y: p.y - 4 - Math.random() * 12,
        vx: (Math.random() - 0.5) * 44,
        vy: (Math.random() - 0.5) * 44,
        size: 1.5,
        color: Math.random() < 0.5 ? '#38e8ff' : '#ffffff',
        life: 0.16,
        maxLife: 0.16,
        gravity: 0,
        glow: true,
      });
    }

    // Active Grappling Hook update!
    if (p.grapple) {
      this.updateGrapple(p, dt);
      if (p.grapple?.state === 'latched') {
        return; // Zipping up the hook cable!
      }
    }

    if (input.jumpPressed) {
      p.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.grounded) {
      p.coyoteTimer = PHYSICS.COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Action key — use held weapon/gadget!
    if (input.actionPressed && p.dazeTimer <= 0 && p.heldItem) {
      this.useHeldItem(p);
    }

    // Check climbing pole grabbing
    const nearbyPole = this.findNearbyPole(p);
    if (!p.onPole && p.poleCooldown <= 0 && p.dazeTimer <= 0 && nearbyPole) {
      const wantsClimbUp = input.up && p.y > nearbyPole.topY + 4 && p.y <= nearbyPole.bottomY + 10;
      const wantsClimbDown = input.down && p.y < nearbyPole.bottomY - 4 && p.y >= nearbyPole.topY - 6;
      if (
        (wantsClimbUp && (!p.grounded || Math.abs(p.x - nearbyPole.x) < 7)) ||
        (wantsClimbDown && Math.abs(p.x - nearbyPole.x) < 7)
      ) {
        p.onPole = true;
        p.x = nearbyPole.x;
        p.vx = 0;
        p.vy = 0;
        p.ducking = false;
        p.chuteOpen = false;
      }
    }

    // --- VERTICAL CLIMBING POLE MOVEMENT ---
    if (p.onPole) {
      const pole = this.findNearbyPole(p, 12);
      if (!pole || p.dazeTimer > 0) {
        p.onPole = false;
      } else {
        p.x = pole.x;
        p.grounded = false;
        p.ducking = false;
        p.vx = 0;
        p.vy = 0;

        if (input.left) p.facing = -1;
        if (input.right) p.facing = 1;

        if (input.jumpPressed && (input.left || input.right)) {
          p.onPole = false;
          p.poleCooldown = 0.22;
          p.vx = (input.right ? 1 : -1) * PHYSICS.POLE_JUMP_VX;
          p.vy = p.bootsTimer > 0 ? PHYSICS.BOOTS_JUMP_VELOCITY * 0.88 : PHYSICS.POLE_JUMP_VY;
          p.jumpBufferTimer = 0;
          p.squash = 1.18;
          this.playSfx('jump', p.bootsTimer > 0);
          this.spawnDust(p.x, p.y - 4, 4);
        } else {
          if (input.up) {
            p.y -= PHYSICS.POLE_CLIMB_SPEED * dt;
            if (p.y <= pole.topY) p.y = pole.topY;
          } else if (input.down) {
            p.y += PHYSICS.POLE_CLIMB_SPEED * dt;
            if (p.y >= pole.bottomY) {
              p.onPole = false;
              p.poleCooldown = 0.2;
            }
          }
        }
        return;
      }
    }

    // --- PLATFORMING WITH COMMITTED ARC ---
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0 && p.dazeTimer <= 0) {
      p.facing = moveDir > 0 ? 1 : -1;
    }

    p.ducking = p.grounded && input.down && p.dazeTimer <= 0;
    p.chuteOpen = !p.grounded && p.chuteTimer > 0 && p.vy > 18 && input.up && p.dazeTimer <= 0;

    if (p.dazeTimer > 0) {
      p.vx *= Math.pow(0.86, dt * 60);
    } else if (p.grounded) {
      if (p.ducking) {
        if (Math.abs(p.vx) <= PHYSICS.DUCK_FRICTION * dt) p.vx = 0;
        else p.vx -= Math.sign(p.vx) * PHYSICS.DUCK_FRICTION * dt;
      } else if (moveDir !== 0) {
        p.vx += moveDir * PHYSICS.GROUND_ACCEL * dt;
        p.vx = Math.max(-PHYSICS.RUN_SPEED, Math.min(PHYSICS.RUN_SPEED, p.vx));
      } else {
        if (Math.abs(p.vx) <= PHYSICS.GROUND_FRICTION * dt) p.vx = 0;
        else p.vx -= Math.sign(p.vx) * PHYSICS.GROUND_FRICTION * dt;
      }
    } else {
      const airAccel = p.chuteOpen ? PHYSICS.CHUTE_AIR_ACCEL : PHYSICS.AIR_ACCEL;
      if (moveDir !== 0) {
        p.vx += moveDir * airAccel * dt;
        const maxAir = Math.max(PHYSICS.RUN_SPEED, Math.abs(p.vx));
        p.vx = Math.max(-maxAir, Math.min(maxAir, p.vx));
      }
    }

    // Execute buffered committed jump
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0 && p.dazeTimer <= 0) {
      const superJump = p.bootsTimer > 0;
      p.vy = superJump ? PHYSICS.BOOTS_JUMP_VELOCITY : PHYSICS.JUMP_VELOCITY;
      if (moveDir !== 0) {
        p.vx = moveDir * Math.max(Math.abs(p.vx), PHYSICS.RUN_SPEED * 0.94);
      }
      p.grounded = false;
      p.ducking = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squash = superJump ? 1.24 : 1.16;
      this.playSfx('jump', superJump);
      this.spawnDust(p.x, p.y, superJump ? 8 : 5, superJump ? '#ffd166' : '#cbd5e1');
    }

    // Asymmetric arcade gravity: crisp launch, short-hop on release, weighty fast fall!
    let gravity = PHYSICS.GRAVITY;
    if (p.vy > 0) {
      gravity = input.down && !p.chuteOpen ? PHYSICS.FAST_FALL_GRAVITY : PHYSICS.GRAVITY_FALL;
    } else if (p.vy < 0 && !input.up && p.dazeTimer <= 0) {
      gravity = PHYSICS.JUMP_RELEASE_GRAVITY;
    }

    const maxFall = p.chuteOpen ? PHYSICS.CHUTE_MAX_FALL : PHYSICS.MAX_FALL_SPEED;
    p.vy = Math.min(maxFall, p.vy + gravity * dt);

    const hw = PHYSICS.PLAYER_W / 2;

    p.x += p.vx * dt;

    // Bounce off screen side walls
    if (p.x - hw < 2) {
      p.x = 2 + hw;
      if (p.vx < -40) this.audio.bump(false);
      p.vx = Math.abs(p.vx) * PHYSICS.WALL_BOUNCE;
    } else if (p.x + hw > GAME_WIDTH - 2) {
      p.x = GAME_WIDTH - 2 - hw;
      if (p.vx > 40) this.audio.bump(false);
      p.vx = -Math.abs(p.vx) * PHYSICS.WALL_BOUNCE;
    }

    // Vertical platform landing (one-way thin metal ledges — leap cleanly up from below!)
    const prevY = p.y;
    p.y += p.vy * dt;
    p.grounded = false;

    const leftCol = Math.floor((p.x - hw + 1) / TILE_SIZE);
    const rightCol = Math.floor((p.x + hw - 1) / TILE_SIZE);

    if (p.vy >= 0) {
      const footRow = Math.floor(p.y / TILE_SIZE);
      for (let c = leftCol; c <= rightCol; c++) {
        if (this.arena.isSolid(c, footRow)) {
          const tileTop = footRow * TILE_SIZE;
          if (prevY <= tileTop + 7) {
            if (p.vy > 150) {
              this.spawnDust(p.x, tileTop, p.vy > 260 ? 6 : 4);
              p.squash = p.vy > 260 ? 0.78 : 0.86;
            }
            p.y = tileTop;
            p.vy = 0;
            p.grounded = true;
            p.chuteOpen = false;
            break;
          }
        }
      }
    }

    // Check Marshmallow Pit death (FIDS!)
    const gooY = this.arena.getGooSurfaceY(p.x);
    if (p.y >= gooY + 3) {
      this.killPlayer(p, 'FALL IN THE DRINK!', true);
    }
  }

  private updateGrapple(p: Player, dt: number): void {
    const g = p.grapple;
    if (!g) return;
    g.timer -= dt;

    if (g.state === 'extending') {
      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (g.x < 4 || g.x > GAME_WIDTH - 4 || g.y < 4 || g.timer <= 0) {
        p.grapple = null;
        return;
      }

      if (this.arena.isSolidAtPixel(g.x, g.y)) {
        g.state = 'latched';
        g.timer = 0.45;
        p.onPole = false;
        p.grounded = false;
        this.playSfx('hookLatch');
        this.spawnDust(g.x, g.y, 6, '#ffd166');
      }
    } else {
      // Pull fighter crisply toward the latched girder & pop them up onto it!
      const dx = g.x - p.x;
      const dy = g.y - (p.y - 8);
      const dist = Math.hypot(dx, dy);

      if (dist < 14 || g.timer <= 0) {
        p.vx = Math.sign(dx) * 68;
        p.vy = -200; // Crisp hop up onto the platform!
        p.squash = 1.15;
        p.grapple = null;
        return;
      }

      p.vx = (dx / dist) * PHYSICS.HOOK_PULL_SPEED;
      p.vy = (dy / dist) * PHYSICS.HOOK_PULL_SPEED;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private findNearbyPole(
    p: Player,
    maxDist = 8,
  ): { col: number; x: number; topY: number; bottomY: number } | null {
    for (const pole of this.arena.poles) {
      if (Math.abs(p.x - pole.x) <= maxDist && p.y >= pole.topY - 6 && p.y <= pole.bottomY + 8) {
        return pole;
      }
    }
    return null;
  }

  private resolvePlayerBump(): void {
    const p1 = this.players[0];
    const p2 = this.players[1];
    if (!p1.alive || !p2.alive) return;

    const a = this.getPlayerHitbox(p1);
    const b = this.getPlayerHitbox(p2);
    if (!(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)) return;

    p1.invisRevealTimer = 0.6;
    p2.invisRevealTimer = 0.6;

    // 1000 Volts check!
    const p1Zaps = p1.voltsTimer > 0;
    const p2Zaps = p2.voltsTimer > 0;
    if (p1Zaps && !p2Zaps) {
      this.playSfx('zap');
      this.killPlayer(p2, '1000 VOLTS!', false);
      this.spawnText(p2.x, p2.y - 16, '1000V ZAP!', '#38e8ff');
      return;
    }
    if (p2Zaps && !p1Zaps) {
      this.playSfx('zap');
      this.killPlayer(p1, '1000 VOLTS!', false);
      this.spawnText(p1.x, p1.y - 16, '1000V ZAP!', '#38e8ff');
      return;
    }
    if (p1Zaps && p2Zaps && p1.bumpCooldown <= 0 && p2.bumpCooldown <= 0) {
      this.playSfx('zap');
      this.spawnText((p1.x + p2.x) / 2, Math.min(p1.y, p2.y) - 18, 'DISCHARGE!', '#ffffff');
    }

    if (p1.bumpCooldown > 0 || p2.bumpCooldown > 0) return;

    const dx = p2.x - p1.x;
    const dir = dx === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(dx);

    const overlapX = Math.min(a.right - b.left, b.right - a.left);
    p1.x -= dir * (overlapX * 0.52 + 1);
    p2.x += dir * (overlapX * 0.52 + 1);

    p1.onPole = false;
    p2.onPole = false;
    p1.grapple = null;
    p2.grapple = null;

    const p1Advantage =
      (p2.y - p1.y) * 2.2 + (Math.abs(p1.vx) - Math.abs(p2.vx)) * 0.45 + (p1.vy > 40 ? 25 : 0);
    const p2Advantage = -p1Advantage;

    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2 - 8;

    if (p1Advantage > 18) {
      p1.vx = -dir * 82;
      p1.vy = -185;
      p1.squash = 1.14;
      p2.vx = dir * PHYSICS.STOMP_BOOST_VX;
      p2.vy = PHYSICS.STOMP_BOOST_VY;
      p2.dazeTimer = PHYSICS.DAZE_DURATION;
      p2.squash = 0.78;
      this.playSfx('bump', true);
      this.triggerShake(4.2, 0.14);
      this.hitstopTimer = ROUND_CONFIG.HITSTOP_BUMP;
      this.spawnText(midX, midY - 6, 'STOMP!', '#ffd166');
    } else if (p2Advantage > 18) {
      p2.vx = dir * 82;
      p2.vy = -185;
      p2.squash = 1.14;
      p1.vx = -dir * PHYSICS.STOMP_BOOST_VX;
      p1.vy = PHYSICS.STOMP_BOOST_VY;
      p1.dazeTimer = PHYSICS.DAZE_DURATION;
      p1.squash = 0.78;
      this.playSfx('bump', true);
      this.triggerShake(4.2, 0.14);
      this.hitstopTimer = ROUND_CONFIG.HITSTOP_BUMP;
      this.spawnText(midX, midY - 6, 'STOMP!', '#ffd166');
    } else {
      p1.vx = -dir * PHYSICS.BUMP_HORIZONTAL;
      p2.vx = dir * PHYSICS.BUMP_HORIZONTAL;
      p1.vy = PHYSICS.BUMP_VERTICAL;
      p2.vy = PHYSICS.BUMP_VERTICAL;
      p1.squash = 0.85;
      p2.squash = 0.85;
      p1.dazeTimer = 0.18;
      p2.dazeTimer = 0.18;
      this.playSfx('bump', false);
      this.triggerShake(2.6, 0.1);
      this.hitstopTimer = ROUND_CONFIG.HITSTOP_BUMP * 0.7;
      this.spawnText(midX, midY - 6, 'BOING!', '#fff4f8');
    }

    p1.grounded = false;
    p2.grounded = false;
    p1.bumpCooldown = PHYSICS.BUMP_COOLDOWN;
    p2.bumpCooldown = PHYSICS.BUMP_COOLDOWN;

    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 95;
      this.spawnParticle({
        x: midX,
        y: midY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2,
        color: i % 2 === 0 ? '#ffd166' : '#ffffff',
        life: 0.24,
        maxLife: 0.24,
        gravity: 160,
        glow: true,
      });
    }
  }

  private useHeldItem(p: Player): void {
    p.invisRevealTimer = 0.55;

    if (p.heldItem === 'gun') {
      const muzzleX = p.x + p.facing * 8;
      const bulletY = p.ducking ? p.y - 5 : p.y - 10;
      this.bullets.push({
        id: this.nextEntityId++,
        ownerId: p.id,
        x: muzzleX,
        y: bulletY,
        vx: p.facing * PICKUP_CONFIG.BULLET_SPEED,
        life: 2.2,
      });
      p.vx -= p.facing * 26;
      p.ammo -= 1;
      if (p.ammo <= 0) p.heldItem = null;
      this.playSfx('shoot');
      this.triggerShake(1.8, 0.07);
      for (let i = 0; i < 6; i++) {
        this.spawnParticle({
          x: muzzleX,
          y: bulletY,
          vx: p.facing * (45 + Math.random() * 80),
          vy: (Math.random() - 0.5) * 45,
          size: 2,
          color: i < 3 ? '#ffffff' : '#ffd166',
          life: 0.14,
          maxLife: 0.14,
          gravity: 0,
          glow: true,
        });
      }
    } else if (p.heldItem === 'mine') {
      this.mines.push({
        id: this.nextEntityId++,
        ownerId: p.id,
        x: p.x,
        y: p.y - 3,
        vy: 0,
        armTimer: PICKUP_CONFIG.MINE_ARM_TIME,
        armed: false,
        pulsePhase: 0,
      });
      p.heldItem = null;
      p.ammo = 0;
      this.playSfx('mineDrop');
      this.spawnText(p.x, p.y - 18, 'MINE SET', '#ff4d6d');
    } else if (p.heldItem === 'tnt') {
      this.tnts.push({
        id: this.nextEntityId++,
        ownerId: p.id,
        x: p.x + p.facing * 4,
        y: p.y - 5,
        vy: 0,
        fuseTimer: PICKUP_CONFIG.TNT_FUSE,
      });
      p.heldItem = null;
      p.ammo = 0;
      this.playSfx('tntPlace');
      this.spawnText(p.x, p.y - 18, 'T.N.T LIT!', '#ff4d6d');
    } else if (p.heldItem === 'grenade') {
      this.grenades.push({
        id: this.nextEntityId++,
        ownerId: p.id,
        x: p.x + p.facing * 6,
        y: p.y - 10,
        vx: p.facing * PICKUP_CONFIG.GRENADE_THROW_VX + p.vx * 0.35,
        vy: PICKUP_CONFIG.GRENADE_THROW_VY,
        fuseTimer: PICKUP_CONFIG.GRENADE_FUSE,
        spin: 0,
      });
      p.heldItem = null;
      p.ammo = 0;
      this.playSfx('grenadeThrow');
      this.spawnText(p.x, p.y - 18, 'FRAG OUT!', '#a6ff4d');
    } else if (p.heldItem === 'puck') {
      this.pucks.push({
        id: this.nextEntityId++,
        ownerId: p.id,
        x: p.x + p.facing * 9,
        y: p.y - 4,
        vx: p.facing * PICKUP_CONFIG.PUCK_SPEED,
        vy: -18,
        life: PICKUP_CONFIG.PUCK_LIFETIME,
        spin: 0,
      });
      p.heldItem = null;
      p.ammo = 0;
      this.playSfx('puckLaunch');
      this.spawnText(p.x, p.y - 18, 'NUKE PUCK!', '#a6ff4d');
    } else if (p.heldItem === 'warp') {
      const spots = this.arena.getSafeWarpSpots();
      if (spots.length > 0) {
        const dest = spots[Math.floor(Math.random() * spots.length)];
        this.spawnWarpBurst(p.x, p.y - 8);
        p.x = dest.x;
        p.y = dest.y;
        p.vx = 0;
        p.vy = -30;
        p.onPole = false;
        p.dazeTimer = 0;
        this.spawnWarpBurst(p.x, p.y - 8);
        this.playSfx('warp');
        this.spawnText(p.x, p.y - 18, 'WARP!', '#c77dff');
      }
      p.heldItem = null;
      p.ammo = 0;
    } else if (p.heldItem === 'hook') {
      // Fires diagonally upward to latch onto girders or rescue from the pit!
      const angle = p.facing > 0 ? -Math.PI * 0.34 : -Math.PI * 0.66;
      p.grapple = {
        x: p.x,
        y: p.y - 10,
        vx: Math.cos(angle) * PHYSICS.HOOK_SPEED,
        vy: Math.sin(angle) * PHYSICS.HOOK_SPEED,
        state: 'extending',
        timer: PHYSICS.HOOK_MAX_TIME,
      };
      p.ammo -= 1;
      if (p.ammo <= 0) p.heldItem = null;
      this.playSfx('hookFire');
      this.spawnText(p.x, p.y - 18, 'HOOK!', '#ffd166');
    }
  }

  /**
   * Three-point mechanical pincer claw spawners!
   * One claw charges up, opens its pincers, and releases a translucent pink
   * floating pod that drifts gently across the arena.
   */
  private updateSpawnersAndPods(dt: number): void {
    this.podSpawnTimer -= dt;
    if (this.podSpawnTimer <= 0 && this.pods.length < PICKUP_CONFIG.MAX_ON_ARENA) {
      const idleSpawners = this.arena.spawners.filter((s) => s.chargeTimer <= 0);
      if (idleSpawners.length > 0) {
        const chosen = idleSpawners[Math.floor(Math.random() * idleSpawners.length)];
        chosen.chargeTimer = PICKUP_CONFIG.SPAWNER_TELEGRAPH;
        chosen.pendingKind = this.rollWeaponKind();
        this.podSpawnTimer =
          PICKUP_CONFIG.SPAWN_INTERVAL_MIN +
          Math.random() * (PICKUP_CONFIG.SPAWN_INTERVAL_MAX - PICKUP_CONFIG.SPAWN_INTERVAL_MIN);
      }
    }

    // Animate pincer claws & release floating pink pods
    for (const sp of this.arena.spawners) {
      if (sp.chargeTimer > 0) {
        sp.chargeTimer -= dt;
        const progress = 1 - Math.max(0, sp.chargeTimer / PICKUP_CONFIG.SPAWNER_TELEGRAPH);
        sp.openAmount = Math.min(1, progress * 1.25);

        if (sp.chargeTimer <= 0 && sp.pendingKind) {
          this.releasePodFromSpawner(sp.side, sp.x, sp.y, sp.pendingKind);
          sp.pendingKind = null;
        }
      } else {
        sp.openAmount = Math.max(0, sp.openAmount - dt * 2.8);
      }
    }

    // Drift translucent pink pods across platforms & poles!
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const pk = this.pods[i];
      pk.age += dt;
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt + Math.sin(this.time * 3.8 + pk.bobPhase) * 10 * dt;

      // Keep drifting gently inside the arena above the marshmallow pit
      if (pk.x < 16) {
        pk.x = 16;
        pk.vx = Math.abs(pk.vx);
      } else if (pk.x > GAME_WIDTH - 16) {
        pk.x = GAME_WIDTH - 16;
        pk.vx = -Math.abs(pk.vx);
      }
      if (pk.y < 24) {
        pk.y = 24;
        pk.vy = Math.abs(pk.vy);
      } else if (pk.y > PIT_SURFACE_Y - 22) {
        pk.y = PIT_SURFACE_Y - 22;
        pk.vy = -Math.abs(pk.vy);
      }

      if (pk.age > PICKUP_CONFIG.POD_LIFETIME) {
        this.pods.splice(i, 1);
        continue;
      }

      // Check player pod collection
      let collected = false;
      for (const p of this.players) {
        if (!p.alive) continue;
        const box = this.getPlayerHitbox(p);
        const cx = (box.left + box.right) / 2;
        const cy = (box.top + box.bottom) / 2;
        if (Math.abs(cx - pk.x) < 12 && Math.abs(cy - pk.y) < 13) {
          this.applyPickup(p, pk.kind, pk.x, pk.y);
          collected = true;
          break;
        }
      }
      if (collected) {
        this.pods.splice(i, 1);
      }
    }
  }

  private rollWeaponKind(): PickupKind {
    const pool = this.weaponPack === 'classic6' ? CLASSIC_6_WEAPONS : FULL_12_WEAPONS;
    // Slight extra weight for signature interactive toys (gun, volts, tnt, mine, puck)
    const weighted: PickupKind[] = [...pool, 'gun', 'volts'];
    if (this.weaponPack === 'full12') {
      weighted.push('grenade', 'puck', 'hook');
    }
    return weighted[Math.floor(Math.random() * weighted.length)];
  }

  private releasePodFromSpawner(
    side: 'top' | 'left' | 'right',
    x: number,
    y: number,
    kind: PickupKind,
  ): void {
    const spd = PICKUP_CONFIG.POD_DRIFT_SPEED;
    let vx = 0;
    let vy = 0;
    let spawnX = x;
    let spawnY = y;

    if (side === 'top') {
      spawnY = y + 12;
      vx = (Math.random() < 0.5 ? -1 : 1) * (spd * (0.55 + Math.random() * 0.55));
      vy = spd * 0.65;
    } else if (side === 'left') {
      spawnX = x + 12;
      vx = spd * (0.85 + Math.random() * 0.4);
      vy = (Math.random() - 0.45) * spd * 0.6;
    } else {
      spawnX = x - 12;
      vx = -spd * (0.85 + Math.random() * 0.4);
      vy = (Math.random() - 0.45) * spd * 0.6;
    }

    this.pods.push({
      id: this.nextEntityId++,
      kind,
      x: spawnX,
      y: spawnY,
      vx,
      vy,
      bobPhase: Math.random() * Math.PI * 2,
      age: 0,
      spiked: false,
    });

    this.playSfx('podRelease');
    for (let i = 0; i < 6; i++) {
      this.spawnParticle({
        x: spawnX,
        y: spawnY,
        vx: (Math.random() - 0.5) * 44,
        vy: (Math.random() - 0.5) * 44,
        size: 1.5,
        color: '#ff9ad5',
        life: 0.25,
        maxLife: 0.25,
        gravity: 0,
        glow: true,
      });
    }
  }

  private applyPickup(p: Player, kind: PickupKind, x: number, y: number): void {
    if (kind === 'death') {
      this.playSfx('pickup', true);
      this.spawnText(x, y - 10, 'DEATH POD!', '#ff2e55');
      this.detonate(x, y, 24, false, false);
      this.killPlayer(p, 'DEATH POD!', false);
      return;
    }

    this.playSfx('pickup', false);

    switch (kind) {
      case 'gun':
        p.heldItem = 'gun';
        p.ammo = PICKUP_CONFIG.GUN_AMMO;
        this.spawnText(x, y - 10, 'GUN x3', '#ffd166');
        break;
      case 'mine':
        p.heldItem = 'mine';
        p.ammo = 1;
        this.spawnText(x, y - 10, 'MINE', '#ff7a59');
        break;
      case 'tnt':
        p.heldItem = 'tnt';
        p.ammo = 1;
        this.spawnText(x, y - 10, 'T.N.T!', '#ff4d6d');
        break;
      case 'grenade':
        p.heldItem = 'grenade';
        p.ammo = 1;
        this.spawnText(x, y - 10, 'GRENADE', '#a6ff4d');
        break;
      case 'puck':
        p.heldItem = 'puck';
        p.ammo = 1;
        this.spawnText(x, y - 10, 'NUKE PUCK', '#a6ff4d');
        break;
      case 'warp':
        p.heldItem = 'warp';
        p.ammo = 1;
        this.spawnText(x, y - 10, 'WARP', '#c77dff');
        break;
      case 'hook':
        p.heldItem = 'hook';
        p.ammo = 2;
        this.spawnText(x, y - 10, 'HOOK x2', '#ffd166');
        break;
      case 'volts':
        p.voltsTimer = PICKUP_CONFIG.VOLTS_DURATION;
        this.spawnText(x, y - 10, '1000 VOLTS!', '#38e8ff');
        break;
      case 'boots':
        p.bootsTimer = PICKUP_CONFIG.BOOTS_DURATION;
        this.spawnText(x, y - 10, 'JUMP BOOTS', '#ff9f43');
        break;
      case 'chute':
        p.chuteTimer = PICKUP_CONFIG.CHUTE_DURATION;
        this.spawnText(x, y - 10, 'PARACHUTE', '#ff85c0');
        break;
      case 'invis':
        p.invisTimer = PICKUP_CONFIG.INVIS_DURATION;
        this.spawnText(x, y - 10, 'INVISIBLE!', '#80ffdb');
        break;
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.life -= dt;

      if (b.life <= 0 || b.x < 0 || b.x > GAME_WIDTH) {
        this.bullets.splice(i, 1);
        continue;
      }

      if (this.arena.isSolidAtPixel(b.x, b.y)) {
        this.spawnDust(b.x, b.y, 4, '#ffd166');
        this.bullets.splice(i, 1);
        continue;
      }

      let hit = false;
      for (const p of this.players) {
        if (!p.alive || p.id === b.ownerId) continue;
        const box = this.getPlayerHitbox(p);
        if (b.x >= box.left - 1 && b.x <= box.right + 1 && b.y >= box.top && b.y <= box.bottom) {
          this.killPlayer(p, 'GUNNED DOWN!', false);
          this.spawnText(p.x, p.y - 16, 'BLAM!', '#ffd166');
          hit = true;
          break;
        }
        if (p.ducking && Math.abs(b.x - p.x) < 4 && b.y < box.top && b.y > p.y - PHYSICS.PLAYER_H - 2) {
          this.spawnText(p.x, p.y - 16, 'DUCKED!', '#80ffdb');
        }
      }
      if (hit) this.bullets.splice(i, 1);
    }
  }

  private updateMines(dt: number): void {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.pulsePhase += dt * (m.armed ? 10 : 4);

      if (!m.armed) {
        m.armTimer -= dt;
        if (m.armTimer <= 0) m.armed = true;
      }

      if (!this.arena.isSolidAtPixel(m.x, m.y + 4)) {
        m.vy = Math.min(220, m.vy + PHYSICS.GRAVITY * dt);
        m.y += m.vy * dt;
      } else {
        m.vy = 0;
        m.y = Math.floor((m.y + 4) / TILE_SIZE) * TILE_SIZE - 3;
      }

      if (m.y >= this.arena.getGooSurfaceY(m.x)) {
        this.arena.splashGoo(m.x, 45, 2);
        this.mines.splice(i, 1);
        continue;
      }

      if (m.armed) {
        for (const p of this.players) {
          if (!p.alive) continue;
          if (Math.hypot(p.x - m.x, p.y - 6 - m.y) <= PICKUP_CONFIG.MINE_TRIGGER_RADIUS) {
            this.detonate(m.x, m.y, PICKUP_CONFIG.EXPLOSION_RADIUS, true, false);
            this.mines.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private updateTnts(dt: number): void {
    for (let i = this.tnts.length - 1; i >= 0; i--) {
      const t = this.tnts[i];
      t.fuseTimer -= dt;

      // Sizzling fuse sparks!
      if (Math.random() < 0.65) {
        this.spawnParticle({
          x: t.x + 2,
          y: t.y - 6,
          vx: (Math.random() - 0.5) * 45,
          vy: -25 - Math.random() * 35,
          size: 1.5,
          color: Math.random() < 0.5 ? '#ffd166' : '#ffffff',
          life: 0.18,
          maxLife: 0.18,
          gravity: 110,
          glow: true,
        });
      }

      if (!this.arena.isSolidAtPixel(t.x, t.y + 5)) {
        t.vy = Math.min(220, t.vy + PHYSICS.GRAVITY * dt);
        t.y += t.vy * dt;
      } else {
        t.vy = 0;
        t.y = Math.floor((t.y + 5) / TILE_SIZE) * TILE_SIZE - 5;
      }

      if (t.y >= this.arena.getGooSurfaceY(t.x)) {
        this.arena.splashGoo(t.x, 65, 3);
        this.detonate(t.x, t.y - 4, PICKUP_CONFIG.TNT_RADIUS * 0.8, true, true);
        this.tnts.splice(i, 1);
        continue;
      }

      if (t.fuseTimer <= 0) {
        this.detonate(t.x, t.y, PICKUP_CONFIG.TNT_RADIUS, true, true);
        this.tnts.splice(i, 1);
      }
    }
  }

  private updateGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuseTimer -= dt;
      g.spin += dt * 12;
      g.vy = Math.min(260, g.vy + PHYSICS.GRAVITY * 0.85 * dt);

      const nextX = g.x + g.vx * dt;
      if (nextX < 4 || nextX > GAME_WIDTH - 4 || this.arena.isSolidAtPixel(nextX, g.y)) {
        g.vx = -g.vx * 0.62;
        this.audio.grenadeBounce();
      } else {
        g.x = nextX;
      }

      const nextY = g.y + g.vy * dt;
      if (this.arena.isSolidAtPixel(g.x, nextY + 3) && g.vy > 0) {
        g.y = Math.floor((nextY + 3) / TILE_SIZE) * TILE_SIZE - 3;
        g.vy = -g.vy * 0.52;
        g.vx *= 0.82;
        if (Math.abs(g.vy) > 25) this.audio.grenadeBounce();
      } else if (this.arena.isSolidAtPixel(g.x, nextY - 3) && g.vy < 0) {
        g.vy = -g.vy * 0.5;
      } else {
        g.y = nextY;
      }

      if (g.y >= this.arena.getGooSurfaceY(g.x)) {
        this.arena.splashGoo(g.x, 60, 2);
        this.detonate(g.x, g.y - 3, PICKUP_CONFIG.GRENADE_RADIUS, false, false);
        this.grenades.splice(i, 1);
        continue;
      }

      if (g.fuseTimer <= 0) {
        this.detonate(g.x, g.y, PICKUP_CONFIG.GRENADE_RADIUS, true, false);
        this.grenades.splice(i, 1);
      }
    }
  }

  private updatePucks(dt: number): void {
    for (let i = this.pucks.length - 1; i >= 0; i--) {
      const pk = this.pucks[i];
      pk.life -= dt;
      pk.spin += dt * 18;

      const onFloor = this.arena.isSolidAtPixel(pk.x, pk.y + 4);
      if (onFloor) {
        pk.vy = 0;
        pk.y = Math.floor((pk.y + 4) / TILE_SIZE) * TILE_SIZE - 3;
        if (!this.arena.isSolidAtPixel(pk.x + Math.sign(pk.vx) * 8, pk.y + 5)) {
          pk.vy = -114;
        }
      } else {
        pk.vy = Math.min(280, pk.vy + PHYSICS.GRAVITY * 0.65 * dt);
      }

      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      if (pk.x < 5 || pk.x > GAME_WIDTH - 5 || this.arena.isSolidAtPixel(pk.x + Math.sign(pk.vx) * 4, pk.y)) {
        pk.vx = -pk.vx;
        this.audio.bump(false);
      }

      if (Math.random() < 0.6) {
        this.spawnParticle({
          x: pk.x,
          y: pk.y,
          vx: -pk.vx * 0.12,
          vy: -12,
          size: 1.5,
          color: '#a6ff4d',
          life: 0.16,
          maxLife: 0.16,
          gravity: 0,
          glow: true,
        });
      }

      if (pk.y >= this.arena.getGooSurfaceY(pk.x)) {
        this.arena.splashGoo(pk.x, 70, 3);
        this.detonate(pk.x, pk.y - 4, 24, false, false);
        this.pucks.splice(i, 1);
        continue;
      }

      if (pk.life <= 0) {
        this.detonate(pk.x, pk.y, PICKUP_CONFIG.EXPLOSION_RADIUS, true, false);
        this.pucks.splice(i, 1);
        continue;
      }

      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.id === pk.ownerId && pk.life > PICKUP_CONFIG.PUCK_LIFETIME - 0.35) continue;
        if (Math.hypot(p.x - pk.x, p.y - 7 - pk.y) < 12) {
          this.detonate(pk.x, pk.y, PICKUP_CONFIG.EXPLOSION_RADIUS, true, false);
          this.pucks.splice(i, 1);
          break;
        }
      }
    }
  }

  private detonate(cx: number, cy: number, radius: number, destroyTiles: boolean, big: boolean): void {
    this.playSfx('explosion', big);
    this.triggerShake(big ? 9 : 6.2, big ? 0.32 : 0.22);
    this.explosions.push({
      x: cx,
      y: cy,
      radius,
      age: 0,
      duration: big ? 0.42 : 0.32,
      color: '#ff9f43',
    });

    if (destroyTiles) {
      const destroyed = this.arena.destroyTilesInRadius(cx, cy, radius * 0.75);
      for (const tile of destroyed) {
        this.netDestroyedTiles.push([tile.col, tile.row]);
        for (let k = 0; k < 5; k++) {
          this.spawnParticle({
            x: tile.x + (Math.random() - 0.5) * 10,
            y: tile.y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 145,
            vy: -45 - Math.random() * 95,
            size: 3,
            color: k % 2 === 0 ? '#8c99b8' : '#4a5678',
            life: 0.85,
            maxLife: 0.85,
            gravity: 340,
          });
        }
      }
    }

    const count = big ? 34 : 22;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * (big ? 175 : 140);
      this.spawnParticle({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2 + Math.random() * 2.5,
        color: i < 8 ? '#ffffff' : i < 18 ? '#ffd166' : '#ff4d6d',
        life: 0.34 + Math.random() * 0.22,
        maxLife: 0.56,
        gravity: 90,
        glow: true,
      });
    }

    for (const p of this.players) {
      if (!p.alive) continue;
      const dist = Math.hypot(p.x - cx, p.y - 7 - cy);
      if (dist <= radius * 0.78) {
        this.killPlayer(p, big ? 'T.N.T OBLITERATED!' : 'BLASTED!', false);
      } else if (dist <= radius * 1.5) {
        const ang = Math.atan2(p.y - 7 - cy, p.x - cx);
        p.vx += Math.cos(ang) * (big ? 245 : 210);
        p.vy = Math.min(p.vy, big ? -250 : -210);
        p.grounded = false;
        p.onPole = false;
        p.grapple = null;
        p.dazeTimer = 0.46;
      }
    }
  }

  private killPlayer(p: Player, cause: string, inPit: boolean): void {
    if (!p.alive) return;
    p.alive = false;
    p.deathCause = cause;
    p.fellInPit = inPit;
    p.sinkTimer = 0;
    p.grapple = null;
    this.hitstopTimer = ROUND_CONFIG.HITSTOP_KILL;
    this.triggerShake(5.5, 0.22);

    if (inPit) {
      // Track classic FIDS (Falls in the Drink) career stat!
      this.roster.recordFid(p.profileId);
      this.playSfx('splash');
      this.emitSplash(p.x, 145, 4);
      this.spawnText(p.x, PIT_SURFACE_Y - 14, 'F.I.D.!', '#fff4f8');
      for (let i = 0; i < 20; i++) {
        this.spawnParticle({
          x: p.x + (Math.random() - 0.5) * 12,
          y: PIT_SURFACE_Y,
          vx: (Math.random() - 0.5) * 120,
          vy: -65 - Math.random() * 115,
          size: 2 + Math.random() * 2.5,
          color: i % 3 === 0 ? '#ffd6e8' : '#fff7fb',
          life: 0.55 + Math.random() * 0.3,
          maxLife: 0.85,
          gravity: 340,
        });
      }
    } else {
      for (let i = 0; i < 18; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 125;
        this.spawnParticle({
          x: p.x,
          y: p.y - 8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.5,
          color: i % 2 === 0 ? p.color : '#fff4f8',
          life: 0.55,
          maxLife: 0.55,
          gravity: 240,
          glow: true,
        });
      }
    }
  }

  private checkRoundOutcome(): void {
    const p1Alive = this.players[0].alive;
    const p2Alive = this.players[1].alive;
    if (p1Alive && p2Alive) return;

    this.phase = 'round_over';
    this.phaseTimer = ROUND_CONFIG.OUTRO_DURATION;

    // Classic Marshmallow Duel detail: remaining pods distort into green-spiked pods at round end!
    for (const pk of this.pods) {
      pk.spiked = true;
    }

    if (!p1Alive && !p2Alive) {
      this.roundBanner = 'DOUBLE KO!';
      this.seriesLine = this.formatSeriesLine();
      this.roundSubtext = 'NO POINT AWARDED';
      return;
    }

    const winnerIdx: 0 | 1 = p1Alive ? 0 : 1;
    const loserIdx: 0 | 1 = winnerIdx === 0 ? 1 : 0;
    const winner = this.players[winnerIdx];
    const loser = this.players[loserIdx];

    // Winner flexes both arms overhead in classic Marshmallow Duel victory pose!
    winner.celebrating = true;
    winner.vx = 0;
    winner.ducking = false;
    winner.dazeTimer = 0;

    this.scores[winnerIdx] += 1;
    this.roster.recordRoundResult(winner.profileId, loser.profileId);

    this.roundBanner = `${winner.name.toUpperCase()} WINS ROUND!`;
    this.seriesLine = this.formatSeriesLine();
    this.roundSubtext = loser.deathCause;
    this.playSfx('roundWin');
  }

  private triggerShake(strength: number, duration: number): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private spawnDust(x: number, y: number, count: number, color = '#cbd5e1'): void {
    for (let i = 0; i < count; i++) {
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 6,
        y: y - 1,
        vx: (Math.random() - 0.5) * 48,
        vy: -14 - Math.random() * 28,
        size: 1.5,
        color,
        life: 0.24,
        maxLife: 0.24,
        gravity: 80,
      });
    }
  }

  private spawnWarpBurst(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      this.spawnParticle({
        x,
        y,
        vx: Math.cos(ang) * 75,
        vy: Math.sin(ang) * 75,
        size: 2,
        color: i % 2 === 0 ? '#c77dff' : '#48bfe3',
        life: 0.28,
        maxLife: 0.28,
        gravity: 0,
        glow: true,
      });
    }
  }

  private spawnParticle(p: Particle): void {
    if (this.particles.length < 240) {
      this.particles.push(p);
    }
  }

  private spawnText(x: number, y: number, text: string, color: string): void {
    const clampedX = Math.max(32, Math.min(GAME_WIDTH - 32, x));
    this.texts.push({
      x: clampedX,
      y,
      vy: -24,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
    if (this.mode === 'online') {
      this.netTextQueue.push({ x: clampedX, y, text, color });
    }
  }

  private playSfx(name: string, flag?: boolean): void {
    this.invokeAudio(name, flag);
    if (this.mode === 'online') {
      this.netSfxQueue.push(flag === undefined ? { name } : { name, flag });
    }
  }

  private emitSplash(x: number, force: number, spread = 2): void {
    this.arena.splashGoo(x, force, spread);
    if (this.mode === 'online') {
      this.netSplashQueue.push([x, force, spread]);
    }
  }

  private invokeAudio(name: string, flag?: boolean): void {
    switch (name) {
      case 'jump':
        this.audio.jump(Boolean(flag));
        break;
      case 'bump':
        this.audio.bump(Boolean(flag));
        break;
      case 'shoot':
        this.audio.shoot();
        break;
      case 'podRelease':
        this.audio.podRelease();
        break;
      case 'pickup':
        this.audio.pickup(Boolean(flag));
        break;
      case 'mineDrop':
        this.audio.mineDrop();
        break;
      case 'tntPlace':
        this.audio.tntPlace();
        break;
      case 'grenadeThrow':
        this.audio.grenadeThrow();
        break;
      case 'puckLaunch':
        this.audio.puckLaunch();
        break;
      case 'warp':
        this.audio.warp();
        break;
      case 'hookFire':
        this.audio.hookFire();
        break;
      case 'hookLatch':
        this.audio.hookLatch();
        break;
      case 'zap':
        this.audio.zap();
        break;
      case 'explosion':
        this.audio.explosion(Boolean(flag));
        break;
      case 'splash':
        this.audio.splash();
        break;
      case 'roundStart':
        this.audio.roundStart();
        break;
      case 'roundWin':
        this.audio.roundWin();
        break;
    }
  }

  // --- ONLINE HOST/GUEST SNAPSHOT SYNC ---

  public exportArenaSnapshot(): ArenaSnapshot {
    this.netArenaDirty = false;
    return this.arena.exportSnapshot();
  }

  public applyArenaSnapshot(snap: ArenaSnapshot): void {
    this.arena.applySnapshot(snap);
    this.particles = [];
    this.texts = [];
  }

  public exportWorldSnapshot(): WorldSnapshot {
    const snap: WorldSnapshot = {
      tick: ++this.netTick,
      time: this.time,
      phase: this.phase,
      roundNumber: this.roundNumber,
      winTarget: this.winTarget,
      scores: [this.scores[0], this.scores[1]],
      winnerId: this.winnerId,
      roundBanner: this.roundBanner,
      roundSubtext: this.roundSubtext,
      seriesLine: this.seriesLine,
      players: [
        { ...this.players[0], grapple: this.players[0].grapple ? { ...this.players[0].grapple } : null },
        { ...this.players[1], grapple: this.players[1].grapple ? { ...this.players[1].grapple } : null },
      ],
      spawnerStates: this.arena.spawners.map((s) => ({
        openAmount: s.openAmount,
        chargeTimer: s.chargeTimer,
      })),
      pods: this.pods.map((p) => ({ ...p })),
      bullets: this.bullets.map((b) => ({ ...b })),
      mines: this.mines.map((m) => ({ ...m })),
      tnts: this.tnts.map((t) => ({ ...t })),
      grenades: this.grenades.map((g) => ({ ...g })),
      pucks: this.pucks.map((pk) => ({ ...pk })),
      explosions: this.explosions.map((e) => ({ ...e })),
      destroyedTiles: this.netDestroyedTiles,
      sfx: this.netSfxQueue,
      splashes: this.netSplashQueue,
      texts: this.netTextQueue,
      shakeStrength: this.shakeStrength,
      shakeTime: this.shakeTime,
    };
    this.netDestroyedTiles = [];
    this.netSfxQueue = [];
    this.netSplashQueue = [];
    this.netTextQueue = [];
    return snap;
  }

  public applyWorldSnapshot(snap: WorldSnapshot): void {
    this.mode = 'online';
    this.time = snap.time;
    this.phase = snap.phase;
    this.roundNumber = snap.roundNumber;
    this.winTarget = snap.winTarget;
    this.scores = [snap.scores[0], snap.scores[1]];
    this.winnerId = snap.winnerId;
    this.roundBanner = snap.roundBanner;
    this.roundSubtext = snap.roundSubtext;
    this.seriesLine = snap.seriesLine;
    this.players = [snap.players[0], snap.players[1]];
    this.pods = snap.pods;
    this.bullets = snap.bullets;
    this.mines = snap.mines;
    this.tnts = snap.tnts;
    this.grenades = snap.grenades;
    this.pucks = snap.pucks;
    this.explosions = snap.explosions;
    this.shakeStrength = Math.max(this.shakeStrength, snap.shakeStrength);
    this.shakeTime = Math.max(this.shakeTime, snap.shakeTime);

    for (let i = 0; i < snap.spawnerStates.length && i < this.arena.spawners.length; i++) {
      this.arena.spawners[i].openAmount = snap.spawnerStates[i].openAmount;
      this.arena.spawners[i].chargeTimer = snap.spawnerStates[i].chargeTimer;
    }

    for (const [col, row] of snap.destroyedTiles) {
      if (this.arena.tiles[row]?.[col]) {
        this.arena.tiles[row][col].solid = false;
        const tx = col * TILE_SIZE + TILE_SIZE / 2;
        const ty = row * TILE_SIZE + TILE_SIZE / 2;
        for (let k = 0; k < 4; k++) {
          this.spawnParticle({
            x: tx + (Math.random() - 0.5) * 10,
            y: ty + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 130,
            vy: -40 - Math.random() * 80,
            size: 3,
            color: k % 2 === 0 ? '#8c99b8' : '#4a5678',
            life: 0.75,
            maxLife: 0.75,
            gravity: 340,
          });
        }
      }
    }

    for (const [sx, force, spread] of snap.splashes) {
      this.arena.splashGoo(sx, force, spread);
      for (let i = 0; i < 16; i++) {
        this.spawnParticle({
          x: sx + (Math.random() - 0.5) * 12,
          y: PIT_SURFACE_Y,
          vx: (Math.random() - 0.5) * 115,
          vy: -60 - Math.random() * 105,
          size: 2 + Math.random() * 2,
          color: i % 3 === 0 ? '#ffd6e8' : '#fff7fb',
          life: 0.55,
          maxLife: 0.75,
          gravity: 340,
        });
      }
    }

    for (const ev of snap.sfx) {
      this.invokeAudio(ev.name, ev.flag);
    }

    for (const t of snap.texts) {
      this.texts.push({
        x: t.x,
        y: t.y,
        vy: -24,
        text: t.text,
        color: t.color,
        life: 0.85,
        maxLife: 0.85,
      });
    }
  }

  /** Guest runs smooth 60fps local visuals between 30Hz host snapshots. */
  public stepGuestVisuals(dt: number): void {
    this.time += dt;
    this.arena.updateGoo(dt, this.time);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateExplosions(dt);
    // Gentle micro-extrapolation for silky 60fps movement between snapshots
    if (this.phase === 'fighting') {
      for (const p of this.players) {
        if (!p.alive) continue;
        p.x = Math.max(8, Math.min(GAME_WIDTH - 8, p.x + p.vx * dt * 0.45));
        p.y += p.vy * dt * 0.45;
      }
      for (const b of this.bullets) {
        b.x += b.vx * dt * 0.5;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;

      if (pt.gravity > 200 && pt.y >= PIT_SURFACE_Y && pt.vy > 40) {
        this.arena.splashGoo(pt.x, 18, 1);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.94;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  private updateExplosions(dt: number): void {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;
      if (ex.age >= ex.duration) this.explosions.splice(i, 1);
    }
  }
}
