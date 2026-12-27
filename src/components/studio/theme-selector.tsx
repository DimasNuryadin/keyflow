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
 * Controls Keyflow's elemental visual theme preset, note coloring mode,
 * custom colors, FX intensity, fall speed, and bar labels.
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
    <section className="rounded-xl border border-white/[0.08] bg-[#11141a] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
            {t.studio.themeSectionTitle}
          </h2>
          <p className="mt-1 text-xs text-zinc-400">{t.studio.themeSectionHint}</p>
        </div>
        <span className="rounded-md border border-white/[0.08] bg-[#181c24] px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-300">
          {activeAccentColor.toUpperCase()}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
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
                'flex flex-col items-start rounded-lg border p-3 text-left transition-all active:scale-[0.98]',
                isActive
                  ? 'border-white/[0.22] bg-[#181c24]'
                  : 'border-white/[0.06] bg-[#0d1015] hover:border-white/[0.14] hover:bg-[#141820]',
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.08] bg-[#090b0e]"
                  style={{ color: preset.primaryColor }}
                >
                  {THEME_ICONS[id]}
                </span>
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: preset.primaryColor,
                    opacity: isActive ? 1 : 0.45,
                  }}
                />
              </div>
              <span className="mt-2.5 text-xs font-medium text-zinc-100">
                {copy.name}
              </span>
              <span className="mt-0.5 font-mono text-[10px] tracking-wider text-zinc-500">
                {copy.fxTag}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 font-mono text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
            {t.studio.colorModeLabel}
          </span>
          {COLOR_MODES.map((mode) => {
            const active = settings.colorMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setColorMode(mode)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-white/[0.2] bg-zinc-100 text-zinc-950'
                    : 'border-white/[0.07] bg-[#0d1015] text-zinc-400 hover:border-white/[0.15] hover:text-zinc-200',
                )}
              >
                {t.colorModes[mode]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {settings.colorMode === 'handSplit' ? (
            <>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                <span>{t.studio.handLeftLabel}</span>
                <input
                  type="color"
                  value={settings.leftHandColor}
                  onChange={(event) => setLeftHandColor(event.target.value)}
                  className="h-6 w-7 cursor-pointer rounded border border-white/[0.12] bg-transparent p-0.5"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                <span>{t.studio.handRightLabel}</span>
                <input
                  type="color"
                  value={settings.rightHandColor}
                  onChange={(event) => setRightHandColor(event.target.value)}
                  className="h-6 w-7 cursor-pointer rounded border border-white/[0.12] bg-transparent p-0.5"
                />
              </label>
            </>
          ) : (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
              <span>{t.studio.customColorLabel}</span>
              <input
                type="color"
                value={activeAccentColor}
                onChange={(event) => setCustomPrimaryColor(event.target.value)}
                className="h-6 w-7 cursor-pointer rounded border border-white/[0.12] bg-transparent p-0.5"
              />
            </label>
          )}
        </div>
      </div>

      {/* FX Intensity, Fall Speed & Note Labels */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.06] pt-3.5">
        <div className="flex flex-wrap items-center gap-5">
          <label className="flex items-center gap-2.5 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
            <span>{t.studio.fxIntensityLabel}</span>
            <input
              type="range"
              min={0.25}
              max={1.5}
              step={0.05}
              value={settings.fxIntensity}
              onChange={(event) => setFxIntensity(Number(event.target.value))}
              className="h-1 w-24 cursor-pointer appearance-none rounded-full bg-zinc-800 accent-zinc-100"
            />
            <span className="w-9 text-right text-zinc-300">
              {Math.round(settings.fxIntensity * 100)}%
            </span>
          </label>

          <label className="flex items-center gap-2.5 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
            <span>{t.studio.noteSpeedLabel}</span>
            <input
              type="range"
              min={1.4}
              max={4}
              step={0.1}
              value={settings.lookaheadSeconds}
              onChange={(event) => setLookaheadSeconds(Number(event.target.value))}
              className="h-1 w-24 cursor-pointer appearance-none rounded-full bg-zinc-800 accent-zinc-100"
            />
            <span className="w-9 text-right text-zinc-300">
              {settings.lookaheadSeconds.toFixed(1)}s
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={() => setShowNoteLabelsOnBars(!settings.showNoteLabelsOnBars)}
          className={cn(
            'rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
            settings.showNoteLabelsOnBars
              ? 'border-white/[0.2] bg-zinc-100 text-zinc-950'
              : 'border-white/[0.08] bg-[#0d1015] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200',
          )}
        >
          {t.studio.barLabelsToggle}
        </button>
      </div>
    </section>
  );
}
