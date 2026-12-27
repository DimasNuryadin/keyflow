import type { Dictionary } from '@/types/i18n';

export const en: Dictionary = {
  meta: {
    title: 'Keyflow — MIDI Piano Visualizer & Learning Studio',
    description:
      'GPU-accelerated MIDI piano visualizer with elemental FX themes, Web MIDI support, and structured music learning tools.',
  },
  header: {
    stageBadge: 'Stage 2 · Input Engine',
    repoLink: 'GitHub',
    languageLabel: 'Language',
  },
  studio: {
    eyebrow: 'KEYFLOW STUDIO',
    headline: 'Practice piano with cinematic clarity.',
    subtitle:
      'Play live using your mouse, QWERTY keyboard, or a physical MIDI keyboard. Falling MIDI tracks and elemental shaders arrive in Stages 3–4.',
    stageLabel: 'VISUALIZER STAGE',
    stageIdleHint: 'Press any piano key or try Z–M / Q–P on your keyboard.',
    stageActiveNotes: 'Active',
    themeSectionTitle: 'Elemental FX Theme',
    themeSectionHint:
      'Switch presets or customize colors live. Saved automatically in your browser.',
    colorModeLabel: 'Note Color Mode',
    customColorLabel: 'Primary Color',
    handLeftLabel: 'Left Hand',
    handRightLabel: 'Right Hand',
    previewHitLineLabel: 'HIT-LINE',
    previewFxLabel: 'FX ENGINE',
    keyboardDockLabel: 'INTERACTIVE PIANO',
    keyboardDockHint: 'Click/drag keys for glissando · Hold Space for sustain',
    roadmapTitle: 'Build Stages',
    roadmapProgress: '3 / 8 completed',
  },
  input: {
    midiLabel: 'MIDI',
    midiEnable: 'Enable Web MIDI',
    midiAllDevices: 'All Devices',
    midiStatus: {
      unsupported: 'Web MIDI unavailable',
      idle: 'MIDI ready',
      requesting: 'Connecting…',
      denied: 'Permission denied',
      connected: 'MIDI connected',
      noDevices: 'No MIDI keyboard',
    },
    rangeLabel: 'Keys',
    octaveLabel: 'Octave',
    labelsLabel: 'Labels',
    labelModes: {
      cOnly: 'C',
      all: 'All',
      qwerty: 'QWERTY',
      off: 'Off',
    },
    soundOn: 'Sound On',
    soundOff: 'Muted',
    sustainOn: 'Sustain ON',
    sustainOff: 'Sustain',
    velocityShort: 'VEL',
    sourceLabels: {
      mouse: 'Pointer',
      keyboard: 'QWERTY',
      midi: 'MIDI',
    },
    shortcutTip: 'Tip: ← / → shifts QWERTY octave · Space holds sustain pedal',
  },
  themes: {
    electric: {
      name: 'Electric',
      description: 'Crackling plasma line with high-voltage sparks',
      fxTag: 'PLASMA',
    },
    fire: {
      name: 'Fire',
      description: 'Crimson-amber flame edge with rising embers',
      fxTag: 'INFERNO',
    },
    frost: {
      name: 'Frost',
      description: 'Icy shimmer beam with crystalline shards',
      fxTag: 'CRYSTAL',
    },
    nebula: {
      name: 'Nebula',
      description: 'Fluid cosmic wisps with soft stardust trails',
      fxTag: 'AURORA',
    },
    clean: {
      name: 'Clean',
      description: 'High-contrast distraction-free practice mode',
      fxTag: 'MINIMAL',
    },
  },
  colorModes: {
    mono: 'Mono Cinematic',
    handSplit: 'Hand Split (L/R)',
    velocity: 'Velocity Heat',
  },
  stages: {
    s0: 'Repository setup & roadmap',
    s1: 'Next.js foundation, standards & i18n',
    s2: '88-key piano, QWERTY & Web MIDI input',
    s3: 'MIDI parser, audio engine & demo songs',
    s4: 'GPU visualizer & elemental FX shaders',
    s5: 'Wait Mode, A-B loop & tempo ramp',
    s6: 'Chord detector, Circle of Fifths & heatmap',
    s7: 'Sheet music sync & export tools',
  },
};
