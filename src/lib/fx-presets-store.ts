import { createStorageStore } from '@/lib/storage-store';
import type { ColorModeId, KeyStyleId, NoteStyleId, VisualThemeId } from '@/types/theme';

export interface FxPresetItem {
  id: string;
  name: string;
  isBuiltIn: boolean;
  themeId: VisualThemeId;
  colorMode: ColorModeId;
  customPrimaryColor: string;
  leftHandColor: string;
  rightHandColor: string;
  keyStyle: KeyStyleId;
  noteStyle: NoteStyleId;
  fxIntensity: number;
  lookaheadSeconds: number;
}

export const BUILT_IN_FX_PRESETS: FxPresetItem[] = [
  {
    id: 'builtin-blue-fire',
    name: 'Blue Fire',
    isBuiltIn: true,
    themeId: 'fire',
    colorMode: 'mono',
    customPrimaryColor: '#38bdf8',
    leftHandColor: '#38bdf8',
    rightHandColor: '#f43f5e',
    keyStyle: 'laser',
    noteStyle: 'glass',
    fxIntensity: 1.05,
    lookaheadSeconds: 2.4,
  },
  {
    id: 'builtin-golden-hour',
    name: 'Golden Hour',
    isBuiltIn: true,
    themeId: 'light',
    colorMode: 'mono',
    customPrimaryColor: '#fbbf24',
    leftHandColor: '#f59e0b',
    rightHandColor: '#fde68a',
    keyStyle: 'laser',
    noteStyle: 'glass',
    fxIntensity: 1.15,
    lookaheadSeconds: 2.6,
  },
  {
    id: 'builtin-cyan-smoke',
    name: 'Cyan Smoke',
    isBuiltIn: true,
    themeId: 'smoke',
    colorMode: 'mono',
    customPrimaryColor: '#38bdf8',
    leftHandColor: '#38bdf8',
    rightHandColor: '#a78bfa',
    keyStyle: 'neon',
    noteStyle: 'glass',
    fxIntensity: 1.0,
    lookaheadSeconds: 2.5,
  },
  {
    id: 'builtin-crimson-rush',
    name: 'Crimson Rush',
    isBuiltIn: true,
    themeId: 'fire',
    colorMode: 'mono',
    customPrimaryColor: '#ef4444',
    leftHandColor: '#38bdf8',
    rightHandColor: '#ef4444',
    keyStyle: 'laser',
    noteStyle: 'plasma',
    fxIntensity: 1.1,
    lookaheadSeconds: 2.1,
  },
];

const EMPTY_PRESETS: FxPresetItem[] = [];

function parsePresets(raw: string | null): FxPresetItem[] {
  if (!raw) return EMPTY_PRESETS;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return EMPTY_PRESETS;
    return parsed.filter(
      (item): item is FxPresetItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as FxPresetItem).id === 'string' &&
        typeof (item as FxPresetItem).name === 'string' &&
        typeof (item as FxPresetItem).themeId === 'string',
    );
  } catch {
    return EMPTY_PRESETS;
  }
}

export const customFxPresetsStore = createStorageStore<FxPresetItem[]>(
  'keyflow:fx-presets:v1',
  EMPTY_PRESETS,
  (items) => JSON.stringify(items),
  parsePresets,
);
