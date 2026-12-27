import { describe, expect, it } from 'vitest';
import { CAMPAIGN_LEVELS } from '../campaign.ts';
import { dayNumberFromDate, generateDailyLevel } from '../dailyGenerator.ts';
import { reflectBackslash, reflectSlash, traceBeams } from '../raytracer.ts';
import { buildShareCard, decodeLevelFromParam, encodeLevelToParam } from '../shareCodec.ts';
import { BEAM_AMBER, BEAM_CYAN, BEAM_EMERALD, BEAM_MAGENTA } from '../types.ts';

describe('signalswitch optical physics', () => {
  it('reflects directions accurately across / and \\ mirrors', () => {
    expect(reflectSlash('E')).toBe('N');
    expect(reflectSlash('N')).toBe('E');
    expect(reflectSlash('W')).toBe('S');
    expect(reflectSlash('S')).toBe('W');
    expect(reflectBackslash('E')).toBe('S');
    expect(reflectBackslash('S')).toBe('E');
    expect(reflectBackslash('W')).toBe('N');
    expect(reflectBackslash('N')).toBe('W');
  });

  it('terminates mirror loops safely without hanging', () => {
    const loopLevel = {
      id: 'loop',
      title: 'Loop',
      subtitle: '',
      width: 5,
      height: 5,
      par: 4,
      fixed: [
        { x: 0, y: 1, type: 'emitter' as const, dir: 'E' as const, color: BEAM_CYAN },
        { x: 4, y: 4, type: 'receiver' as const, color: BEAM_CYAN },
      ],
      inventory: {},
    };
    const res = traceBeams(loopLevel, [
      { x: 3, y: 1, type: 'mirror_backslash' },
      { x: 3, y: 3, type: 'mirror_slash' },
      { x: 1, y: 3, type: 'mirror_backslash' },
      { x: 1, y: 1, type: 'mirror_slash' },
    ]);
    expect(res.allPowered).toBe(false);
    expect(res.segments.length).toBeGreaterThan(0);
    expect(res.segments.length).toBeLessThan(800);
  });

  it('mixes Cyan + Amber into Emerald via bitmask superposition', () => {
    const level = {
      id: 'mix',
      title: 'Mix',
      subtitle: '',
      width: 5,
      height: 5,
      par: 0,
      fixed: [
        { x: 0, y: 2, type: 'emitter' as const, dir: 'E' as const, color: BEAM_CYAN },
        { x: 2, y: 0, type: 'emitter' as const, dir: 'S' as const, color: BEAM_AMBER },
        { x: 2, y: 2, type: 'receiver' as const, color: BEAM_EMERALD },
      ],
      inventory: {},
    };
    const res = traceBeams(level, []);
    expect(res.allPowered).toBe(true);
    expect(res.receiverStates[0].receivedColor).toBe(BEAM_EMERALD);
  });

  it('verifies every campaign level is NOT trivially pre-solved and IS solved by its solution', () => {
    for (const lvl of CAMPAIGN_LEVELS) {
      const empty = traceBeams(lvl, []);
      expect(empty.allPowered, `${lvl.id} should not be pre-solved`).toBe(false);
      expect(lvl.solution, `${lvl.id} missing solution`).toBeDefined();
      const solved = traceBeams(lvl, lvl.solution!);
      expect(solved.allPowered, `${lvl.id} solution failed`).toBe(true);
    }
  });

  it('generates 30 consecutive daily seeds that are 100% solvable and deterministic', () => {
    for (let day = 1; day <= 30; day += 1) {
      const dateStr = `2026-12-${String(day).padStart(2, '0')}`;
      const lvlA = generateDailyLevel(dateStr);
      const lvlB = generateDailyLevel(dateStr);
      expect(lvlA).toEqual(lvlB);
      expect(traceBeams(lvlA, []).allPowered).toBe(false);
      expect(traceBeams(lvlA, lvlA.solution!).allPowered).toBe(true);
    }
    expect(dayNumberFromDate('2026-01-01')).toBe(1);
  });

  it('round-trips URL-encoded custom levels and rejects malformed input', () => {
    const sample = CAMPAIGN_LEVELS[0];
    const encoded = encodeLevelToParam(sample);
    const decoded = decodeLevelFromParam(encoded);
    expect(decoded?.width).toBe(sample.width);
    expect(decoded?.fixed).toHaveLength(sample.fixed.length);
    expect(decodeLevelFromParam('!!!not-base64!!!')).toBeNull();
    expect(decodeLevelFromParam('')).toBeNull();
  });

  it('builds spoiler-free share cards without mirror orientation glyphs', () => {
    const card = buildShareCard(
      { ...CAMPAIGN_LEVELS[0], dailyNumber: 42 },
      [{ x: 4, y: 4, type: 'mirror_slash' }],
      3,
    );
    expect(card).toContain('SignalSwitch #42');
    expect(card).toContain('★★★');
    expect(card).not.toContain('╱');
    expect(card).not.toContain('╲');
    expect(BEAM_MAGENTA).toBe(4);
  });
});
