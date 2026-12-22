export type FighterRank =
  | 'Rookie'
  | 'Amature' // Classic 1997 in-game spelling!
  | 'Gladiator'
  | 'Warrior'
  | 'Knight'
  | 'Veteran';

export interface FighterProfile {
  id: string;
  name: string;
  titleName: string; // e.g., "Percival" for The Ultimate Stud callout
  accent: string;
  wins: number;
  losses: number;
  streak: number; // Positive = win streak (W3), Negative = loss streak (L4)
  fids: number; // Falls In The Drink (total times plunged into marshmallow pit)
  roundsWon: number;
  roundsLost: number;
}

const STORAGE_KEY = 'marshmallow_duel_roster_v1';

/**
 * The classic 6-fighter Marshmallow Duel roster, seeded with fresh career
 * stats (or classic homage defaults if you ever want to compare!).
 */
const DEFAULT_ROSTER: FighterProfile[] = [
  {
    id: 'percy',
    name: 'Percy',
    titleName: 'Percival',
    accent: '#ff4d6d',
    wins: 0,
    losses: 0,
    streak: 0,
    fids: 0,
    roundsWon: 0,
    roundsLost: 0,
  },
  {
    id: 'clifford',
    name: 'Clifford',
    titleName: 'Clifford',
    accent: '#38e8ff',
    wins: 0,
    losses: 0,
    streak: 0,
    fids: 0,
    roundsWon: 0,
    roundsLost: 0,
  },
  {
    id: 'howard',
    name: 'Howard',
    titleName: 'Howard',
    accent: '#ffd166',
    wins: 0,
    losses: 0,
    streak: 0,
    fids: 0,
    roundsWon: 0,
    roundsLost: 0,
  },
  {
    id: 'stanley',
    name: 'Stanley',
    titleName: 'Stanley',
    accent: '#a6ff4d',
    wins: 0,
    losses: 0,
    streak: 0,
    fids: 0,
    roundsWon: 0,
    roundsLost: 0,
  },
  {
    id: 'beaufort',
    name: 'Beaufort',
    titleName: 'Beaufort',
    accent: '#c77dff',
    wins: 0,
    losses: 0,
    streak: 0,
    fids: 0,
    roundsWon: 0,
    roundsLost: 0,
  },
  {
    id: 'mowbray',
    name: 'Mowbray',
    titleName: 'Mowbray',
    accent: '#ff9f43',
    wins: 0,
    losses: 0,
    streak: 0,
    fids: 0,
    roundsWon: 0,
    roundsLost: 0,
  },
];

export function computeGapC(f: FighterProfile): number {
  const matches = f.wins + f.losses;
  if (matches === 0 && f.roundsWon === 0 && f.fids === 0) return 0;
  // Global Assessment of Performance Over Career:
  // Rewards series wins, streaks, and round margin while penalizing FIDS (Falls in the Drink)
  const raw =
    f.wins * 4 +
    Math.max(0, f.streak) * 1.5 +
    (f.roundsWon - f.roundsLost) * 0.4 -
    f.losses * 1.5 -
    f.fids * 0.25;
  return Math.max(0, Math.round(raw));
}

export function computeRank(f: FighterProfile): FighterRank {
  if (f.wins >= 15) return 'Veteran';
  if (f.wins >= 9) return 'Knight';
  if (f.wins >= 5) return 'Warrior';
  if (f.wins >= 3) return 'Gladiator';
  if (f.wins >= 1) return 'Amature';
  return 'Rookie';
}

export function formatStreak(streak: number): string {
  if (streak > 0) return `W${streak}`;
  if (streak < 0) return `L${Math.abs(streak)}`;
  return 'W0';
}

export class RosterManager {
  public fighters: FighterProfile[] = [];

  constructor() {
    this.load();
  }

  public load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FighterProfile[];
        if (Array.isArray(parsed) && parsed.length >= 2) {
          this.fighters = parsed;
          return;
        }
      }
    } catch {
      // Fallback to default roster
    }
    this.fighters = DEFAULT_ROSTER.map((f) => ({ ...f }));
  }

  public save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.fighters));
    } catch {
      // Ignore storage quota / private mode issues
    }
  }

  public resetStats(): void {
    this.fighters = DEFAULT_ROSTER.map((f) => ({ ...f }));
    this.save();
  }

  public getById(id: string): FighterProfile {
    return this.fighters.find((f) => f.id === id) ?? this.fighters[0];
  }

  public addFighter(name: string): FighterProfile | null {
    const clean = name.trim().slice(0, 12);
    if (!clean) return null;
    const id = `${clean.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now().toString(36)}`;
    const colors = ['#ff4d6d', '#38e8ff', '#ffd166', '#a6ff4d', '#c77dff', '#ff9f43', '#ff85c0'];
    const profile: FighterProfile = {
      id,
      name: clean,
      titleName: clean,
      accent: colors[this.fighters.length % colors.length],
      wins: 0,
      losses: 0,
      streak: 0,
      fids: 0,
      roundsWon: 0,
      roundsLost: 0,
    };
    this.fighters.push(profile);
    this.save();
    return profile;
  }

  public recordFid(fighterId: string): void {
    const f = this.getById(fighterId);
    f.fids += 1;
    this.save();
  }

  public recordRoundResult(winnerId: string, loserId: string): void {
    const w = this.getById(winnerId);
    const l = this.getById(loserId);
    w.roundsWon += 1;
    l.roundsLost += 1;
    this.save();
  }

  public recordSeriesResult(winnerId: string, loserId: string): void {
    const w = this.getById(winnerId);
    const l = this.getById(loserId);
    w.wins += 1;
    w.streak = w.streak >= 0 ? w.streak + 1 : 1;
    l.losses += 1;
    l.streak = l.streak <= 0 ? l.streak - 1 : -1;
    this.save();
  }

  public getLeaderboard(): FighterProfile[] {
    return [...this.fighters].sort((a, b) => {
      const gapDiff = computeGapC(b) - computeGapC(a);
      if (gapDiff !== 0) return gapDiff;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.fids - b.fids;
    });
  }

  public getUltimateStud(): FighterProfile {
    return this.getLeaderboard()[0];
  }
}
