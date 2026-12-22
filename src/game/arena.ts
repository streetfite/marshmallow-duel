import {
  GAME_WIDTH,
  GRID_COLS,
  GRID_ROWS,
  PIT_SURFACE_Y,
  TILE_SIZE,
} from './tuning';
import type { ArenaSnapshot } from './net';
import type { GooBubble, GooColumn, PodSpawner, Pole, TileCell } from './types';

export interface SpawnPoint {
  x: number;
  y: number;
}

export class Arena {
  public tiles: TileCell[][] = [];
  public poles: Pole[] = [];
  public spawners: PodSpawner[] = [];
  public spawns: [SpawnPoint, SpawnPoint] = [
    { x: 64, y: 128 },
    { x: GAME_WIDTH - 64, y: 128 },
  ];
  public arenaName = 'GIRDER BAY';

  // Squishy marshmallow pit wave physics (1 column every 4px)
  public readonly gooStep = 4;
  public gooColumns: GooColumn[] = [];
  public gooBubbles: GooBubble[] = [];
  private bubbleSpawnTimer = 0;

  constructor() {
    this.initGoo();
    this.initSpawners();
    this.generate();
  }

  private initSpawners(): void {
    // Authentic 3-point mechanical pincer claw pod spawners:
    // Top-center ceiling, far-left wall, and far-right wall!
    this.spawners = [
      { side: 'top', x: GAME_WIDTH / 2, y: 8, openAmount: 0, chargeTimer: 0, pendingKind: null },
      { side: 'left', x: 8, y: 76, openAmount: 0, chargeTimer: 0, pendingKind: null },
      { side: 'right', x: GAME_WIDTH - 8, y: 76, openAmount: 0, chargeTimer: 0, pendingKind: null },
    ];
  }

  private initGoo(): void {
    const count = Math.ceil(GAME_WIDTH / this.gooStep) + 1;
    this.gooColumns = Array.from({ length: count }, () => ({
      height: 0,
      velocity: 0,
    }));
    this.gooBubbles = [];
  }

  public splashGoo(x: number, force: number, spread = 2): void {
    const center = Math.round(x / this.gooStep);
    for (let i = -spread; i <= spread; i++) {
      const idx = center + i;
      if (idx >= 0 && idx < this.gooColumns.length) {
        const falloff = 1 - Math.abs(i) / (spread + 1);
        this.gooColumns[idx].velocity += force * falloff;
      }
    }
  }

  public updateGoo(dt: number, time: number): void {
    const tension = 165;
    const damping = 5.4;
    const cols = this.gooColumns;

    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const simmer = Math.sin(time * 2.4 + i * 0.28) * 1.1;
      const accel = -tension * (c.height - simmer * 0.25) - damping * c.velocity;
      c.velocity += accel * dt;
      c.height += c.velocity * dt;
    }

