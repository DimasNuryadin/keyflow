import type {
  KeyStyleId,
  NoteStyleId,
  ThemeSettings,
  VisualThemeId,
  VisualThemePreset,
} from '@/types/theme';

/**
 * Built-in FX engines — strictly color-independent.
 * Combine any effect with any color swatch or custom hex picker (e.g. Fire + #38bdf8 = Blue Fire).
 */
export const VISUAL_THEME_PRESETS: Record<VisualThemeId, VisualThemePreset> = {
  fire: {
    id: 'fire',
    suggestedColor: '#ef4444',
    defaultKeyStyle: 'flame',
    hasParticles: true,
  },
  electric: {
    id: 'electric',
    suggestedColor: '#38bdf8',
    defaultKeyStyle: 'laser',
    hasParticles: true,
  },
  light: {
    id: 'light',
    suggestedColor: '#fbbf24',
    defaultKeyStyle: 'laser',
    hasParticles: true,
  },
  smoke: {
    id: 'smoke',
    suggestedColor: '#e2e8f0',
    defaultKeyStyle: 'neon',
    hasParticles: true,
  },
  shadow: {
    id: 'shadow',
    suggestedColor: '#a855f7',
    defaultKeyStyle: 'neon',
    hasParticles: true,
  },
  aurora: {
    id: 'aurora',
    suggestedColor: '#2dd4bf',
    defaultKeyStyle: 'neon',
    hasParticles: true,
  },
  sky: {
    id: 'sky',
    suggestedColor: '#60a5fa',
    defaultKeyStyle: 'laser',
    hasParticles: true,
  },
  frost: {
    id: 'frost',
    suggestedColor: '#67e8f9',
    defaultKeyStyle: 'laser',
    hasParticles: true,
  },
  clean: {
    id: 'clean',
    suggestedColor: '#e4e4e7',
    defaultKeyStyle: 'minimal',
    hasParticles: false,
  },
};

export const THEME_ORDER: VisualThemeId[] = [
  'fire',
  'light',
  'smoke',
  'aurora',
  'electric',
  'sky',
  'shadow',
  'frost',
  'clean',
];

export const KEY_STYLE_ORDER: KeyStyleId[] = ['laser', 'neon', 'flame', 'minimal'];
export const NOTE_STYLE_ORDER: NoteStyleId[] = ['glass', 'neon', 'solid', 'plasma'];

export interface ColorSwatch {
  id: string;
  hex: string;
  label: string;
}

export const COLOR_SWATCHES: ColorSwatch[] = [
  { id: 'crimson', hex: '#ef4444', label: 'Crimson' },
  { id: 'amber', hex: '#f97316', label: 'Ember' },
  { id: 'gold', hex: '#fbbf24', label: 'Gold' },
  { id: 'emerald', hex: '#10b981', label: 'Emerald' },
  { id: 'cyan', hex: '#38bdf8', label: 'Cyan' },
  { id: 'cobalt', hex: '#3b82f6', label: 'Blue' },
  { id: 'violet', hex: '#a855f7', label: 'Violet' },
  { id: 'rose', hex: '#f43f5e', label: 'Rose' },
  { id: 'ivory', hex: '#e8e4dc', label: 'Ivory' },
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  themeId: 'fire',
  colorMode: 'handSplit',
  customPrimaryColor: '#ef4444',
  leftHandColor: '#38bdf8',
  rightHandColor: '#f43f5e',
  keyStyle: 'laser',
  noteStyle: 'glass',
  fxIntensity: 1,
  lookaheadSeconds: 2.5,
  showNoteLabelsOnBars: false,
};

/**
 * Derives a luminous complementary highlight color (shifted warmer/brighter)
 * from ANY user-picked hex color so Fire, Aurora, Light, and Electric all look
 * natural whether the user picks red, blue, emerald, gold, or violet.
 */
export function deriveSecondaryColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#fde68a';
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return '#fde68a';

  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;

  // Lift channels toward bright pastel/incandescent core while preserving hue
  r = Math.min(255, Math.round(r + (255 - r) * 0.42));
  g = Math.min(255, Math.round(g + (255 - g) * 0.56));
  b = Math.min(255, Math.round(b + (255 - b) * 0.36));

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
