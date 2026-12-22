import './style.css';
import { GameEngine } from './game/engine';
import { InputManager } from './game/input';
import { GameRenderer } from './game/renderer';
import { computeGapC, computeRank, formatStreak } from './game/roster';
import { FIXED_DT } from './game/tuning';
import type { BotDifficulty, GameMode, WeaponPack } from './game/types';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLDivElement;
const crtFrame = document.querySelector('.crt-frame') as HTMLDivElement;

const screenMain = document.getElementById('screen-main') as HTMLDivElement;
const screenFighters = document.getElementById('screen-fighters') as HTMLDivElement;
const screenInstructions = document.getElementById('screen-instructions') as HTMLDivElement;

const p1NameEl = document.getElementById('p1-name') as HTMLSpanElement;
const p2NameEl = document.getElementById('p2-name') as HTMLSpanElement;
const p1ScoreEl = document.getElementById('p1-score') as HTMLSpanElement;
const p2ScoreEl = document.getElementById('p2-score') as HTMLSpanElement;
const p1ItemEl = document.getElementById('p1-item') as HTMLSpanElement;
const p2ItemEl = document.getElementById('p2-item') as HTMLSpanElement;
const roundInfoEl = document.getElementById('round-info') as HTMLDivElement;

const selectP1 = document.getElementById('select-p1') as HTMLSelectElement;
const selectP2 = document.getElementById('select-p2') as HTMLSelectElement;

const btnBeginBot = document.getElementById('btn-begin-bot') as HTMLButtonElement;
const btnBeginLocal = document.getElementById('btn-begin-local') as HTMLButtonElement;
const btnViewFighters = document.getElementById('btn-view-fighters') as HTMLButtonElement;
const btnInstructions = document.getElementById('btn-instructions') as HTMLButtonElement;
const btnMenuSound = document.getElementById('btn-menu-sound') as HTMLButtonElement;
const menuSoundLabel = document.getElementById('menu-sound-label') as HTMLSpanElement;

const btnBackFighters = document.getElementById('btn-back-fighters') as HTMLButtonElement;
const btnBackInstructions = document.getElementById('btn-back-instructions') as HTMLButtonElement;
const studNameEl = document.getElementById('stud-name') as HTMLDivElement;
const studGapEl = document.getElementById('stud-gap') as HTMLDivElement;
const rosterTbody = document.getElementById('roster-tbody') as HTMLTableSectionElement;
const newFighterInput = document.getElementById('new-fighter-input') as HTMLInputElement;
const btnAddFighter = document.getElementById('btn-add-fighter') as HTMLButtonElement;
const btnResetStats = document.getElementById('btn-reset-stats') as HTMLButtonElement;

const btnMenu = document.getElementById('btn-menu') as HTMLButtonElement;
const btnNextArena = document.getElementById('btn-next-arena') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnCrt = document.getElementById('btn-crt') as HTMLButtonElement;

const engine = new GameEngine();
const input = new InputManager();
const renderer = new GameRenderer(canvas);

let selectedDiff: BotDifficulty = 'chill';
let selectedPack: WeaponPack = 'full12';
let selectedWin = 5;
let lastMode: GameMode = 'bot';
let crtEnabled = true;

function populateFighterSelectors(): void {
  const prev1 = selectP1.value || 'percy';
  const prev2 = selectP2.value || 'clifford';
  selectP1.innerHTML = '';
  selectP2.innerHTML = '';

  for (const f of engine.roster.fighters) {
    const label = `${f.name} (${computeRank(f)})`;
    const opt1 = document.createElement('option');
    opt1.value = f.id;
    opt1.textContent = label;
    selectP1.appendChild(opt1);

    const opt2 = document.createElement('option');
    opt2.value = f.id;
    opt2.textContent = label;
    selectP2.appendChild(opt2);
  }

  selectP1.value = engine.roster.fighters.some((f) => f.id === prev1) ? prev1 : engine.roster.fighters[0].id;
  selectP2.value = engine.roster.fighters.some((f) => f.id === prev2)
    ? prev2
    : engine.roster.fighters[1]?.id ?? engine.roster.fighters[0].id;
}

