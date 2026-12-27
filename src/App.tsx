import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Copy,
  Eraser,
  Flame,
  Hammer,
  Lightbulb,
  Map as MapIcon,
  Moon,
  RotateCcw,
  Share2,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { CanvasBoard } from './components/CanvasBoard.tsx';
import { CAMPAIGN_LEVELS } from './engine/campaign.ts';
import { generateDailyLevel, todayDateString } from './engine/dailyGenerator.ts';
import { traceBeams } from './engine/raytracer.ts';
import { buildShareCard, decodeLevelFromParam, encodeLevelToParam } from './engine/shareCodec.ts';
import { playPlaceSound, playRemoveSound, playWinSound } from './engine/sound.ts';
import {
  BEAM_AMBER,
  BEAM_CYAN,
  beamColorName,
  type LevelDefinition,
  type PlaceableType,
  type PlacedPiece,
} from './engine/types.ts';

type Mode = 'daily' | 'campaign' | 'builder';

const TOOL_LABELS: Record<PlaceableType, { name: string; sym: string }> = {
  mirror_slash: { name: 'Mirror /', sym: '╱' },
  mirror_backslash: { name: 'Mirror \\', sym: '╲' },
  splitter: { name: 'Splitter', sym: '◇' },
  filter_amber: { name: 'Amber', sym: 'A' },
  filter_cyan: { name: 'Cyan', sym: 'C' },
  filter_magenta: { name: 'Magenta', sym: 'M' },
};

const STORAGE_KEY = 'signalswitch_progress_v1';

interface ProgressState {
  completed: Record<string, number>;
  streak: number;
  lastDaily?: string;
}

function loadProgress(): ProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as ProgressState;
  } catch {
    // Ignore storage access errors.
  }
  return { completed: {}, streak: 0 };
}

function saveProgress(p: ProgressState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Ignore storage access errors.
  }
}

