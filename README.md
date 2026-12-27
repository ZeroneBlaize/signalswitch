# SignalSwitch

![SignalSwitch — Daily deterministic optical-logic puzzle game](docs/social-preview.png)

**Tactile, mobile-first daily deterministic optical-logic puzzle game — bounce cyan, amber & magenta signal beams through mirrors, splitters, color filters & portals.**

[Play Live Now](https://zeroneblaize.github.io/signalswitch/) · [Security Policy](SECURITY.md) · [Credits](CREDITS.md)

---

## Features

- **Deterministic Raytracing Engine** — exact `/` & `\` mirror reflections, 50/50 splitters, color tint filters, portal teleports, and additive RGB/CMY bitmask color mixing (`Cyan + Amber = Emerald`, `Cyan + Magenta = Violet`).
- **Solvable-by-Design Daily Puzzle** — seeded daily generator (`Mulberry32` keyed by date) with verified non-trivial solutions, par targets, and persistent streak counter.
- **12-Level Escalating Campaign** — from single-mirror bounces through multi-receiver splitter arrays, spectrum mixing, and quantum portals.
- **Spoiler-Free Share Cards & Zero-Backend Level Builder** — paint custom walls, emitters, and receivers, playtest immediately, and share playable puzzles via URL parameters (`?level=...`).
- **Zero Assets, Zero Login, Zero Ads** — pure Canvas HiDPI rendering + synthesized Web Audio API sound chimes + Daylight / Dark Studio toggle.

---

## Screenshots

| Desktop (`1440×900`) | Mobile (`390×844`) |
| :---: | :---: |
| ![SignalSwitch desktop](docs/screenshots/desktop.png) | ![SignalSwitch mobile](docs/screenshots/mobile.png) |

---

## Local Development

```bash
npm ci
npm run verify   # tsc --noEmit && eslint src && vitest run && vite build
npm run dev
```

---

## License & Credits

MIT License — see [LICENSE](LICENSE), [CREDITS.md](CREDITS.md), and [SECURITY.md](SECURITY.md).
