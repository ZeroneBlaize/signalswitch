import type { LevelDefinition, PlacedPiece } from './types.ts';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const bin = atob(padded + '='.repeat(padLen));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeLevelToParam(level: LevelDefinition): string {
  const payload = {
    t: level.title.slice(0, 40),
    w: level.width,
    h: level.height,
    p: level.par,
    f: level.fixed,
    i: level.inventory,
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeLevelFromParam(param: string): LevelDefinition | null {
  try {
    if (!param || param.length > 4096) return null;
    const raw = JSON.parse(fromBase64Url(param)) as {
      t?: unknown;
      w?: unknown;
      h?: unknown;
      p?: unknown;
      f?: unknown;
      i?: unknown;
    };
    const w = typeof raw.w === 'number' ? raw.w : 0;
    const h = typeof raw.h === 'number' ? raw.h : 0;
    if (w < 4 || w > 12 || h < 4 || h > 12) return null;
    if (!Array.isArray(raw.f) || raw.f.length > 100) return null;
    return {
      id: 'shared-level',
      title: typeof raw.t === 'string' && raw.t.trim() ? raw.t.slice(0, 40) : 'Custom Level',
      subtitle: 'Shared via URL',
      width: w,
      height: h,
      par: typeof raw.p === 'number' && raw.p >= 1 ? raw.p : 3,
      fixed: raw.f as LevelDefinition['fixed'],
      inventory: (raw.i && typeof raw.i === 'object' ? raw.i : { mirror_slash: 4, mirror_backslash: 4 }) as LevelDefinition['inventory'],
    };
  } catch {
    return null;
  }
}

export function buildShareCard(level: LevelDefinition, placed: PlacedPiece[], stars: number): string {
  const starGlyphs = '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
  const usedSet = new Set(placed.map((p) => `${p.x},${p.y}`));
  const fixedMap = new Map(level.fixed.map((f) => [`${f.x},${f.y}`, f.type]));

  // Spoiler-free grid: shows walls, emitters, receivers, and anonymous piece slots (never reveals mirror orientation!)
  const rows: string[] = [];
  for (let y = 0; y < level.height; y += 1) {
    let row = '';
    for (let x = 0; x < level.width; x += 1) {
      const k = `${x},${y}`;
      const ft = fixedMap.get(k);
      if (ft === 'emitter') row += '◈';
      else if (ft === 'receiver') row += '◎';
      else if (ft === 'wall') row += '■';
      else if (ft === 'portal') row += '◌';
      else if (usedSet.has(k)) row += '◇';
      else row += '·';
    }
    rows.push(row);
  }

  return [
    `SignalSwitch ${level.dailyNumber ? `#${level.dailyNumber}` : level.title}`,
    `${placed.length}/${level.par} pieces | ${starGlyphs}`,
    ...rows,
    'https://zeroneblaize.github.io/signalswitch/',
  ].join('\n');
}