function renderRosterLeaderboard(): void {
  const sorted = engine.roster.getLeaderboard();
  const stud = sorted[0];
  studNameEl.textContent = `* ${stud.titleName} *`;
  studGapEl.textContent = `(GAP/C of ${computeGapC(stud)})  •  Rank: ${computeRank(stud)}`;

  rosterTbody.innerHTML = '';
  for (const f of sorted) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="color:${f.accent};font-weight:800">${f.name}</td>
      <td>${computeRank(f)}</td>
      <td>${f.wins}</td>
      <td>${f.losses}</td>
      <td>${formatStreak(f.streak)}</td>
      <td>${f.fids}</td>
      <td style="color:#ffd166;font-weight:800">${computeGapC(f)}</td>
    `;
    rosterTbody.appendChild(tr);
  }
}

function showOverlayScreen(which: 'main' | 'fighters' | 'instructions'): void {
  screenMain.classList.toggle('hidden', which !== 'main');
  screenFighters.classList.toggle('hidden', which !== 'fighters');
  screenInstructions.classList.toggle('hidden', which !== 'instructions');
  if (which === 'fighters') renderRosterLeaderboard();
  if (which === 'main') populateFighterSelectors();
}

function updateSoundLabels(): void {
  const on = !engine.audio.muted;
  menuSoundLabel.textContent = `Sound: ${on ? 'On' : 'Off'}`;
  btnMute.textContent = `Sound: ${on ? 'ON' : 'OFF'} (M)`;
}

function toggleSound(): void {
  engine.audio.toggleMute();
  updateSoundLabels();
}

// Chip selectors
document.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedDiff = (chip.dataset.diff as BotDifficulty) || 'chill';
    document.querySelectorAll('[data-diff]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-pack]').forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedPack = (chip.dataset.pack as WeaponPack) || 'full12';
    document.querySelectorAll('[data-pack]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-win]').forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedWin = Number(chip.dataset.win) || 5;
    document.querySelectorAll('[data-win]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
  });
});

function launchMatch(mode: GameMode): void {
  lastMode = mode;
  let p1Id = selectP1.value || 'percy';
  let p2Id = selectP2.value || 'clifford';
  if (p1Id === p2Id && engine.roster.fighters.length > 1) {
    const other = engine.roster.fighters.find((f) => f.id !== p1Id);
    if (other) {
      p2Id = other.id;
      selectP2.value = p2Id;
    }
  }
  overlay.classList.add('hidden');
  engine.startMatch({
    mode,
    difficulty: selectedDiff,
    winTarget: selectedWin,
    weaponPack: selectedPack,
    p1FighterId: p1Id,
    p2FighterId: p2Id,
  });
  syncHud();
}

function showMenu(): void {
  engine.phase = 'menu';
  overlay.classList.remove('hidden');
  showOverlayScreen('main');
}

btnBeginBot.addEventListener('click', () => launchMatch('bot'));
btnBeginLocal.addEventListener('click', () => launchMatch('local'));
btnViewFighters.addEventListener('click', () => showOverlayScreen('fighters'));
btnInstructions.addEventListener('click', () => showOverlayScreen('instructions'));
btnMenuSound.addEventListener('click', toggleSound);

btnBackFighters.addEventListener('click', () => showOverlayScreen('main'));
btnBackInstructions.addEventListener('click', () => showOverlayScreen('main'));

btnAddFighter.addEventListener('click', () => {
  const added = engine.roster.addFighter(newFighterInput.value);
  if (added) {
    newFighterInput.value = '';
    renderRosterLeaderboard();
    populateFighterSelectors();
  }
});

newFighterInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') btnAddFighter.click();
});

btnResetStats.addEventListener('click', () => {
  engine.roster.resetStats();
  renderRosterLeaderboard();
  populateFighterSelectors();
});

btnMenu.addEventListener('click', showMenu);

btnNextArena.addEventListener('click', () => {
  if (engine.phase === 'menu') {
    engine.arena.generate();
  } else {
    engine.startNewRound(true);
  }
});

btnMute.addEventListener('click', toggleSound);

btnCrt.addEventListener('click', () => {
  crtEnabled = !crtEnabled;
  crtFrame.classList.toggle('no-crt', !crtEnabled);
  btnCrt.textContent = `CRT Glow: ${crtEnabled ? 'ON' : 'OFF'}`;
});

canvas.addEventListener('click', () => {
  if (engine.phase === 'match_over') {
    launchMatch(lastMode);
  }
});

window.addEventListener('keydown', (e) => {
  // Don't hijack typing inside the recruit-fighter input box!
  if (document.activeElement === newFighterInput) return;

  if (e.code === 'Escape') {
    if (engine.phase === 'menu') {
      if (!screenMain.classList.contains('hidden')) {
        launchMatch(lastMode);
      } else {
        showOverlayScreen('main');
      }
    } else {
      showMenu();
    }
  } else if (e.code === 'KeyM') {
    toggleSound();
  } else if (e.code === 'KeyR' && engine.phase !== 'menu') {
    engine.startNewRound(true);
  } else if ((e.code === 'Enter' || e.code === 'Space') && engine.phase === 'match_over') {
    launchMatch(lastMode);
  }
});

function syncHud(): void {
  const hud = engine.getHudSnapshot();
  p1NameEl.textContent = hud.p1Name;
  p2NameEl.textContent = hud.p2Name;
  p1ScoreEl.textContent = String(hud.p1Score);
  p2ScoreEl.textContent = String(hud.p2Score);
  p1ItemEl.textContent = hud.p1Item;
  p2ItemEl.textContent = hud.p2Item;
  roundInfoEl.textContent = `FIRST TO ${hud.winTarget} • ROUND ${hud.roundNumber}`;
}

populateFighterSelectors();
updateSoundLabels();

let lastTime = performance.now();
let accumulator = 0;
let hudTick = 0;

function frame(now: number): void {
  const delta = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += delta;

  while (accumulator >= FIXED_DT) {
    const p1In = input.readPlayerInput(0, engine.mode === 'bot');
    const p2In = input.readPlayerInput(1, false);
    engine.step(FIXED_DT, p1In, p2In);
    input.consumeJustPressed();
    accumulator -= FIXED_DT;
  }

  renderer.render(engine);

  hudTick += delta;
  if (hudTick >= 0.08) {
    hudTick = 0;
    syncHud();
  }

  requestAnimationFrame(frame);
}

syncHud();
requestAnimationFrame(frame);
