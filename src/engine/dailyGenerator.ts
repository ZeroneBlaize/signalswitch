import {
  BEAM_AMBER,
  BEAM_CYAN,
  BEAM_MAGENTA,
  type Direction,
  type FixedCell,
  type LevelDefinition,
  type PlacedPiece,
} from './types.ts';
import { traceBeams } from './raytracer.ts';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dateToSeed(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i += 1) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function todayDateString(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dayNumberFromDate(dateStr: string): number {
  const epoch = Date.UTC(2026, 0, 1);
  const [y, m, d] = dateStr.split('-').map(Number);
  const cur = Date.UTC(y, (m || 1) - 1, d || 1);
  return Math.max(1, Math.floor((cur - epoch) / 86400000) + 1);
}

/**
 * Constructive solvable-by-design generator:
 * Builds a guaranteed valid optical path from an emitter through 2–3 mirrors to a receiver,
 * places decoy walls away from the beam, verifies empty board != solved and solution == solved.
 */
export function generateDailyLevel(dateStr: string): LevelDefinition {
  const width = 7;
  const height = 7;
  const rng = mulberry32(dateToSeed(dateStr));
  const colors = [BEAM_CYAN, BEAM_AMBER, BEAM_MAGENTA];
  const color = colors[Math.floor(rng() * colors.length)];

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const startY = 1 + Math.floor(rng() * 5); // 1..5
    const x1 = 2 + Math.floor(rng() * 2); // 2 or 3
    const goDown = startY <= 3;
    const y2 = goDown
      ? Math.min(5, startY + 2 + Math.floor(rng() * 2))
      : Math.max(1, startY - 2 - Math.floor(rng() * 2));
    const rx = width - 1;

    const solution: PlacedPiece[] = goDown
      ? [
          { x: x1, y: startY, type: 'mirror_backslash' },
          { x: x1, y: y2, type: 'mirror_backslash' },
        ]
      : [
          { x: x1, y: startY, type: 'mirror_slash' },
          { x: x1, y: y2, type: 'mirror_slash' },
        ];

    // Add optional third bend for variety on half the days
    let receiverX = rx;
    let receiverY = y2;
    let dirFinal: Direction = 'E';
    if (rng() > 0.45 && x1 + 2 <= 5) {
      const x2 = x1 + 2;
      const turnDown = y2 <= 3;
      if (turnDown) {
        solution.push({ x: x2, y: y2, type: 'mirror_backslash' });
        receiverX = x2;
        receiverY = height - 1;
        dirFinal = 'S';
      } else {
        solution.push({ x: x2, y: y2, type: 'mirror_slash' });
        receiverX = x2;
        receiverY = 0;
        dirFinal = 'N';
      }
    }

    const fixed: FixedCell[] = [
      { x: 0, y: startY, type: 'emitter', dir: 'E', color },
      { x: receiverX, y: receiverY, type: 'receiver', color },
    ];

    const blocked = new Set<string>([
      `0,${startY}`,
      `${receiverX},${receiverY}`,
      ...solution.map((s) => `${s.x},${s.y}`),
    ]);
    // Keep straight corridor cells open
    for (let x = 0; x <= x1; x += 1) blocked.add(`${x},${startY}`);
    const minY = Math.min(startY, y2);
    const maxY = Math.max(startY, y2);
    for (let y = minY; y <= maxY; y += 1) blocked.add(`${x1},${y}`);
    if (dirFinal === 'E') {
      for (let x = x1; x <= receiverX; x += 1) blocked.add(`${x},${y2}`);
    }

    // Add 3 decorative obstacle walls away from the solution path
    let wallsPlaced = 0;
    for (let w = 0; w < 20 && wallsPlaced < 3; w += 1) {
      const wx = 1 + Math.floor(rng() * (width - 2));
      const wy = 1 + Math.floor(rng() * (height - 2));
      const key = `${wx},${wy}`;
      if (blocked.has(key)) continue;
      blocked.add(key);
      fixed.push({ x: wx, y: wy, type: 'wall' });
      wallsPlaced += 1;
    }

    const inv: LevelDefinition['inventory'] = {};
    for (const s of solution) {
      inv[s.type] = (inv[s.type] ?? 0) + 1;
    }
    // Give 1 spare alternate mirror so players can experiment
    if (inv.mirror_slash && !inv.mirror_backslash) inv.mirror_backslash = 1;
    else if (inv.mirror_backslash && !inv.mirror_slash) inv.mirror_slash = 1;

    const level: LevelDefinition = {
      id: `daily-${dateStr}`,
      title: `Daily #${dayNumberFromDate(dateStr)}`,
      subtitle: dateStr,
      width,
      height,
      par: solution.length,
      fixed,
      inventory: inv,
      solution,
      dailyNumber: dayNumberFromDate(dateStr),
      dailyDate: dateStr,
    };

    const emptyRes = traceBeams(level, []);
    const solvedRes = traceBeams(level, solution);
    if (!emptyRes.allPowered && solvedRes.allPowered) {
      return level;
    }
  }

  // Fallback guaranteed solvable layout
  return {
    id: `daily-${dateStr}`,
    title: `Daily #${dayNumberFromDate(dateStr)}`,
    subtitle: dateStr,
    width: 7,
    height: 7,
    par: 2,
    fixed: [
      { x: 0, y: 2, type: 'emitter', dir: 'E', color: BEAM_CYAN },
      { x: 6, y: 5, type: 'receiver', color: BEAM_CYAN },
      { x: 4, y: 2, type: 'wall' },
    ],
    inventory: { mirror_backslash: 2, mirror_slash: 1 },
    solution: [
      { x: 2, y: 2, type: 'mirror_backslash' },
      { x: 2, y: 5, type: 'mirror_backslash' },
    ],
    dailyNumber: dayNumberFromDate(dateStr),
    dailyDate: dateStr,
  };
}
