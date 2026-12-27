/**
 * Elemental visual FX theme identifiers for Keyflow's MIDI visualizer engine.
 */
export type VisualThemeId = 'electric' | 'fire' | 'frost' | 'nebula' | 'clean';

/**
 * Note coloring strategies applied during MIDI playback.
 */
export type ColorModeId = 'mono' | 'handSplit' | 'velocity';

export type HitLineStyle = 'plasma' | 'flame' | 'crystal' | 'aurora' | 'minimal';

export interface VisualThemePreset {
  id: VisualThemeId;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  smokeColor: string;
  hitLineStyle: HitLineStyle;
  intensity: number;
  hasParticles: boolean;
}

export interface ThemeSettings {
  themeId: VisualThemeId;
  colorMode: ColorModeId;
  customPrimaryColor: string;
  leftHandColor: string;
  rightHandColor: string;
}
