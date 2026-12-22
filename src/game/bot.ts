import type { Arena } from './arena';
import { PIT_SURFACE_Y, TILE_SIZE } from './tuning';
import type {
  BotDifficulty,
  Bullet,
  Grenade,
  Mine,
  NukePuck,
  Player,
  PlayerInput,
  PodEntity,
  TntPack,
} from './types';

export interface BotContext {
  self: Player;
  enemy: Player;
  arena: Arena;
  pods: PodEntity[];
  bullets: Bullet[];
  mines: Mine[];
  tnts: TntPack[];
  grenades: Grenade[];
  pucks: NukePuck[];
  difficulty: BotDifficulty;
  dt: number;
}

/**
 * Arcade AI bot that navigates tiered girders & climbing poles, ducks
 * horizontal bullets, flees live TNT/Death pods, grabs floating pink pods,
 * and uses all 12 classic weapons including emergency Grappling Hook saves!
 */
export class BotBrain {
  private decisionTimer = 0;
  private wanderDir: -1 | 1 = -1;
  private jumpCooldown = 0;
  private actionCooldown = 0;
  private wasJumping = false;

  public reset(): void {
    this.decisionTimer = 0;
    this.jumpCooldown = 0;
    this.actionCooldown = 0;
    this.wasJumping = false;
  }

