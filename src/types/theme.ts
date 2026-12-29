/**
 * Elemental & atmospheric FX engine identifiers.
 * Decoupled from color so ANY effect (e.g. Fire) can render in ANY hue (e.g. blue fire).
 */
export type VisualThemeId =
  | 'fire'
  | 'electric'
  | 'light'
  | 'smoke'
  | 'shadow'
  | 'aurora'
  | 'sky'
  | 'frost'
  | 'clean';

/**
 * Note coloring strategies applied during MIDI playback.
 */
export type ColorModeId = 'mono' | 'handSplit' | 'velocity';

/**
 * Hit-line & piano top-rail visual style.
 */
export type KeyStyleId = 'laser' | 'neon' | 'flame' | 'minimal';

/**
 * Falling MIDI note bar visual style.
 */
export type NoteStyleId = 'glass' | 'neon' | 'solid' | 'plasma';

export interface VisualThemePreset {
  id: VisualThemeId;
  /** Suggested starting color (only used for swatch icon & initial defaults). */
  suggestedColor: string;
  /** Default hit-line style suggested by this effect. */
  defaultKeyStyle: KeyStyleId;
  hasParticles: boolean;
}

export interface ThemeSettings {
  themeId: VisualThemeId;
  colorMode: ColorModeId;
  /** User-chosen primary color — preserved independently across effect switches! */
  customPrimaryColor: string;
  leftHandColor: string;
  rightHandColor: string;
  keyStyle: KeyStyleId;
  noteStyle: NoteStyleId;
  /** Multiplier for particle, flare, smoke, and bloom intensity (0.25 - 1.5). */
  fxIntensity: number;
  /** Vertical lookahead duration in seconds (controls falling note speed). */
  lookaheadSeconds: number;
  /** Displays subtle note names (e.g. C4) inside falling note bars. */
  showNoteLabelsOnBars: boolean;
}