export default function App() {
  const sharedInitial = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const enc = params.get('level');
    return enc ? decodeLevelFromParam(enc) : null;
  }, []);

  const [mode, setMode] = useState<Mode>('daily');
  const [dark, setDark] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState<ProgressState>(loadProgress);
  const [activeLevel, setActiveLevel] = useState<LevelDefinition>(
    () => sharedInitial ?? generateDailyLevel(todayDateString()),
  );
  const [placed, setPlaced] = useState<PlacedPiece[]>([]);
  const [history, setHistory] = useState<PlacedPiece[][]>([]);
  const [selectedTool, setSelectedTool] = useState<PlaceableType | 'erase'>('mirror_slash');
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [builderTool, setBuilderTool] = useState<'wall' | 'emitter' | 'receiver' | 'erase'>('wall');
  const [customLevel, setCustomLevel] = useState<LevelDefinition>({
    id: 'custom',
    title: 'My Optical Lab',
    subtitle: 'Custom puzzle built in browser',
    width: 7,
    height: 7,
    par: 2,
    fixed: [
      { x: 0, y: 3, type: 'emitter', dir: 'E', color: BEAM_CYAN },
      { x: 6, y: 3, type: 'receiver', color: BEAM_CYAN },
      { x: 3, y: 3, type: 'wall' },
    ],
    inventory: { mirror_slash: 3, mirror_backslash: 3, splitter: 2, filter_amber: 1 },
  });

  const displayLevel = mode === 'builder' ? customLevel : activeLevel;
  const trace = useMemo(() => traceBeams(displayLevel, placed), [displayLevel, placed]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Select first available inventory tool on level change
  useEffect(() => {
    const firstAvail = (Object.keys(activeLevel.inventory) as PlaceableType[]).find(
      (t) => (activeLevel.inventory[t] ?? 0) > 0,
    );
    if (firstAvail) setSelectedTool(firstAvail);
  }, [activeLevel]);

  // Record completion & streak
  useEffect(() => {
    if (mode === 'builder' || !trace.allPowered) return;
    playWinSound(muted);
    setProgress((prev) => {
      const prevBest = prev.completed[activeLevel.id] ?? 0;
      const isNewDaily = activeLevel.dailyDate && prev.lastDaily !== activeLevel.dailyDate;
      if (prevBest >= trace.stars && !isNewDaily) return prev;
      const next: ProgressState = {
        completed: { ...prev.completed, [activeLevel.id]: Math.max(prevBest, trace.stars) },
        streak: isNewDaily ? prev.streak + 1 : prev.streak,
        lastDaily: activeLevel.dailyDate ?? prev.lastDaily,
      };
      saveProgress(next);
      return next;
    });
  }, [trace.allPowered, trace.stars, activeLevel, mode, muted]);

  const remainingCount = useCallback(
    (type: PlaceableType) => {
      const max = activeLevel.inventory[type] ?? 0;
      const used = placed.filter((p) => p.type === type).length;
      return max - used;
    },
    [activeLevel.inventory, placed],
  );

  const handleCellClick = useCallback(
    (x: number, y: number) => {
      if (mode === 'builder') {
        setCustomLevel((prev) => {
          const rest = prev.fixed.filter((f) => f.x !== x || f.y !== y);
          if (builderTool === 'erase') return { ...prev, fixed: rest };
          if (builderTool === 'wall') return { ...prev, fixed: [...rest, { x, y, type: 'wall' }] };
          if (builderTool === 'emitter') return { ...prev, fixed: [...rest, { x, y, type: 'emitter', dir: 'E', color: BEAM_CYAN }] };
          return { ...prev, fixed: [...rest, { x, y, type: 'receiver', color: BEAM_AMBER }] };
        });
        playPlaceSound(muted);
        return;
      }

      if (activeLevel.fixed.some((f) => f.x === x && f.y === y)) return;
      const existing = placed.find((p) => p.x === x && p.y === y);

      if (selectedTool === 'erase') {
        if (!existing) return;
        setHistory((h) => [...h, placed]);
        setPlaced((cur) => cur.filter((p) => p.x !== x || p.y !== y));
        playRemoveSound(muted);
        return;
      }

      if (existing) {
        // Quick toggle / rotate between / and \ mirrors
        if (existing.type === 'mirror_slash' || existing.type === 'mirror_backslash') {
          const nextType: PlaceableType =
            existing.type === 'mirror_slash' ? 'mirror_backslash' : 'mirror_slash';
          if (remainingCount(nextType) > 0) {
            setHistory((h) => [...h, placed]);
            setPlaced((cur) => cur.map((p) => (p.x === x && p.y === y ? { ...p, type: nextType } : p)));
            playPlaceSound(muted);
            return;
          }
        }
        setHistory((h) => [...h, placed]);
        setPlaced((cur) => cur.filter((p) => p.x !== x || p.y !== y));
        playRemoveSound(muted);
        return;
      }

      if (remainingCount(selectedTool) <= 0) return;
      setHistory((h) => [...h, placed]);
      setPlaced((cur) => [...cur, { x, y, type: selectedTool }]);
      playPlaceSound(muted);
    },
    [mode, activeLevel.fixed, placed, selectedTool, builderTool, remainingCount, muted],
  );

  const loadLevel = (lvl: LevelDefinition, nextMode: Mode) => {
    setActiveLevel(lvl);
    setPlaced([]);
    setHistory([]);
    setMode(nextMode);
  };

  const applyHint = () => {
    const sol = activeLevel.solution;
    if (!sol || sol.length === 0) return;
    const missing = sol.find((s) => !placed.some((p) => p.x === s.x && p.y === s.y && p.type === s.type));
    if (!missing) return;
    setHistory((h) => [...h, placed]);
    setPlaced((cur) => [...cur.filter((p) => p.x !== missing.x || p.y !== missing.y), missing]);
    playPlaceSound(muted);
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(label);
      window.setTimeout(() => setCopiedMsg(null), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts.
    }
  };

  const nextCampaignLevel = () => {
    const idx = CAMPAIGN_LEVELS.findIndex((c) => c.id === activeLevel.id);
    if (idx >= 0 && idx + 1 < CAMPAIGN_LEVELS.length) {
      loadLevel(CAMPAIGN_LEVELS[idx + 1], 'daily');
    } else {
      loadLevel(generateDailyLevel(todayDateString()), 'daily');
    }
  };

  return (
    <div data-theme={dark ? 'dark' : 'light'} style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <div className="app-shell">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Zap size={19} />
            </div>
            <h1>SignalSwitch</h1>
          </div>
          <div className="top-actions">
            <span className="streak-pill" title="Daily streak">
              <Flame size={14} />
              {progress.streak}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={dark ? 'Switch to daylight mode' : 'Switch to dark mode'}
              onClick={() => setDark((d) => !d)}
            >
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <nav className="tab-bar" role="tablist" aria-label="Game modes">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'daily'}
            className={`tab-btn ${mode === 'daily' ? 'active' : ''}`}
            onClick={() => loadLevel(generateDailyLevel(todayDateString()), 'daily')}
          >
            <Calendar size={15} />
            <span>Play Daily</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'campaign'}
            className={`tab-btn ${mode === 'campaign' ? 'active' : ''}`}
            onClick={() => setMode('campaign')}
          >
            <MapIcon size={15} />
            <span>Campaign ({Object.keys(progress.completed).filter((k) => k.startsWith('c')).length}/12)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'builder'}
            className={`tab-btn ${mode === 'builder' ? 'active' : ''}`}
            onClick={() => {
              setPlaced([]);
              setHistory([]);
              setMode('builder');
            }}
          >
            <Hammer size={15} />
            <span>Level Builder</span>
          </button>
        </nav>

        {mode === 'campaign' ? (
          <main className="campaign-grid">
            {CAMPAIGN_LEVELS.map((lvl) => {
              const stars = progress.completed[lvl.id] ?? 0;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  className={`level-tile ${stars > 0 ? 'done' : ''}`}
                  onClick={() => loadLevel(lvl, 'daily')}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{lvl.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)', margin: '4px 0 8px' }}>
                    Par {lvl.par} piece{lvl.par === 1 ? '' : 's'}
                  </div>
                  <div style={{ color: '#f59e0b', fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>
                    {'★'.repeat(stars) + '☆'.repeat(3 - stars)}
                  </div>
                </button>
              );
            })}
          </main>
        ) : (
          <main className="game-layout">
            <section className="board-card">
              <div className="meta-row">
                <span>
                  Pieces: {placed.length}/{displayLevel.par} par
                </span>
                <span>
                  Receivers: {trace.receiverStates.filter((r) => r.powered).length}/{trace.receiverStates.length}
                </span>
              </div>
              <CanvasBoard
                level={displayLevel}
                placed={placed}
                trace={trace}
                dark={dark}
                cursor={cursor}
                selectedTool={selectedTool}
                onCellClick={handleCellClick}
                onCellHover={setCursor}
              />
            </section>

            <section className="side-card">
              <h2 className="level-title">{displayLevel.title}</h2>
              <p className="level-sub">{displayLevel.subtitle}</p>

              {mode === 'builder' ? (
                <>
                  <div className="tool-grid">
                    {(['wall', 'emitter', 'receiver', 'erase'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`tool-btn ${builderTool === t ? 'active' : ''}`}
                        onClick={() => setBuilderTool(t)}
                      >
                        <span className="tool-symbol">{t === 'wall' ? '■' : t === 'emitter' ? '◈' : t === 'receiver' ? '◎' : '×'}</span>
                        <span>{t}</span>
                      </button>
                    ))}
                  </div>
                  <div className="control-row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => loadLevel({ ...customLevel, id: 'custom-play' }, 'daily')}
                    >
                      Playtest
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        const url = `${window.location.origin}${window.location.pathname}?level=${encodeLevelToParam(customLevel)}`;
                        void copyText(url, 'Link copied!');
                      }}
                    >
                      <Share2 size={14} />
                      <span>{copiedMsg ?? 'Copy Level URL'}</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="tool-grid">
                    {(Object.keys(TOOL_LABELS) as PlaceableType[])
                      .filter((t) => (activeLevel.inventory[t] ?? 0) > 0)
                      .map((t) => {
                        const rem = remainingCount(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            className={`tool-btn ${selectedTool === t ? 'active' : ''}`}
                            disabled={rem <= 0 && selectedTool !== t}
                            onClick={() => setSelectedTool(t)}
                          >
                            <span className="tool-symbol">{TOOL_LABELS[t].sym}</span>
                            <span>{TOOL_LABELS[t].name}</span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>×{rem}</span>
                          </button>
                        );
                      })}
                    <button
                      type="button"
                      className={`tool-btn ${selectedTool === 'erase' ? 'active' : ''}`}
                      onClick={() => setSelectedTool('erase')}
                    >
                      <Eraser size={18} />
                      <span>Erase</span>
                    </button>
                  </div>

                  <div className="control-row">
                    <button
                      type="button"
                      className="btn"
                      disabled={history.length === 0}
                      onClick={() => {
                        const prev = history[history.length - 1];
                        if (!prev) return;
                        setHistory((h) => h.slice(0, -1));
                        setPlaced(prev);
                      }}
                    >
                      <Undo2 size={14} />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setHistory([]);
                        setPlaced([]);
                      }}
                    >
                      <RotateCcw size={14} />
                      <span>Reset</span>
                    </button>
                    {activeLevel.solution && (
                      <button type="button" className="btn" onClick={applyHint}>
                        <Lightbulb size={14} />
                        <span>Hint</span>
                      </button>
                    )}
                  </div>

                  <div style={{ marginTop: 14, fontSize: '0.8rem', color: 'var(--muted)' }}>
                    <strong>Targets:</strong>{' '}
                    {trace.receiverStates.map((r, i) => (
                      <span key={i} style={{ marginRight: 10 }}>
                        {beamColorName(r.targetColor)} {r.powered ? '✓' : '○'}
                      </span>
                    ))}
                  </div>

                  {trace.allPowered && (
                    <div className="win-banner">
                      <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                        Circuit Solved! {'★'.repeat(trace.stars)}
                      </div>
                      <p style={{ margin: '4px 0 10px', fontSize: '0.84rem', color: 'var(--muted)' }}>
                        Completed in {placed.length} piece{placed.length === 1 ? '' : 's'} (par {activeLevel.par}).
                      </p>
                      <div className="control-row">
                        <button
                          type="button"
                          className="btn"
                          onClick={() => void copyText(buildShareCard(activeLevel, placed, trace.stars), 'Share card copied!')}
                        >
                          <Copy size={14} />
                          <span>{copiedMsg ?? 'Share Result'}</span>
                        </button>
                        <button type="button" className="btn btn-primary" onClick={nextCampaignLevel}>
                          Next Puzzle →
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