  public think(ctx: BotContext): PlayerInput {
    const { self, enemy, arena, pods, bullets, mines, tnts, grenades, pucks, difficulty, dt } = ctx;

    const out: PlayerInput = {
      left: false,
      right: false,
      up: false,
      down: false,
      jumpPressed: false,
      actionPressed: false,
    };

    if (!self.alive) return out;

    this.decisionTimer -= dt;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    this.actionCooldown = Math.max(0, this.actionCooldown - dt);

    if (this.decisionTimer <= 0) {
      this.decisionTimer = difficulty === 'fierce' ? 0.12 : 0.24;
      if (Math.random() < 0.25) {
        this.wanderDir = Math.random() < 0.5 ? -1 : 1;
      }
    }

    // 1. Emergency Bullet Duck!
    for (const b of bullets) {
      if (b.ownerId === self.id) continue;
      const dx = self.x - b.x;
      const approaching = (dx > 0 && b.vx > 0) || (dx < 0 && b.vx < 0);
      const closeX = Math.abs(dx) < (difficulty === 'fierce' ? 92 : 60);
      const sameHeight = b.y > self.y - 16 && b.y < self.y - 5;
      if (approaching && closeX && sameHeight && self.grounded) {
        out.down = true;
        return out;
      }
    }

    // 2. Emergency pit rescue with Hook, Warp, or Parachute!
    if (!self.grounded && !self.onPole && self.vy > 25 && self.y > PIT_SURFACE_Y - 56) {
      if (self.chuteTimer > 0) {
        out.up = true;
      }
      if ((self.heldItem === 'hook' || self.heldItem === 'warp') && this.actionCooldown <= 0) {
        out.actionPressed = true;
        this.actionCooldown = 0.45;
      }
    }

    // 3. Jump over Nuke Pucks or armed Mines
    for (const p of pucks) {
      const dx = self.x - p.x;
      const approaching = (dx > 0 && p.vx > 0) || (dx < 0 && p.vx < 0);
      if (approaching && Math.abs(dx) < 44 && Math.abs(p.y - self.y) < 18 && self.grounded && this.jumpCooldown <= 0) {
        out.up = true;
        out.jumpPressed = true;
        this.jumpCooldown = 0.36;
      }
    }
    for (const m of mines) {
      if (!m.armed) continue;
      if (Math.abs(m.x - self.x) < 26 && Math.abs(m.y - self.y) < 16 && self.grounded && this.jumpCooldown <= 0) {
        out.up = true;
        out.jumpPressed = true;
        this.jumpCooldown = 0.35;
      }
    }

    // 4. Flee nearby TNT, live Grenades, Death pods, or 1000V enemy
    let fleeX: number | null = null;
    for (const t of tnts) {
      if (Math.hypot(t.x - self.x, t.y - self.y) < 62) {
        fleeX = t.x;
        break;
      }
    }
    if (fleeX === null) {
      for (const g of grenades) {
        if (Math.hypot(g.x - self.x, g.y - self.y) < 42) {
          fleeX = g.x;
          break;
        }
      }
    }
    if (fleeX === null) {
      for (const pk of pods) {
        if (pk.kind === 'death' && Math.hypot(pk.x - self.x, pk.y - self.y) < 30) {
          fleeX = pk.x;
          break;
        }
      }
    }
    if (
      fleeX === null &&
      enemy.alive &&
      enemy.voltsTimer > 0 &&
      self.voltsTimer <= 0 &&
      Math.hypot(enemy.x - self.x, enemy.y - self.y) < 110
    ) {
      fleeX = enemy.x;
    }

    // 5. Choose target: flee danger, grab drifting pod, or hunt enemy
    let targetX = enemy.alive ? enemy.x : self.x + this.wanderDir * 40;
    let targetY = enemy.alive ? enemy.y : self.y;
    let chasingPod = false;

    if (fleeX !== null) {
      targetX = self.x + (self.x < fleeX ? -90 : 90);
      targetY = self.y - 26;
    } else {
      let bestPodScore = 9999;
      for (const pk of pods) {
        if (pk.kind === 'death' || pk.spiked) continue;
        const d = Math.hypot(pk.x - self.x, pk.y - self.y);
        const enemyDist = enemy.alive ? Math.hypot(pk.x - enemy.x, pk.y - enemy.y) : 999;
        const score = d - (self.heldItem ? 0 : 48) - (d < enemyDist ? 20 : 0);
        if (score < bestPodScore && d < 175) {
          bestPodScore = score;
          targetX = pk.x;
          targetY = pk.y + 8;
          chasingPod = true;
        }
      }
    }

    // 6. Navigate platforms & climbing poles
    const dx = targetX - self.x;
    const dy = targetY - self.y;
    const desiredDir: -1 | 1 = dx < -6 ? -1 : dx > 6 ? 1 : this.wanderDir;

    if (self.onPole) {
      if (dy < -10) out.up = true;
      else if (dy > 14 && self.y < PIT_SURFACE_Y - 34) out.down = true;
      else {
        if (desiredDir < 0) out.left = true;
        else out.right = true;
        out.up = true;
        out.jumpPressed = !this.wasJumping;
      }
    } else {
      if (Math.abs(dx) > 8) {
        if (desiredDir < 0) out.left = true;
        else out.right = true;
      }

      if (self.grounded) {
        const probeX = self.x + desiredDir * 12;
        const groundAhead = arena.isSolidAtPixel(probeX, self.y + 4);
        if (!groundAhead) {
          const landingAcross =
            arena.isSolidAtPixel(self.x + desiredDir * 36, self.y + 4) ||
            arena.isSolidAtPixel(self.x + desiredDir * 52, self.y + 4) ||
            arena.isSolidAtPixel(self.x + desiredDir * 36, self.y + 20) ||
            arena.isSolidAtPixel(self.x + desiredDir * 44, self.y - 16);

          if (landingAcross && this.jumpCooldown <= 0) {
            out.up = true;
            out.jumpPressed = true;
            this.jumpCooldown = 0.42;
          } else if (!chasingPod && Math.abs(dy) < 20) {
            out.left = desiredDir > 0;
            out.right = desiredDir < 0;
          }
        }
      }

      // Climb vertical poles when target is above
      if (dy < -24) {
        let nearestPoleX: number | null = null;
        let nearestPoleDist = 96;
        for (const pole of arena.poles) {
          if (self.y >= pole.topY && self.y <= pole.bottomY + 18) {
            const pd = Math.abs(pole.x - self.x);
            if (pd < nearestPoleDist) {
              nearestPoleDist = pd;
              nearestPoleX = pole.x;
            }
          }
        }
        if (nearestPoleX !== null) {
          if (Math.abs(nearestPoleX - self.x) < 10) {
            out.up = true;
            if (self.grounded && this.jumpCooldown <= 0) {
              out.jumpPressed = true;
              this.jumpCooldown = 0.3;
            }
          } else {
            out.left = nearestPoleX < self.x;
            out.right = nearestPoleX > self.x;
          }
        } else if (self.grounded && this.jumpCooldown <= 0) {
          const overhead =
            arena.isSolidAtPixel(self.x + desiredDir * TILE_SIZE, self.y - 30) ||
            arena.isSolidAtPixel(self.x, self.y - 30);
          if (overhead || (self.bootsTimer > 0 && Math.random() < 0.08)) {
            out.up = true;
            out.jumpPressed = true;
            this.jumpCooldown = 0.48;
          }
        }
      }

      // Aggressive stomp jump near enemy
      if (
        enemy.alive &&
        fleeX === null &&
        Math.abs(enemy.x - self.x) < 38 &&
        Math.abs(enemy.y - self.y) < 14 &&
        self.grounded &&
        this.jumpCooldown <= 0 &&
        Math.random() < (difficulty === 'fierce' ? 0.16 : 0.06)
      ) {
        out.up = true;
        out.jumpPressed = true;
        this.jumpCooldown = 0.5;
      }
    }

    // 7. Tactical Weapon Usage!
    if (self.heldItem && this.actionCooldown <= 0 && enemy.alive) {
      const alignedY = Math.abs(enemy.y - self.y) < 12;
      const facingEnemy =
        (enemy.x > self.x && self.facing === 1) || (enemy.x < self.x && self.facing === -1);
      const fireChance = difficulty === 'fierce' ? 0.85 : 0.48;

      if (self.heldItem === 'gun' && alignedY && facingEnemy && !enemy.ducking && Math.random() < fireChance) {
        out.actionPressed = true;
        this.actionCooldown = difficulty === 'fierce' ? 0.32 : 0.55;
      } else if (self.heldItem === 'grenade' && facingEnemy && Math.abs(enemy.x - self.x) < 130 && Math.random() < fireChance) {
        out.actionPressed = true;
        this.actionCooldown = 0.55;
      } else if (self.heldItem === 'puck' && facingEnemy && Math.abs(enemy.y - self.y) < 32 && self.grounded) {
        out.actionPressed = true;
        this.actionCooldown = 0.5;
      } else if (self.heldItem === 'mine' && self.grounded && Math.abs(enemy.x - self.x) < 95) {
        out.actionPressed = true;
        this.actionCooldown = 0.6;
      } else if (self.heldItem === 'tnt' && self.grounded && Math.hypot(enemy.x - self.x, enemy.y - self.y) < 88) {
        out.actionPressed = true;
        this.actionCooldown = 0.7;
      } else if (self.heldItem === 'hook' && dy < -48 && Math.random() < 0.06) {
        out.actionPressed = true;
        this.actionCooldown = 0.7;
      } else if (self.heldItem === 'warp' && fleeX !== null) {
        out.actionPressed = true;
        this.actionCooldown = 0.8;
      }
    }

    this.wasJumping = out.up;
    return out;
  }
}
