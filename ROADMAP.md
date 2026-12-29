# Keyflow Development Roadmap

Every completed stage is verified locally, then committed and pushed as a milestone so history stays clean and easy to roll back.

---

## Stage 0 — Repository Setup

- [x] Initialize Git repository on `main`
- [x] Add `.gitignore`, `README.md`, and `ROADMAP.md`
- [x] Connect & push to GitHub remote (`DimasNuryadin/keyflow`)

## Stage 1 — Project Foundation

- [x] Scaffold **Next.js (App Router)** with TypeScript & Tailwind CSS
- [x] Set up clean dark studio layout & anti-slop design tokens
- [x] Configure multi-language (`id` / `en`) switcher and typed translation dictionaries
- [x] Set up ESLint, Prettier, EditorConfig & `CONTRIBUTING.md` standards

## Stage 2 — Interactive 88-Key Piano & Input Engine

- [x] Build responsive, realistic piano keyboard component (configurable 25 / 49 / 61 / 88 keys, scroll)
- [x] Add **Computer Keyboard Mapping** (play notes with QWERTY rows, octave shift, Space sustain)
- [x] Add **Mouse / Touch** glissando & multi-key input
- [x] Integrate **Web MIDI API** (auto-detect USB/Bluetooth MIDI keyboards, device selector, live status badge, velocity & sustain pedal CC64)
- [x] Add lightweight Web Audio preview synth for immediate feedback (muteable)

## Stage 3 — MIDI Parser & Audio Engine

- [x] Drag-and-drop `.mid` / `.midi` file importer with track inspection (zero-dependency SMF Format 0 & 1 parser)
- [x] Bundle lightweight sample/demo MIDI tracks (including a dense virtuoso demo for stress-testing FX)
- [x] Build Web Audio piano engine (polyphonic, velocity-sensitive, hammer transient, procedural hall reverb & limiter)
- [x] Accurate transport clock synchronized with audio scheduling, speed presets & hand/track mute

## Stage 4 — GPU Visualizer Engine & Elemental Theme System

- [x] High-FPS falling notes renderer (adaptive effect scaling for dense MIDI passages)
- [x] Translucent/glass note bars with inner highlights and rim glow
- [x] Volumetric light spill onto active and neighboring piano keys
- [x] Sustain pedal glow ribbon & note tail aura
- [x] **Theme & FX Presets**:
  - **Electric / Plasma**: crackling arc hit-line, high-voltage sparks, cyan/white/violet bloom
  - **Fire / Inferno**: rising flame tongues, buoyant embers, warm smoky plumes
  - **Frost / Crystal**: crystalline shards, cold shimmer line, drifting snow mist
  - **Nebula / Cosmic**: fluid curl-noise smoke, stardust trails, deep galactic glow
  - **Clean Practice**: zero-distraction flat high-contrast mode for focused study
- [x] **Color Modes**: Custom Single Color (mono cinematic), Left/Right Hand Split, Velocity Heatmap
- [x] Live FX intensity slider, fall speed slider & note labels on bars

## Stage 5 — Practice & Playback Controls

- [x] Play / Pause / Restart / Timeline scrubber
- [x] Speed control (`0.25×` – `2.0×`) without pitch distortion
- [x] **A-B Smart Loop** with highlighted scrubber region
- [x] **Wait Mode** (freezes song until user hits target key(s) via MIDI, QWERTY, or pointer, with emerald target key highlight)
- [x] **Auto-Tempo Ramp** (steps up speed `+5%` / `+10%` on each loop pass up to `100%`)
- [x] Left / Right hand mute & practice isolation
- [x] Visual & audio metronome + timing feedback (_Early / Perfect / Late_) and accuracy readout

## Stage 6 — Music Learning & Practice Analytics

- [x] Live **Chord & Scale Detector** (shows chord name, inversion, quality, notes & estimated song key)
- [x] Interactive **Circle of Fifths** overlay reacting to playback & live chords
- [x] **Error Heatmap** per measure with click-to-seek & accuracy breakdown
- [x] Local progress persistence (`localStorage`)
- [x] Quick interactive **Chord Drill** trainer (MIDI / QWERTY / pointer)

## Stage 7 — Sheet Music Sync & Creator Tools

- [x] Synchronized **Falling Notes + Grand Staff Sheet Music** split view (Treble + Bass clef, toggleable)
- [x] Manual fingering editor (`1–5`, click note to cycle) and smart auto-fingering suggestions
- [x] Built-in **Canvas WebM Video Export** (`captureStream(60)` + `MediaRecorder`) for sharing covers
- [x] **Real Acoustic Grand Piano** — Yamaha C5 Salamander sampled piano (~1.5 MB progressive load with instant synthesis fallback)
- [x] **MusicXML Importer** (`.xml` / `.musicxml`) supporting parts, multi-staff hand mapping, chords, rests, tempo, and tied notes
- [x] **Custom SoundFont 2 (`.sf2`) Upload** — zero-dependency RIFF/sfbk parser, lazy AudioBuffer cache, stereo panning, looping, ADSR envelopes & multi-preset selector
- [x] **Tauri v2 Desktop Packaging (Offline Bundle + GitHub Actions)** — `src-tauri/` scaffold, conditional static export (`npm run build:desktop`), and cloud release workflow for Windows (`.exe`/`.msi`), macOS (`.dmg`), and Linux (`.AppImage`/`.deb`)
