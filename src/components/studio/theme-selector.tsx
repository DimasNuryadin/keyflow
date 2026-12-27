'use client';

import { Flame, Minus, Snowflake, Sparkles, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { THEME_ORDER, VISUAL_THEME_PRESETS } from '@/themes/presets';
import { useTheme } from '@/themes/provider';
import type { ColorModeId, VisualThemeId } from '@/types/theme';

const THEME_ICONS: Record<VisualThemeId, ReactNode> = {
  fire: <Flame className="h-3.5 w-3.5" aria-hidden="true" />,
  electric: <Zap className="h-3.5 w-3.5" aria-hidden="true" />,
  frost: <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />,
  nebula: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
  clean: <Minus className="h-3.5 w-3.5" aria-hidden="true" />,
};

const COLOR_MODES: ColorModeId[] = ['mono', 'handSplit', 'velocity'];

/**
 * Sleek borderless-minimal theme & FX controls crafted for Keyflow's Inspector Drawer.
 */
export function ThemeSelector() {
  const { t } = useI18n();
  const {
    settings,
    activeAccentColor,
    setThemeId,
    setColorMode,
    setCustomPrimaryColor,
    setLeftHandColor,
    setRightHandColor,
    setFxIntensity,
    setLookaheadSeconds,
    setShowNoteLabelsOnBars,
  } = useTheme();

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2.5 text-xs text-[#858996]">{t.studio.themeSectionHint}</p>
        <div className="grid grid-cols-2 gap-2">
          {THEME_ORDER.map((id) => {
            const preset = VISUAL_THEME_PRESETS[id];
            const copy = t.themes[id];
            const isActive = settings.themeId === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => setThemeId(id)}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg p-2.5 text-left transition-all active:scale-[0.98]',
                  isActive
                    ? 'bg-white/[0.1] ring-1 ring-white/[0.22]'
                    : 'bg-[#13151b] hover:bg-white/[0.06]',
                )}
              >
                <span
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-black/40"
                  style={{ color: preset.primaryColor }}
                >
                  {THEME_ICONS[id]}
                </span>
                <div className="min-w-0">
                  <span className="block truncate text-xs font-medium text-[#e8e4dc]">
                    {copy.name}
                  </span>
                  <span className="block truncate text-[10px] text-[#858996]">
                    {copy.fxTag.toLowerCase()}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Mode */}
      <div className="space-y-3 border-t border-white/[0.065] pt-4">
        <span className="block text-xs font-medium text-[#e8e4dc]">
          {t.studio.colorModeLabel}
        </span>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#13151b] p-1">
          {COLOR_MODES.map((mode) => {
            const active = settings.colorMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setColorMode(mode)}
                className={cn(
                  'rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors',
                  active
                    ? 'bg-[#e8e4dc] text-[#09090b]'
                    : 'text-[#858996] hover:text-[#e8e4dc]',
                )}
              >
                {t.colorModes[mode].split(' ')[0]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {settings.colorMode === 'handSplit' ? (
            <>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#858996]">
                <span>{t.studio.handLeftLabel}</span>
                <input
                  type="color"
                  value={settings.leftHandColor}
                  onChange={(event) => setLeftHandColor(event.target.value)}
                  className="h-6 w-8 cursor-pointer rounded border border-white/[0.12] bg-transparent p-0.5"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#858996]">
                <span>{t.studio.handRightLabel}</span>
                <input
                  type="color"
                  value={settings.rightHandColor}
                  onChange={(event) => setRightHandColor(event.target.value)}
                  className="h-6 w-8 cursor-pointer rounded border border-white/[0.12] bg-transparent p-0.5"
                />
              </label>
            </>
          ) : (
            <label className="flex w-full cursor-pointer items-center justify-between text-xs text-[#858996]">
              <span>{t.studio.customColorLabel}</span>
              <span className="inline-flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#e8e4dc]">
                  {activeAccentColor.toUpperCase()}
                </span>
                <input
                  type="color"
                  value={activeAccentColor}
                  onChange={(event) => setCustomPrimaryColor(event.target.value)}
                  className="h-6 w-8 cursor-pointer rounded border border-white/[0.12] bg-transparent p-0.5"
                />
              </span>
            </label>
          )}
        </div>
      </div>

      {/* Sliders */}
      <div className="space-y-3.5 border-t border-white/[0.065] pt-4">
        <label className="block space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#858996]">{t.studio.fxIntensityLabel}</span>
            <span className="font-mono text-[#e8e4dc] tabular-nums">
              {Math.round(settings.fxIntensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.25}
            max={1.5}
            step={0.05}
            value={settings.fxIntensity}
            onChange={(event) => setFxIntensity(Number(event.target.value))}
            className="kf-slider w-full"
          />
        </label>

        <label className="block space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#858996]">{t.studio.noteSpeedLabel}</span>
            <span className="font-mono text-[#e8e4dc] tabular-nums">
              {settings.lookaheadSeconds.toFixed(1)}s
            </span>
          </div>
          <input
            type="range"
            min={1.4}
            max={4}
            step={0.1}
            value={settings.lookaheadSeconds}
            onChange={(event) => setLookaheadSeconds(Number(event.target.value))}
            className="kf-slider w-full"
          />
        </label>

        <button
          type="button"
          onClick={() => setShowNoteLabelsOnBars(!settings.showNoteLabelsOnBars)}
          className={cn(
            'flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors',
            settings.showNoteLabelsOnBars
              ? 'bg-white/[0.1] text-[#e8e4dc] ring-1 ring-white/[0.18]'
              : 'bg-[#13151b] text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]',
          )}
        >
          <span>{t.studio.barLabelsToggle}</span>
          <span className="font-mono text-[10px]">
            {settings.showNoteLabelsOnBars ? 'On' : 'Off'}
          </span>
        </button>
      </div>
    </div>
  );
}
