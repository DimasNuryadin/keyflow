'use client';

import {
  Cloud,
  CloudFog,
  Flame,
  Minus,
  Moon,
  Snowflake,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import {
  COLOR_SWATCHES,
  KEY_STYLE_ORDER,
  NOTE_STYLE_ORDER,
  THEME_ORDER,
  VISUAL_THEME_PRESETS,
} from '@/themes/presets';
import { useTheme } from '@/themes/provider';
import type { ColorModeId, VisualThemeId } from '@/types/theme';

const THEME_ICONS: Record<VisualThemeId, ReactNode> = {
  fire: <Flame className="h-3.5 w-3.5" aria-hidden="true" />,
  light: <Sun className="h-3.5 w-3.5" aria-hidden="true" />,
  smoke: <CloudFog className="h-3.5 w-3.5" aria-hidden="true" />,
  aurora: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
  electric: <Zap className="h-3.5 w-3.5" aria-hidden="true" />,
  sky: <Cloud className="h-3.5 w-3.5" aria-hidden="true" />,
  shadow: <Moon className="h-3.5 w-3.5" aria-hidden="true" />,
  frost: <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />,
  clean: <Minus className="h-3.5 w-3.5" aria-hidden="true" />,
};

const COLOR_MODES: ColorModeId[] = ['mono', 'handSplit', 'velocity'];

/**
 * Decoupled FX studio controls inside the Inspector Drawer:
 * pick ANY effect (Fire, Light, Smoke, Aurora, Sky, Shadow, Electric, Frost, Clean)
 * and independently pick ANY color (e.g. Blue Fire), Key Style (Laser/Neon/Flame/Minimal),
 * and Note Style (Glass/Neon/Solid/Plasma).
 */
export function ThemeSelector() {
  const { locale, t } = useI18n();
  const {
    settings,
    activeAccentColor,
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
  } = useTheme();

  return (
    <div className="space-y-5">
      {/* 1. Effect Engine Grid (color-independent!) */}
      <div>
        <p className="mb-2.5 text-xs text-[#858996]">
          {locale === 'id'
            ? 'Pilih efek bebas — warna bisa diganti apa saja (mis. Api warna Biru).'
            : 'Mix any effect with any color (e.g. Fire + Cyan = Blue Fire).'}
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {THEME_ORDER.map((id) => {
            const preset = VISUAL_THEME_PRESETS[id];
            const copy = t.themes[id];
            const isActive = settings.themeId === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => setThemeId(id)}
                title={copy.description}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-lg px-2 py-2.5 text-center transition-all active:scale-[0.97]',
                  isActive
                    ? 'bg-white/[0.12] ring-1 ring-white/[0.25]'
                    : 'bg-[#13151b] hover:bg-white/[0.06]',
                )}
              >
                <span
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-black/40"
                  style={{ color: isActive ? activeAccentColor : preset.suggestedColor }}
                >
                  {THEME_ICONS[id]}
                </span>
                <span className="truncate text-[11px] font-medium text-[#e8e4dc]">
                  {copy.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Independent Color Mode & Color Swatches */}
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

        {/* One-click color swatches */}
        {settings.colorMode === 'handSplit' ? (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#13151b] px-2.5 py-2 text-xs text-[#858996]">
              <span>{t.studio.handLeftLabel}</span>
              <input
                type="color"
                value={settings.leftHandColor}
                onChange={(event) => setLeftHandColor(event.target.value)}
                className="h-5 w-7 cursor-pointer rounded border border-white/[0.15] bg-transparent p-0.5"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#13151b] px-2.5 py-2 text-xs text-[#858996]">
              <span>{t.studio.handRightLabel}</span>
              <input
                type="color"
                value={settings.rightHandColor}
                onChange={(event) => setRightHandColor(event.target.value)}
                className="h-5 w-7 cursor-pointer rounded border border-white/[0.15] bg-transparent p-0.5"
              />
            </label>
          </div>
        ) : null}

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs text-[#858996]">
            <span>{t.studio.customColorLabel}</span>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <span className="font-mono text-[11px] text-[#e8e4dc]">
                {activeAccentColor.toUpperCase()}
              </span>
              <input
                type="color"
                value={activeAccentColor}
                onChange={(event) => setCustomPrimaryColor(event.target.value)}
                className="h-5 w-7 cursor-pointer rounded border border-white/[0.15] bg-transparent p-0.5"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {COLOR_SWATCHES.map((swatch) => {
              const selected =
                activeAccentColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.id}
                  type="button"
                  title={swatch.label}
                  aria-label={swatch.label}
                  onClick={() => setCustomPrimaryColor(swatch.hex)}
                  className={cn(
                    'h-6 w-6 rounded-full transition-transform hover:scale-110',
                    selected
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#0b0c10]'
                      : 'opacity-80 hover:opacity-100',
                  )}
                  style={{ backgroundColor: swatch.hex }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Key Rail / Hit-Line Style (Laser / Neon / Flame / Minimal) */}
      <div className="space-y-2 border-t border-white/[0.065] pt-4">
        <span className="block text-xs font-medium text-[#e8e4dc]">
          {locale === 'id' ? 'Gaya key & garis' : 'Key & hit-line style'}
        </span>
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#13151b] p-1">
          {KEY_STYLE_ORDER.map((style) => (
            <button
              key={style}
              type="button"
              onClick={() => setKeyStyle(style)}
              className={cn(
                'rounded-md py-1.5 text-[11px] font-medium transition-colors',
                settings.keyStyle === style
                  ? 'bg-[#e8e4dc] text-[#09090b]'
                  : 'text-[#858996] hover:text-[#e8e4dc]',
              )}
            >
              {t.keyStyles[style]}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Falling Note Bar Style (Glass / Neon / Solid / Plasma) */}
      <div className="space-y-2 border-t border-white/[0.065] pt-4">
        <span className="block text-xs font-medium text-[#e8e4dc]">
          {locale === 'id' ? 'Gaya balok not' : 'Note bar style'}
        </span>
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#13151b] p-1">
          {NOTE_STYLE_ORDER.map((style) => (
            <button
              key={style}
              type="button"
              onClick={() => setNoteStyle(style)}
              className={cn(
                'rounded-md py-1.5 text-[11px] font-medium transition-colors',
                settings.noteStyle === style
                  ? 'bg-[#e8e4dc] text-[#09090b]'
                  : 'text-[#858996] hover:text-[#e8e4dc]',
              )}
            >
              {t.noteStyles[style]}
            </button>
          ))}
        </div>
      </div>

      {/* 5. Sliders & Note Labels */}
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