    const leftDeltas = new Float32Array(cols.length);
    const rightDeltas = new Float32Array(cols.length);
    const spread = 0.24;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < cols.length; i++) {
        if (i > 0) {
          leftDeltas[i] = spread * (cols[i].height - cols[i - 1].height);
          cols[i - 1].velocity += leftDeltas[i] * 26;
        }
        if (i < cols.length - 1) {
          rightDeltas[i] = spread * (cols[i].height - cols[i + 1].height);
          cols[i + 1].velocity += rightDeltas[i] * 26;
        }
      }
      for (let i = 0; i < cols.length; i++) {
        if (i > 0) cols[i - 1].height += leftDeltas[i];
        if (i < cols.length - 1) cols[i + 1].height += rightDeltas[i];
      }
    }

    this.bubbleSpawnTimer -= dt;
    if (this.bubbleSpawnTimer <= 0) {
      this.bubbleSpawnTimer = 0.22 + Math.random() * 0.42;
      if (this.gooBubbles.length < 18) {
        this.gooBubbles.push({
          x: 8 + Math.random() * (GAME_WIDTH - 16),
          y: PIT_SURFACE_Y + 6 + Math.random() * 14,
          radius: 1.2,
          maxRadius: 2.5 + Math.random() * 3.5,
          speed: 8 + Math.random() * 12,
        });
      }
    }

    for (let i = this.gooBubbles.length - 1; i >= 0; i--) {
      const b = this.gooBubbles[i];
      b.y -= b.speed * dt;
      b.radius = Math.min(b.maxRadius, b.radius + 3.2 * dt);
      if (b.y <= PIT_SURFACE_Y + 1) {
        this.splashGoo(b.x, -16, 1);
        this.gooBubbles.splice(i, 1);
      }
    }
  }

  public getGooSurfaceY(x: number): number {
    const idx = Math.max(0, Math.min(this.gooColumns.length - 1, Math.round(x / this.gooStep)));
    return PIT_SURFACE_Y + this.gooColumns[idx].height;
  }

  public isSolid(col: number, row: number): boolean {
    if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return false;
    return this.tiles[row][col].solid;
  }

  public isSolidAtPixel(x: number, y: number): boolean {
    const col = Math.floor(x / TILE_SIZE);
    const row = Math.floor(y / TILE_SIZE);
    return this.isSolid(col, row);
  }

  public destroyTilesInRadius(
    cx: number,
    cy: number,
    radius: number,
  ): Array<{ col: number; row: number; x: number; y: number }> {
    const destroyed: Array<{ col: number; row: number; x: number; y: number }> = [];
    const minCol = Math.max(0, Math.floor((cx - radius) / TILE_SIZE));
    const maxCol = Math.min(GRID_COLS - 1, Math.floor((cx + radius) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor((cy - radius) / TILE_SIZE));
    const maxRow = Math.min(GRID_ROWS - 1, Math.floor((cy + radius) / TILE_SIZE));

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const cell = this.tiles[r][c];
        if (!cell.solid || !cell.destructible) continue;
        const tx = c * TILE_SIZE + TILE_SIZE / 2;
        const ty = r * TILE_SIZE + TILE_SIZE / 2;
        if (Math.hypot(tx - cx, ty - cy) <= radius + 4) {
          cell.solid = false;
          destroyed.push({ col: c, row: r, x: tx, y: ty });
        }
      }
    }
    return destroyed;
  }

  public exportSnapshot(): ArenaSnapshot {
    let tileMask = '';
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        tileMask += this.tiles[r][c].solid ? '1' : '0';
      }
    }
    return {
      arenaName: this.arenaName,
      tileMask,
      poles: this.poles.map((p) => ({ ...p })),
      spawners: this.spawners.map((s) => ({ side: s.side, x: s.x, y: s.y })),
    };
  }

  public applySnapshot(snap: ArenaSnapshot): void {
    this.arenaName = snap.arenaName;
    this.tiles = Array.from({ length: GRID_ROWS }, (_, r) =>
      Array.from({ length: GRID_COLS }, (_, c) => ({
        solid: snap.tileMask[r * GRID_COLS + c] === '1',
        destructible: true,
        variant: (c + r) % 3,
      })),
    );
    this.poles = snap.poles.map((p) => ({ ...p }));
    this.spawners = snap.spawners.map((s) => ({
      side: s.side,
      x: s.x,
      y: s.y,
      openAmount: 0,
      chargeTimer: 0,
      pendingKind: null,
    }));
    this.initGoo();
  }

  public getSafeWarpSpots(): Array<{ x: number; y: number }> {
    const spots: Array<{ x: number; y: number }> = [];
    for (let r = 2; r <= 10; r++) {
      for (let c = 1; c < GRID_COLS - 1; c++) {
        if (this.tiles[r][c].solid && !this.tiles[r - 1][c].solid && !this.tiles[r - 2][c].solid) {
          spots.push({
            x: c * TILE_SIZE + TILE_SIZE / 2,
            y: r * TILE_SIZE,
          });
        }
      }
    }
    return spots;
  }

  /**
   * Generates a fresh Marshmallow Duel tiered platform arena with
   * vertical climbing poles (topped with grey ball caps) and 3 pincer claws.
   */
  public generate(): void {
    this.tiles = Array.from({ length: GRID_ROWS }, () =>
      Array.from({ length: GRID_COLS }, () => ({
        solid: false,
        destructible: true,
        variant: 0,
      })),
    );
    this.poles = [];
    this.initGoo();
    this.initSpawners();

    const style = Math.floor(Math.random() * 5);
    const names = ['GIRDER BAY', 'SCAFFOLD PIT', 'TWIN TOWERS', 'SKY CATWALKS', 'CLASSIC STACKS'];
    this.arenaName = names[style];

    const placeSegment = (row: number, startCol: number, len: number, destructible = true): void => {
      for (let c = startCol; c < startCol + len; c++) {
        if (c >= 0 && c < GRID_COLS && row >= 2 && row <= 11) {
          this.tiles[row][c] = {
            solid: true,
            destructible,
            variant: (c + row) % 3,
          };
        }
      }
    };

    const placeMirrored = (row: number, startCol: number, len: number, destructible = true): void => {
      placeSegment(row, startCol, len, destructible);
      const mirrorStart = GRID_COLS - startCol - len;
      placeSegment(row, mirrorStart, len, destructible);
    };

    if (style === 0) {
      // GIRDER BAY
      const botLen = 4 + Math.floor(Math.random() * 2);
      placeMirrored(10, 1, botLen);
      placeSegment(10, 9, 6);

      const midLen = 5 + Math.floor(Math.random() * 2);
      placeMirrored(7, 3, midLen);
      if (Math.random() < 0.5) placeSegment(7, 10, 4);

      placeSegment(4, 8, 8);
      placeMirrored(4, 1, 3);
    } else if (style === 1) {
      // SCAFFOLD PIT
      placeMirrored(10, 2, 4);
      placeSegment(9, 10, 4);

      placeMirrored(7, 1, 4);
      placeMirrored(6, 6, 4);

      placeSegment(4, 9, 6);
      placeMirrored(3, 2, 3);
    } else if (style === 2) {
      // TWIN TOWERS
      placeSegment(10, 8, 8);
      placeMirrored(9, 1, 4);

      placeMirrored(6, 2, 5);
      placeSegment(7, 10, 4);

      placeMirrored(3, 4, 4);
      if (Math.random() < 0.6) placeSegment(4, 10, 4);
    } else if (style === 3) {
      // SKY CATWALKS
      placeMirrored(10, 3, 5);
      placeMirrored(8, 1, 3);
      placeSegment(8, 9, 6);

      placeMirrored(5, 3, 5);
      placeMirrored(3, 1, 3);
      placeSegment(3, 9, 6);
    } else {
      // CLASSIC STACKS — Faithful 1997 Marshmallow Duel tiered shelves!
      placeMirrored(10, 2, 5);
      placeSegment(10, 10, 4);
      placeMirrored(8, 5, 5);
      placeMirrored(6, 1, 5);
      placeSegment(6, 9, 6);
      placeMirrored(4, 4, 4);
    }

    // Randomize side spawner heights slightly to clear side platforms
    const sideY = [54, 74, 92][Math.floor(Math.random() * 3)];
    this.spawners[1].y = sideY;
    this.spawners[2].y = sideY;

    // Add 1–2 small extra ledges for round-to-round freshness
    const extraCount = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < extraCount; i++) {
      const r = [4, 6, 8, 10][Math.floor(Math.random() * 4)];
      const c = 2 + Math.floor(Math.random() * 8);
      if (!this.tiles[r][c].solid && !this.tiles[r - 1][c].solid) {
        placeMirrored(r, c, 2);
      }
    }

    // Place 3–4 vertical climbing poles (with ball caps) connecting vertical tiers
    const zones = [
      [3, 4, 5, 6],
      [10, 11, 12, 13],
      [17, 18, 19, 20],
    ];
    const chosenCols: number[] = [];
    for (const zone of zones) {
      chosenCols.push(zone[Math.floor(Math.random() * zone.length)]);
    }
    if (Math.random() < 0.5) {
      const bonus = [7, 8, 15, 16][Math.floor(Math.random() * 4)];
      if (!chosenCols.some((c) => Math.abs(c - bonus) <= 2)) {
        chosenCols.push(bonus);
      }
    }

    for (const col of chosenCols) {
      const topRow = 2 + Math.floor(Math.random() * 2);
      const bottomRow = 10 + Math.floor(Math.random() * 2);
      this.poles.push({
        col,
        x: col * TILE_SIZE + TILE_SIZE / 2,
        topY: topRow * TILE_SIZE,
        bottomY: bottomRow * TILE_SIZE + 8,
      });
    }

    this.spawns = [
      this.findSpawnInRange(1, 8),
      this.findSpawnInRange(GRID_COLS - 9, GRID_COLS - 2),
    ];
  }

  private findSpawnInRange(minCol: number, maxCol: number): SpawnPoint {
    const candidates: SpawnPoint[] = [];
    for (let r = 3; r <= 10; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (
          this.tiles[r][c].solid &&
          !this.tiles[r - 1][c].solid &&
          !this.tiles[r - 2][c].solid &&
          (this.isSolid(c - 1, r) || this.isSolid(c + 1, r))
        ) {
          candidates.push({
            x: c * TILE_SIZE + TILE_SIZE / 2,
            y: r * TILE_SIZE,
          });
        }
      }
    }
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
    const col = Math.floor((minCol + maxCol) / 2);
    this.tiles[8][col].solid = true;
    this.tiles[8][col + 1].solid = true;
    return { x: col * TILE_SIZE + TILE_SIZE / 2, y: 8 * TILE_SIZE };
  }
}
