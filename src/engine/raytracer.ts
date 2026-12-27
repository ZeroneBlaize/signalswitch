import {
  BEAM_AMBER,
  BEAM_CYAN,
  BEAM_MAGENTA,
  type BeamSegment,
  type Direction,
  type FixedCell,
  type LevelDefinition,
  type PlacedPiece,
  type ReceiverState,
  type TraceResult,
} from './types.ts';

export const DIR_DELTA: Record<Direction, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

export function reflectSlash(dir: Direction): Direction {
  // Mirror '/'
  switch (dir) {
    case 'E': return 'N';
    case 'N': return 'E';
    case 'W': return 'S';
    case 'S': return 'W';
  }
}

export function reflectBackslash(dir: Direction): Direction {
  // Mirror '\'
  switch (dir) {
    case 'E': return 'S';
    case 'S': return 'E';
    case 'W': return 'N';
    case 'N': return 'W';
  }
}

export function deflectSplitter(dir: Direction): Direction[] {
  // Passes straight through AND deflects 90° clockwise
  const cw: Record<Direction, Direction> = { N: 'E', E: 'S', S: 'W', W: 'N' };
  return [dir, cw[dir]];
}

interface RayState {
  x: number;
  y: number;
  dir: Direction;
  color: number;
}

export function traceBeams(level: LevelDefinition, placed: PlacedPiece[]): TraceResult {
  const fixedMap = new Map<string, FixedCell>();
  const portalMap = new Map<string, FixedCell[]>();
  const receivers: FixedCell[] = [];
  const emitters: FixedCell[] = [];

  for (const cell of level.fixed) {
    fixedMap.set(`${cell.x},${cell.y}`, cell);
    if (cell.type === 'emitter') emitters.push(cell);
    if (cell.type === 'receiver') receivers.push(cell);
    if (cell.type === 'portal' && cell.portalId) {
      const list = portalMap.get(cell.portalId) ?? [];
      list.push(cell);
      portalMap.set(cell.portalId, list);
    }
  }

  const pieceMap = new Map<string, PlacedPiece>();
  for (const p of placed) pieceMap.set(`${p.x},${p.y}`, p);

  const receivedByKey = new Map<string, number>();
  const visited = new Set<string>();
  const segments: BeamSegment[] = [];
  const queue: RayState[] = [];

  for (const em of emitters) {
    if (!em.dir) continue;
    const color = (em.color ?? BEAM_CYAN) & 7;
    if (color === 0) continue;
    queue.push({ x: em.x, y: em.y, dir: em.dir, color });
  }

  const MAX_STEPS = 800;
  let steps = 0;

  while (queue.length > 0 && steps < MAX_STEPS) {
    steps += 1;
    const ray = queue.shift()!;
    const stateKey = `${ray.x},${ray.y},${ray.dir},${ray.color}`;
    if (visited.has(stateKey)) continue;
    visited.add(stateKey);

    const { dx, dy } = DIR_DELTA[ray.dir];
    const nx = ray.x + dx;
    const ny = ray.y + dy;

    if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) {
      segments.push({ x1: ray.x, y1: ray.y, x2: ray.x + dx * 0.5, y2: ray.y + dy * 0.5, color: ray.color, dir: ray.dir });
      continue;
    }

    segments.push({ x1: ray.x, y1: ray.y, x2: nx, y2: ny, color: ray.color, dir: ray.dir });

    const fixed = fixedMap.get(`${nx},${ny}`);
    if (fixed) {
      if (fixed.type === 'wall' || fixed.type === 'emitter') {
        continue;
      }
      if (fixed.type === 'receiver') {
        const key = `${nx},${ny}`;
        receivedByKey.set(key, (receivedByKey.get(key) ?? 0) | ray.color);
        continue;
      }
      if (fixed.type === 'portal' && fixed.portalId) {
        const peers = portalMap.get(fixed.portalId) ?? [];
        const exit = peers.find((p) => p.x !== nx || p.y !== ny);
        if (exit) {
          queue.push({ x: exit.x, y: exit.y, dir: ray.dir, color: ray.color });
        }
        continue;
      }
    }

    const piece = pieceMap.get(`${nx},${ny}`);
    if (!piece) {
      queue.push({ x: nx, y: ny, dir: ray.dir, color: ray.color });
      continue;
    }

    if (piece.type === 'mirror_slash') {
      queue.push({ x: nx, y: ny, dir: reflectSlash(ray.dir), color: ray.color });
    } else if (piece.type === 'mirror_backslash') {
      queue.push({ x: nx, y: ny, dir: reflectBackslash(ray.dir), color: ray.color });
    } else if (piece.type === 'splitter') {
      for (const nextDir of deflectSplitter(ray.dir)) {
        queue.push({ x: nx, y: ny, dir: nextDir, color: ray.color });
      }
    } else if (piece.type === 'filter_amber') {
      queue.push({ x: nx, y: ny, dir: ray.dir, color: BEAM_AMBER });
    } else if (piece.type === 'filter_cyan') {
      queue.push({ x: nx, y: ny, dir: ray.dir, color: BEAM_CYAN });
    } else if (piece.type === 'filter_magenta') {
      queue.push({ x: nx, y: ny, dir: ray.dir, color: BEAM_MAGENTA });
    }
  }

  // Merge coincident segment colors visually when two beams overlap on the same cell edge
  const receiverStates: ReceiverState[] = receivers.map((r) => {
    const targetColor = (r.color ?? BEAM_CYAN) & 7;
    const receivedColor = (receivedByKey.get(`${r.x},${r.y}`) ?? 0) & 7;
    return {
      x: r.x,
      y: r.y,
      targetColor,
      receivedColor,
      powered: receivedColor === targetColor,
    };
  });

  const allPowered = receiverStates.length > 0 && receiverStates.every((r) => r.powered);
  const piecesUsed = placed.length;
  let stars: 0 | 1 | 2 | 3 = 0;
  if (allPowered) {
    if (piecesUsed <= level.par) stars = 3;
    else if (piecesUsed <= level.par + 1) stars = 2;
    else stars = 1;
  }

  return {
    segments,
    receiverStates,
    allPowered,
    piecesUsed,
    stars,
  };
}
