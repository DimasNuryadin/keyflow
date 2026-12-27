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
import { DEFAULT_THEME_SETTINGS, VISUAL_THEME_PRESETS } from '@/themes/presets';
import type {
  ColorModeId,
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
  setThemeId: (themeId: VisualThemeId) => void;
  setColorMode: (colorMode: ColorModeId) => void;
  setCustomPrimaryColor: (hex: string) => void;
  setLeftHandColor: (hex: string) => void;
  setRightHandColor: (hex: string) => void;
  setFxIntensity: (value: number) => void;
  setLookaheadSeconds: (value: number) => void;
  setShowNoteLabelsOnBars: (show: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: ReactNode;
}

/**
 * Manages elemental FX theme presets, note color modes, and visualizer tuning.
 * Mirrors active accent tokens onto root CSS custom properties for smooth styling.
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
  const activeAccentColor = settings.customPrimaryColor || activePreset.primaryColor;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--kf-accent', activeAccentColor);
    root.style.setProperty('--kf-accent-secondary', activePreset.secondaryColor);
    root.style.setProperty('--kf-glow', activePreset.glowColor);
    root.style.setProperty('--kf-smoke', activePreset.smokeColor);
  }, [activeAccentColor, activePreset]);

  const setThemeId = useCallback(
    (themeId: VisualThemeId) => {
      const preset = VISUAL_THEME_PRESETS[themeId];
      updateSettings((prev) => ({
        ...prev,
        themeId,
        customPrimaryColor: preset.primaryColor,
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
      setThemeId,
      setColorMode,
      setCustomPrimaryColor,
      setLeftHandColor,
      setRightHandColor,
      setFxIntensity,
      setLookaheadSeconds,
      setShowNoteLabelsOnBars,
    }),
    [
      settings,
      activePreset,
      activeAccentColor,
      setThemeId,
      setColorMode,
      setCustomPrimaryColor,
      setLeftHandColor,
      setRightHandColor,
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
