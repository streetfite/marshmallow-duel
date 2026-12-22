import type { GameEngine } from './engine';
import { createSpriteBank, type SpriteBank } from './sprites';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  GRID_COLS,
  GRID_ROWS,
  PIT_SURFACE_Y,
  TILE_SIZE,
} from './tuning';
import type { Player, PodSpawner } from './types';

/**
 * Modern-Retro Pixel Art Renderer
 * Faithful 1997 Marshmallow Duel visual language (metal ledges with pegs,
 * gold climbing poles with grey ball caps, 3 mechanical pincer claw pod
 * spawners, translucent pink floating pods, overhead victory flex) upgraded
 * with dynamic additive lighting and spring-simulated marshmallow goo!
 */
export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private sprites: SpriteBank;

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;

    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = GAME_WIDTH;
    this.lightCanvas.height = GAME_HEIGHT;
    this.lightCtx = this.lightCanvas.getContext('2d')!;

    this.sprites = createSpriteBank();
  }

  public render(engine: GameEngine): void {
    const ctx = this.ctx;
    ctx.save();

    if (engine.shakeTime > 0) {
      const mag = engine.shakeStrength * (engine.shakeTime / 0.24);
      const sx = Math.round((Math.random() - 0.5) * 2 * mag);
      const sy = Math.round((Math.random() - 0.5) * 2 * mag);
      ctx.translate(sx, sy);
    }

    this.drawBackdrop(ctx, engine.time);
    this.drawPoles(ctx, engine);
    this.drawTiles(ctx, engine);
    this.drawPodSpawners(ctx, engine);
    this.drawPods(ctx, engine);
    this.drawMines(ctx, engine);
    this.drawTnts(ctx, engine);
    this.drawGrenades(ctx, engine);
    this.drawPucks(ctx, engine);
    this.drawBullets(ctx, engine);
    this.drawGrapples(ctx, engine);
    this.drawPlayers(ctx, engine);
    this.drawExplosions(ctx, engine);
    this.drawParticles(ctx, engine);
    this.drawMarshmallowPit(ctx, engine);
    this.drawDynamicLights(ctx, engine);
    this.drawFloatingTexts(ctx, engine);
    this.drawBanners(ctx, engine);

    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, time: number): void {
    const grad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    grad.addColorStop(0, '#0c1022');
    grad.addColorStop(0.65, '#151c36');
    grad.addColorStop(1, '#2b2040');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle blueprint grid
    ctx.strokeStyle = 'rgba(120, 148, 220, 0.055)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= GAME_WIDTH; x += TILE_SIZE) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, PIT_SURFACE_Y);
      ctx.stroke();
    }
    for (let y = 0; y <= PIT_SURFACE_Y; y += TILE_SIZE) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(GAME_WIDTH, y + 0.5);
      ctx.stroke();
    }

    // Distant factory pillars
    ctx.fillStyle = 'rgba(10, 14, 28, 0.42)';
    for (let x = 24; x < GAME_WIDTH; x += 96) {
      ctx.fillRect(x, 0, 18, PIT_SURFACE_Y);
      ctx.fillStyle = 'rgba(255, 224, 240, 0.035)';
      ctx.fillRect(x + 2, 0, 2, PIT_SURFACE_Y);
      ctx.fillStyle = 'rgba(10, 14, 28, 0.42)';
    }

    // Floating dust motes
    for (let i = 0; i < 14; i++) {
      const px = (i * 59 + time * (4 + (i % 3) * 2)) % GAME_WIDTH;
      const py = 18 + ((i * 37) % (PIT_SURFACE_Y - 30)) + Math.sin(time + i) * 3;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 244, 0.16)' : 'rgba(120, 210, 255, 0.14)';
      ctx.fillRect(Math.floor(px), Math.floor(py), 1, 1);
    }
  }

  /**
   * Classic Marshmallow Duel vertical climbing poles:
   * Thin brown/gold metallic poles topped with small grey ball caps!
   */
  private drawPoles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const pole of engine.arena.poles) {
      const x = Math.round(pole.x);
      const len = pole.bottomY - pole.topY;

      // Shadow + brown/gold vertical pole shaft
      ctx.fillStyle = '#5c3c1e';
      ctx.fillRect(x - 2, pole.topY, 4, len);
      ctx.fillStyle = '#c48d44';
      ctx.fillRect(x - 1, pole.topY, 2, len);
      ctx.fillStyle = '#f2cc7e';
      ctx.fillRect(x - 1, pole.topY, 1, len);

      // Subtle climbing rings every 14px
      ctx.fillStyle = '#7c5328';
      for (let y = pole.topY + 8; y < pole.bottomY - 4; y += 14) {
        ctx.fillRect(x - 2, y, 4, 1);
      }

      // Iconic small grey ball cap on top!
      ctx.fillStyle = '#38435e';
      ctx.fillRect(x - 3, pole.topY - 4, 6, 5);
      ctx.fillStyle = '#9aa8c7';
      ctx.fillRect(x - 2, pole.topY - 4, 4, 4);
      ctx.fillStyle = '#e2ebff';
      ctx.fillRect(x - 2, pole.topY - 3, 2, 2);

      // Bottom endcap finial
      ctx.fillStyle = '#6f7c9b';
      ctx.fillRect(x - 2, pole.bottomY - 1, 4, 2);
    }
  }

  /**
   * Horizontal grey metal platforms with small pegs/brackets underneath!
   */
  private drawTiles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const tiles = engine.arena.tiles;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const cell = tiles[r][c];
        if (!cell.solid) continue;

        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        // Sleek grey metal platform deck (top 9px solid plate + pegs underneath!)
        ctx.fillStyle = '#5a6685';
        ctx.fillRect(x, y, TILE_SIZE, 9);

        // Crisp bright metallic top sheen
        ctx.fillStyle = '#cfd9f2';
        ctx.fillRect(x, y, TILE_SIZE, 2);
        ctx.fillStyle = '#9aa8cc';
        ctx.fillRect(x, y + 2, TILE_SIZE, 2);

        // Dark underside shadow
        ctx.fillStyle = '#252d44';
        ctx.fillRect(x, y + 8, TILE_SIZE, 2);

        // Center rivets
        ctx.fillStyle = '#2b344d';
        ctx.fillRect(x + 3, y + 5, 2, 2);
        ctx.fillRect(x + TILE_SIZE - 5, y + 5, 2, 2);
        ctx.fillStyle = '#b9c6e8';
        ctx.fillRect(x + 3, y + 5, 1, 1);
        ctx.fillRect(x + TILE_SIZE - 5, y + 5, 1, 1);

        // Classic little pegs / support brackets underneath the ledge!
        ctx.fillStyle = '#3b4563';
        ctx.fillRect(x + 2, y + 10, 3, 4);
        ctx.fillRect(x + TILE_SIZE - 5, y + 10, 3, 4);
        ctx.fillStyle = '#7c8bb0';
        ctx.fillRect(x + 2, y + 10, 1, 3);
        ctx.fillRect(x + TILE_SIZE - 5, y + 10, 1, 3);

        // Ledge endcap trim
        const leftOpen = c === 0 || !tiles[r][c - 1].solid;
        const rightOpen = c === GRID_COLS - 1 || !tiles[r][c + 1].solid;
        if (leftOpen) {
          ctx.fillStyle = '#232b42';
          ctx.fillRect(x, y, 1, 9);
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(x + 1, y + 2, 1, 5);
        }
        if (rightOpen) {
          ctx.fillStyle = '#232b42';
          ctx.fillRect(x + TILE_SIZE - 1, y, 1, 9);
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(x + TILE_SIZE - 2, y + 2, 1, 5);
        }
      }
    }
  }

  /**
   * Three-point mechanical pincer claw pod spawners (top-center, left wall, right wall)!
   */
  private drawPodSpawners(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const sp of engine.arena.spawners) {
      this.drawSingleSpawner(ctx, sp, engine.time);
    }
  }

  private drawSingleSpawner(ctx: CanvasRenderingContext2D, sp: PodSpawner, time: number): void {
    const spread = 2 + Math.round(sp.openAmount * 5);
    const charging = sp.chargeTimer > 0;
    const pulse = charging ? (Math.sin(time * 28) > 0 ? '#ff6ec7' : '#ffffff') : '#6f7fa6';

    ctx.save();
    ctx.translate(Math.round(sp.x), Math.round(sp.y));

    if (sp.side === 'left') ctx.rotate(-Math.PI / 2);
    else if (sp.side === 'right') ctx.rotate(Math.PI / 2);

    // Mounted mechanical base housing (pointing downward in local space)
    ctx.fillStyle = '#262f4a';
    ctx.fillRect(-10, -8, 20, 9);
    ctx.fillStyle = '#6d7ca3';
    ctx.fillRect(-8, -7, 16, 6);
    ctx.fillStyle = '#9aaad4';
    ctx.fillRect(-6, -6, 12, 2);

    // Status LED on emitter core
    ctx.fillStyle = pulse;
    ctx.fillRect(-2, -3, 4, 3);

    // Left pincer claw arm
    ctx.fillStyle = '#8b99bd';
    ctx.fillRect(-spread - 4, 1, 3, 6);
    ctx.fillStyle = '#d3def7';
    ctx.fillRect(-spread - 2, 5, 4, 3);

    // Right pincer claw arm
    ctx.fillStyle = '#8b99bd';
    ctx.fillRect(spread + 1, 1, 3, 6);
    ctx.fillStyle = '#d3def7';
    ctx.fillRect(spread - 2, 5, 4, 3);

    // Glowing pink pod emerging while charging!
    if (charging) {
      ctx.fillStyle = 'rgba(255, 118, 198, 0.75)';
      ctx.beginPath();
      ctx.arc(0, 5, 3 + sp.openAmount * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Iconic translucent pink floating pods containing crisp weapon icons!
   * At round end, remaining pods distort with classic green spikes!
   */
  private drawPods(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const pk of engine.pods) {
      const x = Math.round(pk.x);
      const y = Math.round(pk.y);
      const sprite = this.sprites.pickups[pk.kind];

      if (pk.spiked) {
        // Distorted green-spiked end-of-round pod homage!
        ctx.fillStyle = '#4ade80';
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + engine.time * 5;
          const sx = x + Math.cos(ang) * 9;
          const sy = y + Math.sin(ang) * 9;
          ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 3);
        }
      }

      // Translucent pink bubble shell
      ctx.save();
      ctx.fillStyle =
        pk.kind === 'death'
          ? 'rgba(255, 70, 120, 0.34)'
          : 'rgba(255, 132, 206, 0.34)';
      ctx.beginPath();
      ctx.arc(x, y, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Bubble rim + glossy specular highlight
      ctx.strokeStyle = pk.spiked ? '#86efac' : 'rgba(255, 186, 232, 0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(x - 5, y - 5, 2, 2);
      ctx.fillRect(x - 3, y - 6, 2, 1);
      ctx.restore();

      // Crisp weapon icon floating inside the pod!
      ctx.drawImage(sprite, Math.round(x - sprite.width / 2), Math.round(y - sprite.height / 2));
    }
  }

  private drawMines(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const m of engine.mines) {
      const x = Math.round(m.x);
      const y = Math.round(m.y);
      ctx.fillStyle = '#20263b';
      ctx.fillRect(x - 4, y - 2, 8, 5);
      ctx.fillStyle = '#8b99bd';
      ctx.fillRect(x - 3, y - 1, 6, 3);

      const blink = Math.sin(m.pulsePhase) > 0;
      ctx.fillStyle = m.armed ? (blink ? '#ff2e55' : '#6e1024') : '#ffd166';
      ctx.fillRect(x - 1, y - 3, 2, 2);
    }
  }

  private drawTnts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const t of engine.tnts) {
      const x = Math.round(t.x);
      const y = Math.round(t.y);
      const flash = t.fuseTimer < 0.7 && Math.floor(engine.time * 18) % 2 === 0;

      // Red dynamite crate/bundle
      ctx.fillStyle = '#1e0b12';
      ctx.fillRect(x - 5, y - 5, 10, 10);
      ctx.fillStyle = flash ? '#ffffff' : '#ff3b5c';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = '#242b42';
      ctx.fillRect(x - 4, y - 1, 8, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 2, y - 3, 4, 1);

      // Burning fuse wick
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x + 1, y - 7, 2, 2);
    }
  }

  private drawGrenades(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const g of engine.grenades) {
      const x = Math.round(g.x);
      const y = Math.round(g.y);
      const flash = g.fuseTimer < 0.45 && Math.floor(engine.time * 20) % 2 === 0;
      ctx.fillStyle = '#101d12';
      ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.fillStyle = flash ? '#ffffff' : '#4ade80';
      ctx.fillRect(x - 2, y - 2, 4, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 1, y - 4, 2, 1);
    }
  }

  private drawPucks(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const pk of engine.pucks) {
      const x = Math.round(pk.x);
      const y = Math.round(pk.y);
      ctx.fillStyle = '#241236';
      ctx.fillRect(x - 5, y - 3, 10, 6);
      ctx.fillStyle = '#b55cff';
      ctx.fillRect(x - 4, y - 2, 8, 4);
      const offset = Math.round(Math.cos(pk.spin) * 2);
      ctx.fillStyle = '#a6ff4d';
      ctx.fillRect(x + offset - 1, y - 1, 2, 2);
    }
  }

  private drawBullets(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const b of engine.bullets) {
      const x = Math.round(b.x);
      const y = Math.round(b.y);
      const tail = b.vx > 0 ? -7 : 3;
      ctx.fillStyle = '#ff9f43';
      ctx.fillRect(x + tail, y - 1, 5, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 2, y - 1, 4, 2);
    }
  }

  private drawGrapples(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const p of engine.players) {
      if (!p.alive || !p.grapple) continue;
      const g = p.grapple;
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(p.x), Math.round(p.y - 9));
      ctx.lineTo(Math.round(g.x), Math.round(g.y));
      ctx.stroke();

      // Grappling claw tip
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(Math.round(g.x) - 2, Math.round(g.y) - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(g.x) - 1, Math.round(g.y) - 1, 2, 2);
      ctx.restore();
    }
  }

  private drawPlayers(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const p of engine.players) {
      this.drawPlayer(ctx, p, engine.time);
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: Player, time: number): void {
    if (!p.alive && p.sinkTimer > 0.65) return;

    const set = p.id === 0 ? this.sprites.p1 : this.sprites.p2;
    let sprite = set.idle;

    if (p.celebrating) {
      // Iconic overhead double-arm victory flex!
      sprite = Math.floor(time * 7) % 2 === 0 ? set.victory1 : set.victory2;
    } else if (p.dazeTimer > 0) {
      sprite = set.daze;
    } else if (p.onPole) {
      sprite = Math.floor(p.y / 6) % 2 === 0 ? set.climb1 : set.climb2;
    } else if (!p.grounded) {
      sprite = set.jump;
    } else if (p.ducking) {
      sprite = set.duck;
    } else if (Math.abs(p.vx) > 14) {
      sprite = Math.floor(p.animTime * 11) % 2 === 0 ? set.run1 : set.run2;
    }

    ctx.save();

    if (p.invisTimer > 0 && p.alive && !p.celebrating) {
      const alpha = p.invisRevealTimer > 0 ? 0.55 : 0.1 + 0.06 * Math.sin(time * 9);
      ctx.globalAlpha = alpha;
    } else if (!p.alive) {
      ctx.globalAlpha = Math.max(0, 1 - p.sinkTimer * 1.4);
    }

    const drawX = Math.round(p.x);
    const drawY = Math.round(p.y);

    // Parachute canopy above head!
    if (p.chuteOpen && p.alive) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(drawX - 4, drawY - 12);
      ctx.lineTo(drawX - 9, drawY - 22);
      ctx.moveTo(drawX + 4, drawY - 12);
      ctx.lineTo(drawX + 9, drawY - 22);
      ctx.stroke();

      ctx.fillStyle = '#ff66b3';
      ctx.beginPath();
      ctx.arc(drawX, drawY - 21, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fff4fa';
      ctx.fillRect(drawX - 3, drawY - 30, 6, 8);
    }

    ctx.save();
    ctx.translate(drawX, drawY);
    const scaleY = p.squash;
    const scaleX = (p.facing < 0 && !p.celebrating ? -1 : 1) * (2 - scaleY);
    ctx.scale(scaleX, scaleY);

    // Comical slight tilt when flailing in mid-air
    if (p.dazeTimer > 0) {
      ctx.rotate(Math.sin(time * 28) * 0.25);
    }

    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height + 1);

    if (p.bootsTimer > 0 && p.alive) {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-4, -2, 3, 2);
      ctx.fillRect(1, -2, 3, 2);
    }

    if (p.heldItem === 'gun' && p.alive && !p.onPole && !p.celebrating) {
      const gy = p.ducking ? -6 : -10;
      ctx.fillStyle = '#141726';
      ctx.fillRect(3, gy - 1, 7, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(4, gy, 5, 2);
    }

    ctx.restore();

    // 1000 Volts crackling aura
    if (p.voltsTimer > 0 && p.alive) {
      ctx.strokeStyle = Math.floor(time * 24) % 2 === 0 ? '#38e8ff' : '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + time * 12;
        const r = 8 + (i % 2 === 0 ? 3 : -1);
        const lx = drawX + Math.cos(ang) * r;
        const ly = drawY - 8 + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(lx, ly);
        else ctx.lineTo(lx, ly);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // Tiny overhead marker
    if (p.alive && (p.invisTimer <= 0 || p.celebrating)) {
      ctx.fillStyle = p.color;
      ctx.fillRect(drawX - 1, drawY - (p.ducking ? 12 : 19), 2, 2);
    }

    ctx.restore();
  }

  private drawExplosions(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const ex of engine.explosions) {
      const t = ex.age / ex.duration;
      const r = ex.radius * (0.35 + t * 0.85);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = t < 0.35 ? '#ffffff' : t < 0.7 ? '#ffd166' : '#ff4d6d';
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const pt of engine.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.ceil(pt.size), Math.ceil(pt.size));
      ctx.restore();
    }
  }

  private drawMarshmallowPit(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const cols = engine.arena.gooColumns;
    const step = engine.arena.gooStep;

    const gooGrad = ctx.createLinearGradient(0, PIT_SURFACE_Y - 4, 0, GAME_HEIGHT);
    gooGrad.addColorStop(0, '#fff7fb');
    gooGrad.addColorStop(0.28, '#ffe3f1');
    gooGrad.addColorStop(0.75, '#f2b8d8');
    gooGrad.addColorStop(1, '#c978ad');

    ctx.beginPath();
    ctx.moveTo(0, GAME_HEIGHT);
    for (let i = 0; i < cols.length; i++) {
      const x = i * step;
      const y = PIT_SURFACE_Y + cols[i].height;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(GAME_WIDTH, GAME_HEIGHT);
    ctx.closePath();
    ctx.fillStyle = gooGrad;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < cols.length; i++) {
      const x = i * step;
      const y = PIT_SURFACE_Y + cols[i].height;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (const b of engine.arena.gooBubbles) {
      ctx.fillStyle = '#fff9fc';
      ctx.beginPath();
      ctx.arc(Math.round(b.x), Math.round(b.y), b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2b8d8';
      ctx.fillRect(Math.round(b.x - 1), Math.round(b.y + 1), 1, 1);
    }
  }

  private drawDynamicLights(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const lctx = this.lightCtx;
    lctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const addGlow = (x: number, y: number, radius: number, color: string): void => {
      const g = lctx.createRadialGradient(x, y, 1, x, y, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, radius, 0, Math.PI * 2);
      lctx.fill();
    };

    // Soft underglow rising from marshmallow pit
    const pitGlow = lctx.createLinearGradient(0, PIT_SURFACE_Y - 28, 0, PIT_SURFACE_Y + 6);
    pitGlow.addColorStop(0, 'rgba(255, 200, 232, 0)');
    pitGlow.addColorStop(1, 'rgba(255, 210, 238, 0.22)');
    lctx.fillStyle = pitGlow;
    lctx.fillRect(0, PIT_SURFACE_Y - 28, GAME_WIDTH, 34);

    // Charging spawner glow
    for (const sp of engine.arena.spawners) {
      if (sp.chargeTimer > 0) {
        addGlow(sp.x, sp.y, 24, 'rgba(255, 118, 198, 0.45)');
      }
    }

    // Translucent pink pods glow
    for (const pk of engine.pods) {
      addGlow(
        pk.x,
        pk.y,
        18,
        pk.kind === 'death' ? 'rgba(255, 46, 85, 0.32)' : 'rgba(255, 132, 206, 0.28)',
      );
    }

    for (const p of engine.players) {
      if (!p.alive || (p.invisTimer > 0 && !p.celebrating)) continue;
      if (p.voltsTimer > 0) {
        addGlow(p.x, p.y - 8, 34, 'rgba(56, 232, 255, 0.55)');
      } else {
        addGlow(p.x, p.y - 8, 18, p.id === 0 ? 'rgba(255, 77, 109, 0.22)' : 'rgba(56, 232, 255, 0.22)');
      }
    }

    for (const b of engine.bullets) addGlow(b.x, b.y, 16, 'rgba(255, 214, 102, 0.5)');
    for (const m of engine.mines) if (m.armed) addGlow(m.x, m.y, 16, 'rgba(255, 46, 85, 0.35)');
    for (const t of engine.tnts) addGlow(t.x, t.y - 4, 22, 'rgba(255, 120, 70, 0.45)');
    for (const pk of engine.pucks) addGlow(pk.x, pk.y, 20, 'rgba(166, 255, 77, 0.45)');
    for (const ex of engine.explosions) {
      const alpha = Math.max(0, 0.78 * (1 - ex.age / ex.duration));
      addGlow(ex.x, ex.y, ex.radius * 2.1, `rgba(255, 170, 70, ${alpha})`);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.lightCanvas, 0, 0);
    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.save();
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    for (const t of engine.texts) {
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.fillStyle = '#0d1020';
      ctx.fillText(t.text, Math.round(t.x) + 1, Math.round(t.y) + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, Math.round(t.x), Math.round(t.y));
    }
    ctx.restore();
  }

  /**
   * Classic Marshmallow Duel Matchup Splash & Between-Round Series Scorecard!
   */
  private drawBanners(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (!engine.roundBanner || engine.phase === 'menu') return;

    const top = engine.phase === 'round_over' ? 24 : 68;
    const height = engine.seriesLine ? 54 : 42;

    ctx.save();
    // Classic blue-to-red subtle gradient strip
    const grad = ctx.createLinearGradient(0, top, GAME_WIDTH, top);
    grad.addColorStop(0, 'rgba(22, 34, 92, 0.86)');
    grad.addColorStop(0.5, 'rgba(14, 16, 36, 0.9)');
    grad.addColorStop(1, 'rgba(104, 22, 46, 0.86)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, top, GAME_WIDTH, height);

    ctx.fillStyle = 'rgba(255, 209, 102, 0.65)';
    ctx.fillRect(0, top, GAME_WIDTH, 1);
    ctx.fillRect(0, top + height - 1, GAME_WIDTH, 1);

    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#101322';
    ctx.fillText(engine.roundBanner, GAME_WIDTH / 2 + 1, top + 19);
    ctx.fillStyle = '#fff6f9';
    ctx.fillText(engine.roundBanner, GAME_WIDTH / 2, top + 18);

    if (engine.seriesLine) {
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(engine.seriesLine, GAME_WIDTH / 2, top + 34);
    }

    if (engine.roundSubtext) {
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#b9c8f0';
      ctx.fillText(engine.roundSubtext, GAME_WIDTH / 2, top + (engine.seriesLine ? 47 : 33));
    }
    ctx.restore();
  }
}
