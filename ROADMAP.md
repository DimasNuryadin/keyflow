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
- [x] **Decoupled 9-Theme fBm FX Engine** (any effect + any color, e.g., Blue Fire):
  - **Fire / Api**: turbulent fBm flame tongues, dense micro-ember clouds, curling heat smoke & comet wisps
  - **Light / Cahaya**: volumetric diagonal/vertical god-rays, warm horizon glow & 4-point optical diffraction star glints
  - **Smoke / Asap**: billowing domain-warped fBm theater vapor with zero circular blobs
  - **Shadow / Bayangan**: velvety dark obsidian fBm ink clouds with colored rim halos
  - **Aurora**: undulating multi-band northern-lights curtains & stardust
  - **Sky / Langit**: twilight atmospheric gradient & twinkling stars
  - **Electric / Listrik**: full-width plasma corona beam, forked lightning arcs & high-voltage sparks
  - **Frost / Es**: crystalline diamond shards & cold fBm mist
  - **Clean**: zero-distraction flat high-contrast mode for focused study
- [x] **Independent Key Styles (`laser` / `neon` / `flame` / `minimal`) & Note Bar Styles (`glass` / `neon` / `solid` / `plasma`)**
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

## Stage 10 — Persistence, Presets & Export Parity

- [x] **Persistent Local Song Library (`IndexedDB`)** — uploaded `.mid` / `.midi` / `.musicxml` / `.xml` songs automatically persist across refreshes with delete support
- [x] **Saved FX Presets (`localStorage`)** — 4 curated built-in combos (_Blue Fire_, _Golden Hour_, _Cyan Smoke_, _Crimson Rush_) plus custom user-saved presets
- [x] **WebM Export Piano Sync (`canvas-keyboard.ts`)** — incandescent pressed-key gradient & cross-seam `screen` light spill matching the live piano UI

## Stage 11 — Offline PWA, Music Academy & Sharing

- [x] **PWA Offline Mode (`public/sw.js`)** — production-only service worker caching app shell & all 21 Yamaha C5 Salamander MP3 samples for offline playback
- [x] **Multi-Mode Music Academy (`LearningPanel`)** — 5 complete trainers: **Chord Drill**, **Scale Trainer** (7 scales), **Arpeggio Trainer** (7 patterns), **Sight-Reading** (real Treble/Bass SVG staff), & live **Interval Ear Training** played on Yamaha C5
- [x] **Persistent Manual Fingering (`localStorage`)** — custom finger overrides (`1–5`) survive page refreshes per song
- [x] **Shareable FX Links** — copy one-click URLs (`?fx=...&c=...&key=...&note=...&cm=...`) to share exact visual combos

## Stage 12 — YouTube Creator & Cover Studio

- [x] **1080p60 / 720p60 WebM Video Export** — upgraded composite exporter with selectable resolution & higher bitrate (`11 Mbps` at 1080p60)
- [x] **Chroma Key (_Green Screen_) Mode** — pure `#00FF00` background + toggleable on-video piano keybed for seamless overlays in CapCut / Premiere / DaVinci Resolve
- [x] **Custom Stage Backdrop (Gradient & Image)** — 5 cinematic gradient presets + dual color pickers, plus local `object-fit: cover` cover image with adjustable dimming slider (live & inside exported WebM)
- [x] **Custom Channel Watermark** — editable handle rendered crisply in recorded `.webm` videos (leave blank to hide)

## Stage 13 — Transpose, MIDI Recorder, Performance Grade & PWA Install

- [x] **Song Transpose (`-12` to `+12` semitones)** — live pitch shift syncing audio, falling notes, piano keys, Wait Mode, Chord Detector, and Grand Staff sheet music
- [x] **Live MIDI Recorder & `.mid` Exporter** — zero-dependency SMF Format 0 encoder (`src/lib/midi-encoder.ts`); record from MIDI/QWERTY/touch, replay instantly with FX, and download `.mid`
- [x] **Combo, Grade (`S / A / B / C`) & Summary Overlay** — live combo badge during playback plus end-of-song accuracy summary card
- [x] **One-Click PWA Install Button** — captures `beforeinstallprompt` for instant Android / Chrome / Edge installation
- [x] **Tauri v2 Auto-Updater** — signed GitHub Releases (`latest.json`) via `tauri-plugin-updater` + `TAURI_SIGNING_PRIVATE_KEY` secret and in-app update toast (`DesktopUpdater`)
