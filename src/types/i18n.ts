/**
 * Supported UI locales in Keyflow.
 * Add new locale codes here and create a matching file in `src/i18n/dictionaries/`.
 */
export type Locale = 'id' | 'en';

export interface LocaleOption {
  code: Locale;
  label: string;
  nativeName: string;
}

export interface Dictionary {
  meta: {
    title: string;
    description: string;
  };
  header: {
    stageBadge: string;
    repoLink: string;
    languageLabel: string;
  };
  studio: {
    eyebrow: string;
    headline: string;
    subtitle: string;
    stageLabel: string;
    stageIdleHint: string;
    stageActiveNotes: string;
    themeSectionTitle: string;
    themeSectionHint: string;
    colorModeLabel: string;
    customColorLabel: string;
    handLeftLabel: string;
    handRightLabel: string;
    previewHitLineLabel: string;
    previewFxLabel: string;
    fxIntensityLabel: string;
    noteSpeedLabel: string;
    barLabelsToggle: string;
    keyboardDockLabel: string;
    keyboardDockHint: string;
    roadmapTitle: string;
    roadmapProgress: string;
  };
  library: {
    title: string;
    importTitle: string;
    importHint: string;
    handsLabel: string;
    tracksLabel: string;
    notesLabel: string;
  };
  transport: {
    play: string;
    pause: string;
    restart: string;
    timeline: string;
    speedLabel: string;
    reverbLabel: string;
  };
  practice: {
    waitMode: string;
    waitingBadge: string;
    setA: string;
    setB: string;
    loop: string;
    autoRamp: string;
    rampStepLabel: string;
    metronome: string;
    pressLabel: string;
    hitsLabel: string;
    passesLabel: string;
    resetStats: string;
    judgments: {
      perfect: string;
      early: string;
      late: string;
    };
  };
  learning: {
    title: string;
    subtitle: string;
    tabTheory: string;
    tabHeatmap: string;
    tabDrill: string;
    liveChordLabel: string;
    chordHint: string;
    songKeyLabel: string;
    keyHint: string;
    activeNotesLabel: string;
    circleLabel: string;
    totalHits: string;
    totalMisses: string;
    bestAccuracy: string;
    clearHeatmap: string;
    heatmapHint: string;
    drillPromptLabel: string;
    drillCorrect: string;
    streakLabel: string;
    nextDrill: string;
  };
  notation: {
    title: string;
    hint: string;
    fingeringToggle: string;
    toggleButton: string;
    exportVideo: string;
    stopExport: string;
  };
  input: {
    midiLabel: string;
    midiEnable: string;
    midiAllDevices: string;
    midiStatus: {
      unsupported: string;
      idle: string;
      requesting: string;
      denied: string;
      connected: string;
      noDevices: string;
    };
    rangeLabel: string;
    octaveLabel: string;
    labelsLabel: string;
    labelModes: {
      cOnly: string;
      all: string;
      qwerty: string;
      off: string;
    };
    soundOn: string;
    soundOff: string;
    sustainOn: string;
    sustainOff: string;
    velocityShort: string;
    sourceLabels: {
      mouse: string;
      keyboard: string;
      midi: string;
      playback: string;
    };
    shortcutTip: string;
  };
  themes: {
    fire: { name: string; description: string; fxTag: string };
    electric: { name: string; description: string; fxTag: string };
    light: { name: string; description: string; fxTag: string };
    smoke: { name: string; description: string; fxTag: string };
    shadow: { name: string; description: string; fxTag: string };
    aurora: { name: string; description: string; fxTag: string };
    sky: { name: string; description: string; fxTag: string };
    frost: { name: string; description: string; fxTag: string };
    clean: { name: string; description: string; fxTag: string };
  };
  keyStyles: {
    laser: string;
    neon: string;
    flame: string;
    minimal: string;
  };
  noteStyles: {
    glass: string;
    neon: string;
    solid: string;
    plasma: string;
  };
  colorModes: {
    mono: string;
    handSplit: string;
    velocity: string;
  };
  stages: {
    s0: string;
    s1: string;
    s2: string;
    s3: string;
    s4: string;
    s5: string;
    s6: string;
    s7: string;
  };
}
