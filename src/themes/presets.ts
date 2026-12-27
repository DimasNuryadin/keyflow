import type { ThemeSettings, VisualThemeId, VisualThemePreset } from '@/types/theme';

/**
 * Built-in elemental visual FX themes for Keyflow.
 * Consumed directly by the high-FPS visualizer engine and studio controls.
 */
export const VISUAL_THEME_PRESETS: Record<VisualThemeId, VisualThemePreset> = {
  electric: {
    id: 'electric',
    primaryColor: '#38bdf8',
    secondaryColor: '#a855f7',
    glowColor: 'rgba(56, 189, 248, 0.55)',
    smokeColor: 'rgba(125, 211, 252, 0.16)',
    hitLineStyle: 'plasma',
    intensity: 1,
    hasParticles: true,
  },
  fire: {
    id: 'fire',
    primaryColor: '#ef4444',
    secondaryColor: '#f59e0b',
    glowColor: 'rgba(239, 68, 68, 0.6)',
    smokeColor: 'rgba(251, 146, 60, 0.16)',
    hitLineStyle: 'flame',
    intensity: 1,
    hasParticles: true,
  },
  frost: {
    id: 'frost',
    primaryColor: '#67e8f9',
    secondaryColor: '#e0f2fe',
    glowColor: 'rgba(103, 232, 249, 0.5)',
    smokeColor: 'rgba(224, 242, 254, 0.14)',
    hitLineStyle: 'crystal',
    intensity: 0.9,
    hasParticles: true,
  },
  nebula: {
    id: 'nebula',
    primaryColor: '#c084fc',
    secondaryColor: '#22d3ee',
    glowColor: 'rgba(192, 132, 252, 0.5)',
    smokeColor: 'rgba(167, 139, 250, 0.18)',
    hitLineStyle: 'aurora',
    intensity: 0.95,
    hasParticles: true,
  },
  clean: {
    id: 'clean',
    primaryColor: '#e4e4e7',
    secondaryColor: '#71717a',
    glowColor: 'rgba(228, 228, 231, 0.25)',
    smokeColor: 'rgba(255, 255, 255, 0)',
    hitLineStyle: 'minimal',
    intensity: 0.35,
    hasParticles: false,
  },
};

export const THEME_ORDER: VisualThemeId[] = [
  'fire',
  'electric',
  'frost',
  'nebula',
  'clean',
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  themeId: 'fire',
  colorMode: 'handSplit',
  customPrimaryColor: VISUAL_THEME_PRESETS.fire.primaryColor,
  leftHandColor: '#38bdf8',
  rightHandColor: '#f43f5e',
  fxIntensity: 1,
  lookaheadSeconds: 2.5,
  showNoteLabelsOnBars: false,
};
