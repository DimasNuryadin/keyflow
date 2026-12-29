# Keyflow

Modern, GPU-accelerated MIDI piano visualizer and interactive music learning web app — built with **Next.js (App Router + TypeScript)** and inspired by _Synthesia_, upgraded with cinematic elemental effects, structured music theory tools, and real practice analytics.

> **Why Keyflow?**
> Synthesia is a reliable offline MIDI player, yet users have long asked for better visuals, active updates, audio customization, practice analytics, and real music-learning guidance. Keyflow brings all of that together in the browser with optional physical MIDI keyboard support.

## Planned Highlights

- **Elemental Visual Engine (HiDPI Canvas)**
  - Independent effect, color, key style, and note bar style — **render ANY effect in ANY color** (e.g., Blue Fire, Crimson Lightning, Violet Smoke, Cyan Light Beams).
  - **9 Switchable FX Themes**:
    - **Fire / Api** (tapered layered flame sprites, rising embers & heat smoke)
    - **Electric / Listrik** (forked branching lightning bolts & bright sparks)
    - **Light / Cahaya** (feathered volumetric god-ray light beams & bokeh orbs)
    - **Smoke / Asap** (billowing curling atmospheric fog plumes)
    - **Shadow / Bayangan** (dark obsidian ink plumes with glowing rim halos)
    - **Aurora** (undulating vertical silk curtains & stardust)
    - **Sky / Langit** (twilight gradient backdrop & twinkling stars)
    - **Frost / Es** (rotating crystalline shards & cold mist)
    - **Clean** (minimal high-contrast mode for focused practice)
  - **Key / Hit-Line Styles**: `Laser`, `Neon`, `Flame`, `Minimal`.
  - **Note Bar Styles**: `Glass`, `Neon`, `Solid`, `Plasma`.
  - Custom color picker with **Mono Cinematic**, **Hand Split (L/R)**, and **Velocity Heatmap** modes.
  - Adaptive effect scaling stays smooth even on _Rush E_-density Black MIDI files (46k+ notes).
- **High-Quality Audio & Input**
  - Web Audio / SoundFont-ready realistic piano playback with reverb and per-hand mute/volume.
  - **Web MIDI API** plug-and-play support for physical MIDI keyboards.
  - **Computer Keyboard Mapping** & clickable/touchable 88-key piano so anyone can play and test without physical hardware.
- **Interactive Practice Tools**
  - Play / Pause, speed control (0.25x – 2.0x), A-B Smart Loop, **Wait Mode** (pauses until you hit the right keys), and Auto-Tempo Ramp.
  - Metronome (audio + visual) and timing feedback (_Early / Perfect / Late_).
- **Music Learning & Analytics (Post-MVP Phases)**
  - Synchronized **Falling Notes + Sheet Music** view (MusicXML & MIDI).
  - Live **Chord & Scale Detector** and interactive **Circle of Fifths**.
  - **Error Heatmap** per measure and session progress tracking.
  - Guided drills (scales, arpeggios, intervals, sight-reading, ear training).
  - Manual fingering editor + smarter auto-fingering hints.
- **Multi-Language (i18n)**
  - Indonesian (`id`) and English (`en`) out of the box, structured for easy expansion.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Quality Checks

```bash
npm run check        # Runs typecheck + lint + prettier check
npm run format       # Auto-formats files with Prettier + Tailwind sorting
npm run build        # Production Next.js build
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for folder structure and coding standards.

## Development Stages

See [ROADMAP.md](./ROADMAP.md) for the full stage-by-stage checklist. Each stage ends with a clean Git commit and push.

| Stage    | Milestone                                                                              | Status |
| -------- | -------------------------------------------------------------------------------------- | ------ |
| Stage 0  | Repository setup, roadmap & GitHub remote                                              | Done   |
| Stage 1  | Next.js + TypeScript + Tailwind + ESLint/Prettier + i18n (`id`/`en`)                   | Done   |
| Stage 2  | Core Piano UI, Computer Keyboard & Web MIDI input                                      | Done   |
| Stage 3  | MIDI Parser, Audio Engine & Built-in Demo Songs                                        | Done   |
| Stage 4  | GPU Visualizer Engine & Elemental Theme System (Electric, Fire, Frost, Nebula, Custom) | Done   |
| Stage 5  | Practice Controls (Wait Mode, A-B Loop, Tempo Ramp, Hand Split, Metronome)             | Done   |
| Stage 6  | Music Learning & Analytics (Chord Detector, Circle of Fifths, Error Heatmap)           | Done   |
| Stage 7  | Sheet Music Sync (Grand Staff), Fingering Editor & WebM Video Export                   | Done   |
| Stage 8  | Real Yamaha C5 Grand Piano Sampler (Salamander) & MusicXML (`.xml` / `.musicxml`)      | Done   |
| Stage 9  | Custom SoundFont 2 (`.sf2`) Upload, fBm FX Engine & Tauri v2 Cloud Desktop Builds      | Done   |
| Stage 10 | IndexedDB Local Song Library, Saved FX Presets & WebM Light Spill Parity               | Done   |
| Stage 11 | Offline PWA, 5-Mode Music Academy (Chord/Scale/Arp/Sight/Ear), Fingering & Share Links | Done   |
| Stage 12 | YouTube Creator Studio (`1080p60`, Chroma Key, Custom Gradient/Image & Watermark)      | Done   |
| Stage 13 | Song Transpose (`±12`), Live MIDI Recorder & `.mid` Export, Grade `S/A/B/C` & Install  | Done   |

## Desktop App (Tauri v2)

Keyflow ships with an offline-bundle **Tauri v2** configuration in `src-tauri/` and a GitHub Actions workflow (`.github/workflows/desktop-release.yml`) that builds native installers in the cloud — no local Rust setup required:

1. Push a version tag (e.g. `git tag v0.1.0 && git push origin v0.1.0`), **or**
2. Go to **GitHub → Actions → Desktop Release (Tauri) → Run workflow**.

Installers for **Windows (`.exe`/`.msi`)**, **macOS (`.dmg`)**, and **Linux (`.AppImage`/`.deb`)** are automatically attached as a draft GitHub Release.

## Tech Stack (Planned)

- **Framework**: Next.js (App Router), TypeScript, Tailwind CSS
- **i18n**: Lightweight typed dictionary / `next-intl`
- **Visual Engine**: WebGL2 / Custom GLSL Shaders (with 2D fallback if needed)
- **MIDI & Audio**: Web MIDI API, `@tonejs/midi`, Web Audio API / SoundFont sampler
- **Notation (Stage 7)**: OpenSheetMusicDisplay / VexFlow

## Feedback & Contributions

Found a bug or have an idea for a new FX theme, piano voice, or learning feature? Open an issue via our structured [GitHub Issue Templates](https://github.com/DimasNuryadin/keyflow/issues/new/choose).

## License

MIT — see [LICENSE](./LICENSE).
