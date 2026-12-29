'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import { createStorageStore } from '@/lib/storage-store';
import {
  DEFAULT_THEME_SETTINGS,
  VISUAL_THEME_PRESETS,
  deriveSecondaryColor,
} from '@/themes/presets';
import type {
  ColorModeId,
  KeyStyleId,
  NoteStyleId,
  ThemeSettings,
  VisualThemeId,
  VisualThemePreset,
} from '@/types/theme';

function parseStoredSettings(raw: string | null): ThemeSettings | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ThemeSettings>;
    if (!parsed.themeId || !(parsed.themeId in VISUAL_THEME_PRESETS)) return null;
    return {
      ...DEFAULT_THEME_SETTINGS,
      ...parsed,
    };
  } catch {
    return null;
  }
}

const themeStore = createStorageStore<ThemeSettings>(
  'keyflow.theme-settings',
  DEFAULT_THEME_SETTINGS,
  (settings) => JSON.stringify(settings),
  parseStoredSettings,
);

interface ThemeContextValue {
  settings: ThemeSettings;
  activePreset: VisualThemePreset;
  activeAccentColor: string;
  activeSecondaryColor: string;
  setThemeId: (themeId: VisualThemeId) => void;
  setColorMode: (colorMode: ColorModeId) => void;
  setCustomPrimaryColor: (hex: string) => void;
  setLeftHandColor: (hex: string) => void;
  setRightHandColor: (hex: string) => void;
  setKeyStyle: (keyStyle: KeyStyleId) => void;
  setNoteStyle: (noteStyle: NoteStyleId) => void;
  setFxIntensity: (value: number) => void;
  setLookaheadSeconds: (value: number) => void;
  setShowNoteLabelsOnBars: (show: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: ReactNode;
}

/**
 * Manages decoupled FX presets, independent custom colors, key rail styles,
 * and note bar styles. Switching effects preserves the user's chosen color!
 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  const settings = useSyncExternalStore(
    themeStore.subscribe,
    themeStore.getSnapshot,
    themeStore.getServerSnapshot,
  );

  const updateSettings = useCallback(
    (updater: (prev: ThemeSettings) => ThemeSettings) => {
      const current = themeStore.getSnapshot();
      themeStore.set(updater(current));
    },
    [],
  );

  const activePreset = VISUAL_THEME_PRESETS[settings.themeId];
  const activeAccentColor = settings.customPrimaryColor || activePreset.suggestedColor;
  const activeSecondaryColor = deriveSecondaryColor(activeAccentColor);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--kf-accent', activeAccentColor);
    root.style.setProperty('--kf-accent-secondary', activeSecondaryColor);
  }, [activeAccentColor, activeSecondaryColor]);

  // Apply shareable FX URL parameters (e.g. `?fx=fire&c=38bdf8&key=laser&note=glass&cm=mono`)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fx = params.get('fx') as VisualThemeId | null;
    const color = params.get('c');
    const key = params.get('key') as KeyStyleId | null;
    const note = params.get('note') as NoteStyleId | null;
    const cm = params.get('cm') as ColorModeId | null;
    if (!fx && !color && !key && !note && !cm) return;

    updateSettings((prev) => ({
      ...prev,
      ...(fx && fx in VISUAL_THEME_PRESETS ? { themeId: fx } : {}),
      ...(color && /^[0-9a-f]{6}$/i.test(color)
        ? { customPrimaryColor: `#${color}` }
        : {}),
      ...(key && ['laser', 'neon', 'flame', 'minimal'].includes(key)
        ? { keyStyle: key }
        : {}),
      ...(note && ['glass', 'neon', 'solid', 'plasma'].includes(note)
        ? { noteStyle: note }
        : {}),
      ...(cm && ['mono', 'handSplit', 'velocity'].includes(cm) ? { colorMode: cm } : {}),
    }));
  }, [updateSettings]);

  // Deliberately preserve `customPrimaryColor` so users can render ANY effect in ANY color!
  const setThemeId = useCallback(
    (themeId: VisualThemeId) => {
      updateSettings((prev) => ({
        ...prev,
        themeId,
      }));
    },
    [updateSettings],
  );

  const setColorMode = useCallback(
    (colorMode: ColorModeId) => {
      updateSettings((prev) => ({ ...prev, colorMode }));
    },
    [updateSettings],
  );

  const setCustomPrimaryColor = useCallback(
    (customPrimaryColor: string) => {
      updateSettings((prev) => ({ ...prev, customPrimaryColor }));
    },
    [updateSettings],
  );

  const setLeftHandColor = useCallback(
    (leftHandColor: string) => {
      updateSettings((prev) => ({ ...prev, leftHandColor }));
    },
    [updateSettings],
  );

  const setRightHandColor = useCallback(
    (rightHandColor: string) => {
      updateSettings((prev) => ({ ...prev, rightHandColor }));
    },
    [updateSettings],
  );

  const setKeyStyle = useCallback(
    (keyStyle: KeyStyleId) => {
      updateSettings((prev) => ({ ...prev, keyStyle }));
    },
    [updateSettings],
  );

  const setNoteStyle = useCallback(
    (noteStyle: NoteStyleId) => {
      updateSettings((prev) => ({ ...prev, noteStyle }));
    },
    [updateSettings],
  );

  const setFxIntensity = useCallback(
    (value: number) => {
      const clamped = Math.max(0.25, Math.min(1.5, value));
      updateSettings((prev) => ({ ...prev, fxIntensity: clamped }));
    },
    [updateSettings],
  );

  const setLookaheadSeconds = useCallback(
    (value: number) => {
      const clamped = Math.max(1.4, Math.min(4, value));
      updateSettings((prev) => ({ ...prev, lookaheadSeconds: clamped }));
    },
    [updateSettings],
  );

  const setShowNoteLabelsOnBars = useCallback(
    (showNoteLabelsOnBars: boolean) => {
      updateSettings((prev) => ({ ...prev, showNoteLabelsOnBars }));
    },
    [updateSettings],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      settings,
      activePreset,
      activeAccentColor,
      activeSecondaryColor,
      setThemeId,
      setColorMode,
      setCustomPrimaryColor,
      setLeftHandColor,
      setRightHandColor,
      setKeyStyle,
      setNoteStyle,
      setFxIntensity,
      setLookaheadSeconds,
      setShowNoteLabelsOnBars,
    }),
    [
      settings,
      activePreset,
      activeAccentColor,
      activeSecondaryColor,
      setThemeId,
      setColorMode,
      setCustomPrimaryColor,
      setLeftHandColor,
      setRightHandColor,
      setKeyStyle,
      setNoteStyle,
      setFxIntensity,
      setLookaheadSeconds,
      setShowNoteLabelsOnBars,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside <ThemeProvider>.');
  }
  return context;
}
