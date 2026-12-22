import type { PickupKind } from './types';

type Palette = Record<string, string>;

function bakeSprite(rows: string[], palette: Palette): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    const line = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = line[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

export interface FighterSpriteSet {
  idle: HTMLCanvasElement;
  run1: HTMLCanvasElement;
  run2: HTMLCanvasElement;
  jump: HTMLCanvasElement;
  duck: HTMLCanvasElement;
  climb1: HTMLCanvasElement;
  climb2: HTMLCanvasElement;
  daze: HTMLCanvasElement;
  victory1: HTMLCanvasElement;
  victory2: HTMLCanvasElement;
}

const FIGHTER_IDLE = [
  '....oooo....',
  '...oMMMMo...',
  '..oMHHHHMo..',
  '..oMeeeeMo..',
  '..oMeWWeMo..',
  '..oMMMMMMo..',
  '...oBBBBoo..',
  '..oBAAAABo..',
  '..oBAbbABo..',
  '..oBAAAABo..',
  '..oBAAAAbo..',
  '...oBBBBoo..',
  '...oD..Do...',
  '...oD..Do...',
  '..ooD..Doo..',
  '............',
];

const FIGHTER_RUN1 = [
  '....oooo....',
  '...oMMMMo...',
  '..oMHHHHMo..',
  '..oMeeeeMo..',
  '..oMeWWeMo..',
  '..oMMMMMMo..',
  '...oBBBBoo..',
  '.ooBAAAABo..',
  '.oBBAbbABoo.',
  '..oBAAAABo..',
  '...oBBBBoo..',
  '..oD....Do..',
  '.oD......Do.',
  '.oo......oo.',
  '............',
  '............',
];

const FIGHTER_RUN2 = [
  '....oooo....',
  '...oMMMMo...',
  '..oMHHHHMo..',
  '..oMeeeeMo..',
  '..oMeWWeMo..',
  '..oMMMMMMo..',
  '...oBBBBoo..',
  '..oBAAAABo..',
  '..oBAbbABo..',
  '...oBBBBoo..',
  '...oD..Do...',
  '....oDDoo...',
  '...oD..Do...',
  '...oo..oo...',
  '............',
  '............',
];

const FIGHTER_JUMP = [
  '....oooo....',
  '...oMMMMo...',
  '..oMHHHHMo..',
  '..oMeeeeMo..',
  '..oMeWWeMo..',
  '.ooMMMMMMoo.',
  '.oBBAAAABBo.',
  '..oBAbbABo..',
  '..oBAAAABo..',
  '...oBBBBoo..',
  '..oD....Do..',
  '..oo....oo..',
  '............',
  '............',
  '............',
  '............',
];

const FIGHTER_DUCK = [
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  '...oooooo...',
  '..oMMMMMMo..',
  '.oMHHeeHHMo.',
  '.oMeWWeWWeo.',
  '.oBAAAAAABo.',
  '.oBAbbbbABo.',
  '..oDBBBBDoo.',
  '..oo....oo..',
  '............',
  '............',
];

const FIGHTER_CLIMB1 = [
  '....oooo....',
  '...oMMMMo...',
  '..oMHHHHMo..',
  '..oMMMMMMo..',
  '.ooBAAAABo..',
  '.oBAAAAAAoo.',
  '..oBAbbABo..',
  '..oBAAAABo..',
  '...oBBBBoo..',
  '..oD....Do..',
  '..oo...oDo..',
  '.......oo...',
  '............',
  '............',
  '............',
  '............',
];

const FIGHTER_CLIMB2 = [
  '....oooo....',
  '...oMMMMo...',
  '..oMHHHHMo..',
  '..oMMMMMMo..',
  '..oBAAAABoo.',
  '.ooAAAAAABo.',
  '..oBAbbABo..',
  '..oBAAAABo..',
  '...oBBBBoo..',
  '..oD....Do..',
  '..oDo...oo..',
  '...oo.......',
  '............',
  '............',
  '............',
  '............',
];

// Comical tumble/flail when bumped or blasted!
const FIGHTER_DAZE = [
  '.y..oooo..y.',
  'oo.oMMMMo.oo',
  'oAoMHHHHMoAo',
  '.ooMxxxxMoo.',
  '...oMMMMo...',
  '..oBAAAABo..',
  '..oBAbbABo..',
  '...oBBBBoo..',
  '..oD....Do..',
  '.oD......Do.',
  '.oo......oo.',
  '............',
  '............',
  '............',
  '............',
  '............',
];

// Classic Marshmallow Duel Victory Pose: flexing both arms overhead!
const FIGHTER_VICTORY1 = [
  '.oo.oooo.oo.',
  'oAAoMMMMoAAo',
  'oAAoMHHMoAAo',
  '.oBoMeeMoBo.',
  '..oBMMMMBo..',
  '...oAAAABo..',
  '...oAbbABo..',
  '...oAAAABo..',
  '...oBBBBoo..',
  '...oD..Do...',
  '...oD..Do...',
  '..ooD..Doo..',
  '............',
  '............',
  '............',
  '............',
];

const FIGHTER_VICTORY2 = [
  'oo..oooo..oo',
  'oAo.oMMo.oAo',
  'oAAoMHHMoAAo',
  '.oBoMeWeMoB.',
  '..oBMMMMBo..',
  '...oAAAABo..',
  '...oAbbABo..',
  '...oAAAABo..',
  '...oBBBBoo..',
  '..oD....Do..',
  '..oD....Do..',
  '.ooD....Doo.',
  '............',
  '............',
  '............',
  '............',
];

// All 12 Authentic Marshmallow Duel Weapon/Gadget Icons (10x10 inside translucent pink pods)
const PICKUP_ART: Record<PickupKind, { rows: string[]; palette: Palette }> = {
  gun: {
    rows: [
      '..........',
      '..........',
      '.oooooooo.',
      '.oGGGGGGoo',
      '.oGggggGG.',
      '.ooGoooooo',
      '..oGGo....',
      '..oGo.....',
      '..oo......',
      '..........',
    ],
    palette: { o: '#121526', G: '#ffd166', g: '#fff3b0' },
  },
  volts: {
    rows: [
      '.....oo...',
      '....oCCo..',
      '...oCWCo..',
      '..oCCWCo..',
      '.oCCCCWCo.',
      '..oooCCo..',
      '....oCCo..',
      '...oCWo...',
      '..oCCo....',
      '..ooo.....',
    ],
    palette: { o: '#081b29', C: '#38e8ff', W: '#ffffff' },
  },
  invis: {
    rows: [
      '..oooooo..',
      '.o.C..C.o.',
      'o.C....C.o',
      'o..W..W..o',
      'o........o',
      'o.C....C.o',
      'o..C..C..o',
      'o.o.oo.o.o',
      '.o..oo..o.',
      '..........',
    ],
    palette: { o: '#263859', C: '#80ffdb', W: '#ffffff' },
  },
  mine: {
    rows: [
      '....oo....',
      '...oRRo...',
      '....oo....',
      '..oooooo..',
      '.oGGGGGGoo',
      'oGGggggGGo',
      'oGGRRRRGG.',
      'oGGGGGGGG.',
      '.oooooooo.',
      '..........',
    ],
    palette: { o: '#141726', G: '#8c99b8', g: '#c5d1eb', R: '#ff4d6d' },
  },
  tnt: {
    rows: [
      '.....oYo..',
      '....oYoo..',
      '..oooooo..',
      '.oRRRRRRo.',
      '.oRWWWRRo.',
      '.oRRRRRRo.',
      '.oRBBBBoo.',
      '.oRRRRRRo.',
      '..oooooo..',
      '..........',
    ],
    palette: { o: '#1a0a10', R: '#ff3b5c', W: '#ffffff', B: '#2a3352', Y: '#ffd166' },
  },
  death: {
    rows: [
      '..oooooo..',
      '.oWWWWWWo.',
      'oWWWWWWWWo',
      'oWWRWWWRWo',
      'oWWRWWWRWo',
      'oWWWWWWWWo',
      '.oWWooWWo.',
      '..oWoWo...',
      '..ooooo...',
      '..........',
    ],
    palette: { o: '#160912', W: '#ffffff', R: '#ff2e55' },
  },
  boots: {
    rows: [
      '..ooo.....',
      '.oBBBo....',
      '.oBbbBo...',
      '.oBBBo....',
      '.oBBBBoo..',
      '.oBbbbbBo.',
      '.oYYYYYYo.',
      '..oYoYo...',
      '.oYYYYYYo.',
      '..oooooo..',
    ],
    palette: { o: '#181425', B: '#ff8c42', b: '#ffd166', Y: '#ffffff' },
  },
  grenade: {
    rows: [
      '....ooo...',
      '...oYYo...',
      '...oGGo...',
      '..oGGGGo..',
      '.oGGggGGo.',
      '.oGGGGGGoo',
      '.oGGggGGo.',
      '..oGGGGo..',
      '...oooo...',
      '..........',
    ],
    palette: { o: '#101d12', G: '#4ade80', g: '#bbf7d0', Y: '#ffd166' },
  },
  puck: {
    rows: [
      '..........',
      '..oooooo..',
      '.oPPPPPPo.',
      'oPPYYYYPPo',
      'oPYYooYYPo',
      'oPPYYYYPPo',
      '.oPPPPPPo.',
      '..oooooo..',
      '..........',
      '..........',
    ],
    palette: { o: '#1a0c24', P: '#b55cff', Y: '#a6ff4d' },
  },
  warp: {
    rows: [
      '..oooooo..',
      '.oPPCCPPo.',
      'oPCWWWWCPo',
      'oCWPPPPWCo',
      'oCWPWWPWCo',
      'oCWPPPPWCo',
      'oPCWWWWCPo',
      '.oPPCCPPo.',
      '..oooooo..',
      '..........',
    ],
    palette: { o: '#140f2b', P: '#c77dff', C: '#48bfe3', W: '#ffffff' },
  },
  chute: {
    rows: [
      '..oooooo..',
      '.oPWWPWWo.',
      'oPPWWPPWWo',
      'oPPPPPPPPo',
      '.o.o..o.o.',
      '..o.oo.o..',
      '...o..o...',
      '...oooo...',
      '....oo....',
      '..........',
    ],
    palette: { o: '#15192b', P: '#ff66b3', W: '#fff4fa' },
  },
  hook: {
    rows: [
      '......oo..',
      '....ooCCo.',
      '...oCCCWo.',
      '...oCooCo.',
      '....oCCo..',
      '....oCo...',
      '...oCo....',
      '..oCo.....',
      '.oYYo.....',
      '..oo......',
    ],
    palette: { o: '#141828', C: '#cbd5e1', W: '#ffffff', Y: '#ffd166' },
  },
};

export interface SpriteBank {
  p1: FighterSpriteSet;
  p2: FighterSpriteSet;
  pickups: Record<PickupKind, HTMLCanvasElement>;
}

function buildFighterSet(suitMain: string, suitDark: string, visor: string): FighterSpriteSet {
  const palette: Palette = {
    o: '#121524',
    M: '#fff4f8',
    H: '#ffd9ea',
    e: '#19223c',
    W: visor,
    B: suitDark,
    A: suitMain,
    b: '#ffffff',
    D: '#2a3352',
    y: '#ffd166',
    x: '#ff4d6d',
  };

  return {
    idle: bakeSprite(FIGHTER_IDLE, palette),
    run1: bakeSprite(FIGHTER_RUN1, palette),
    run2: bakeSprite(FIGHTER_RUN2, palette),
    jump: bakeSprite(FIGHTER_JUMP, palette),
    duck: bakeSprite(FIGHTER_DUCK, palette),
    climb1: bakeSprite(FIGHTER_CLIMB1, palette),
    climb2: bakeSprite(FIGHTER_CLIMB2, palette),
    daze: bakeSprite(FIGHTER_DAZE, palette),
    victory1: bakeSprite(FIGHTER_VICTORY1, palette),
    victory2: bakeSprite(FIGHTER_VICTORY2, palette),
  };
}

export function createSpriteBank(): SpriteBank {
  const pickups = {} as Record<PickupKind, HTMLCanvasElement>;
  (Object.keys(PICKUP_ART) as PickupKind[]).forEach((kind) => {
    const def = PICKUP_ART[kind];
    pickups[kind] = bakeSprite(def.rows, def.palette);
  });

  return {
    p1: buildFighterSet('#ff4d6d', '#a61c3c', '#ffe3ec'),
    p2: buildFighterSet('#38e8ff', '#107896', '#e0fbff'),
    pickups,
  };
}
