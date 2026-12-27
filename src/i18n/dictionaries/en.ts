import type { Dictionary } from '@/types/i18n';

export const en: Dictionary = {
  meta: {
    title: 'Keyflow — MIDI Piano Visualizer & Learning Studio',
    description:
      'GPU-accelerated MIDI piano visualizer with elemental FX themes, Web MIDI support, and structured music learning tools.',
  },
  header: {
    stageBadge: 'Stage 1 · Foundation',
    repoLink: 'GitHub',
    languageLabel: 'Language',
  },
  studio: {
    eyebrow: 'KEYFLOW STUDIO',
    headline: 'Practice piano with cinematic clarity.',
    subtitle:
      'Play any MIDI file with switchable elemental effects, crisp dark surfaces, Web MIDI + QWERTY input, and built-in music theory tools.',
    stageLabel: 'VISUALIZER STAGE',
    stagePlaceholderTitle: 'Engine Stage Ready',
    stagePlaceholderHint:
      'Falling MIDI bars, elemental shaders, and particle light spill will mount here in Stage 4.',
    midiStatusLabel: 'MIDI INPUT',
    midiDisconnected: 'No MIDI keyboard (Stage 2)',
    keyboardReady: 'QWERTY & touch input queued',
    themeSectionTitle: 'Elemental FX Theme',
    themeSectionHint:
      'Switch presets or customize colors live. Saved automatically in your browser.',
    colorModeLabel: 'Note Color Mode',
    customColorLabel: 'Primary Color',
    handLeftLabel: 'Left Hand',
    handRightLabel: 'Right Hand',
    previewHitLineLabel: 'HIT-LINE',
    previewFxLabel: 'FX ENGINE',
    keyboardDockLabel: '88-KEY PIANO DOCK',
    keyboardDockHint: 'Interactive keys, Web MIDI & QWERTY mapping arrive in Stage 2.',
    roadmapTitle: 'Build Stages',
    roadmapProgress: '2 / 8 completed',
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
