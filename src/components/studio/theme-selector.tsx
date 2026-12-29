'use client';

import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  BookmarkPlus,
  Check,
  Cloud,
  CloudFog,
  Flame,
  ImagePlus,
  Minus,
  Moon,
  Share2,
  Snowflake,
  Sparkles,
  Sun,
  Video,
  X,
  Zap,
} from 'lucide-react';
import type { ExportResolution } from '@/hooks/use-video-export';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import {
  BUILT_IN_FX_PRESETS,
  customFxPresetsStore,
  type FxPresetItem,
} from '@/lib/fx-presets-store';
import type { BackdropMode } from '@/lib/visualizer-engine';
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

export interface CreatorStudioProps {
  backdropMode: BackdropMode;
  backdropFileName: string | null;
  backdropDim: number;
  backdropBlur: number;
  backdropGradTop: string;
  backdropGradBottom: string;
  exportResolution: ExportResolution;
  exportWatermark: string;
  exportIncludePiano: boolean;
  onChangeBackdropMode: (mode: BackdropMode) => void;
  onUploadBackdropImage: (file: File) => void;
  onClearBackdropImage: () => void;
  onChangeBackdropDim: (dim: number) => void;
  onChangeBackdropBlur: (blur: number) => void;
  onChangeBackdropGradTop: (hex: string) => void;
  onChangeBackdropGradBottom: (hex: string) => void;
  onChangeExportResolution: (res: ExportResolution) => void;
  onChangeExportWatermark: (text: string) => void;
  onChangeExportIncludePiano: (include: boolean) => void;
}

const GRADIENT_PRESETS = [
  { id: 'midnight', label: 'Midnight', top: '#050814', bottom: '#1e1b4b' },
  { id: 'sunset', label: 'Sunset', top: '#140819', bottom: '#4c1d24' },
  { id: 'ocean', label: 'Ocean', top: '#040a14', bottom: '#0c3547' },
  { id: 'ember', label: 'Ember', top: '#0c0505', bottom: '#3f150c' },
  { id: 'emerald', label: 'Emerald', top: '#040d0b', bottom: '#0d3b32' },
] as const;

interface ThemeSelectorProps {
  creator?: CreatorStudioProps;
}

/**
 * Decoupled FX studio controls inside the Inspector Drawer:
 * pick ANY effect (Fire, Light, Smoke, Aurora, Sky, Shadow, Electric, Frost, Clean)
 * and independently pick ANY color (e.g. Blue Fire), Key Style (Laser/Neon/Flame/Minimal),
 * Note Style (Glass/Neon/Solid/Plasma), and YouTube Creator cover/export settings.
 */
export function ThemeSelector({ creator }: ThemeSelectorProps) {
  const { locale, t } = useI18n();
  const backdropInputRef = useRef<HTMLInputElement | null>(null);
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

  const savedPresets = useSyncExternalStore(
    customFxPresetsStore.subscribe,
    customFxPresetsStore.getSnapshot,
    customFxPresetsStore.getServerSnapshot,
  );
  const [presetName, setPresetName] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);

  const handleCopyShareLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('fx', settings.themeId);
    url.searchParams.set('c', activeAccentColor.replace('#', ''));
    url.searchParams.set('key', settings.keyStyle);
    url.searchParams.set('note', settings.noteStyle);
    url.searchParams.set('cm', settings.colorMode);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  const applyPreset = (preset: FxPresetItem) => {
    setThemeId(preset.themeId);
    setColorMode(preset.colorMode);
    setCustomPrimaryColor(preset.customPrimaryColor);
    setLeftHandColor(preset.leftHandColor);
    setRightHandColor(preset.rightHandColor);
    setKeyStyle(preset.keyStyle);
    setNoteStyle(preset.noteStyle);
    setFxIntensity(preset.fxIntensity);
    setLookaheadSeconds(preset.lookaheadSeconds);
  };

  const handleSavePreset = () => {
    const label = presetName.trim();
    if (!label) return;
    const entry: FxPresetItem = {
      id: `user-${Date.now()}`,
      name: label,
      isBuiltIn: false,
      themeId: settings.themeId,
      colorMode: settings.colorMode,
      customPrimaryColor: activeAccentColor,
      leftHandColor: settings.leftHandColor,
      rightHandColor: settings.rightHandColor,
      keyStyle: settings.keyStyle,
      noteStyle: settings.noteStyle,
      fxIntensity: settings.fxIntensity,
      lookaheadSeconds: settings.lookaheadSeconds,
    };
    customFxPresetsStore.set([entry, ...savedPresets].slice(0, 12));
    setPresetName('');
  };

  const handleDeletePreset = (id: string) => {
    customFxPresetsStore.set(savedPresets.filter((item) => item.id !== id));
  };

  const allPresets = [...BUILT_IN_FX_PRESETS, ...savedPresets];

  return (
    <div className="space-y-5">
      {/* 0. Quick Studio & Saved FX Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#e8e4dc]">
            {locale === 'id' ? 'Preset favorit' : 'Favorite presets'}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1 rounded-md bg-white/[0.06] px-2 py-1 text-[10px] font-medium text-[#e8e4dc] transition-colors hover:bg-white/[0.12]"
          >
            {copiedShare ? (
              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            ) : (
              <Share2 className="h-3 w-3" aria-hidden="true" />
            )}
            <span>
              {copiedShare
                ? locale === 'id'
                  ? 'Tersalin!'
                  : 'Copied!'
                : locale === 'id'
                  ? 'Bagikan'
                  : 'Share'}
            </span>
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {allPresets.map((preset) => (
            <div
              key={preset.id}
              className="inline-flex items-center rounded-full bg-[#13151b] ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.08]"
            >
              <button
                type="button"
                onClick={() => applyPreset(preset)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#e8e4dc]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: preset.customPrimaryColor }}
                  aria-hidden="true"
                />
                <span>{preset.name}</span>
              </button>
              {!preset.isBuiltIn ? (
                <button
                  type="button"
                  onClick={() => handleDeletePreset(preset.id)}
                  aria-label={locale === 'id' ? 'Hapus preset' : 'Delete preset'}
                  className="pr-2 text-[#858996] hover:text-rose-300"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ))}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleSavePreset();
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={presetName}
            maxLength={24}
            onChange={(event) => setPresetName(event.target.value)}
            placeholder={
              locale === 'id' ? 'Simpan preset saat ini…' : 'Save current combo…'
            }
            className="min-w-0 flex-1 rounded-md bg-[#13151b] px-2.5 py-1.5 text-[11px] text-[#e8e4dc] placeholder:text-[#858996]/70 focus:ring-1 focus:ring-white/20 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!presetName.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-[#e8e4dc] transition-colors hover:bg-white/[0.14] disabled:opacity-40"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === 'id' ? 'Simpan' : 'Save'}</span>
          </button>
        </form>
      </div>

      {/* 1. Effect Engine Grid (color-independent!) */}
      <div className="border-t border-white/[0.065] pt-4">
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

      {/* 6. Creator Studio (Backdrop Image, Chroma Key, 1080p60 & Watermark) */}
      {creator ? (
        <div className="space-y-3.5 border-t border-white/[0.065] pt-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e8e4dc]">
            <Video className="h-3.5 w-3.5 text-[#858996]" aria-hidden="true" />
            <span>
              {locale === 'id' ? 'Kreator & rekam video' : 'Creator & video export'}
            </span>
          </span>

          {/* Stage Backdrop Mode */}
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#13151b] p-1">
            {(
              [
                { id: 'dark', label: locale === 'id' ? 'Gelap' : 'Dark' },
                { id: 'gradient', label: locale === 'id' ? 'Gradien' : 'Grad' },
                { id: 'chroma', label: 'Green' },
                { id: 'image', label: locale === 'id' ? 'Gambar' : 'Image' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => creator.onChangeBackdropMode(opt.id)}
                className={cn(
                  'rounded-md py-1.5 text-[10px] font-medium transition-colors',
                  creator.backdropMode === opt.id
                    ? 'bg-[#e8e4dc] text-[#09090b]'
                    : 'text-[#858996] hover:text-[#e8e4dc]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {creator.backdropMode === 'gradient' ? (
            <div className="space-y-2.5 rounded-lg bg-[#13151b] p-2.5">
              <div className="flex flex-wrap gap-1.5">
                {GRADIENT_PRESETS.map((gp) => (
                  <button
                    key={gp.id}
                    type="button"
                    onClick={() => {
                      creator.onChangeBackdropGradTop(gp.top);
                      creator.onChangeBackdropGradBottom(gp.bottom);
                    }}
                    title={gp.label}
                    className="h-6 w-10 rounded-md ring-1 ring-white/15 transition-transform hover:scale-105"
                    style={{
                      background: `linear-gradient(to bottom, ${gp.top}, ${gp.bottom})`,
                    }}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex cursor-pointer items-center justify-between rounded-md bg-black/30 px-2.5 py-1.5 text-[11px] text-[#858996]">
                  <span>{locale === 'id' ? 'Atas' : 'Top'}</span>
                  <input
                    type="color"
                    value={creator.backdropGradTop}
                    onChange={(event) =>
                      creator.onChangeBackdropGradTop(event.target.value)
                    }
                    className="h-5 w-7 cursor-pointer rounded border border-white/[0.15] bg-transparent p-0.5"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-md bg-black/30 px-2.5 py-1.5 text-[11px] text-[#858996]">
                  <span>{locale === 'id' ? 'Bawah' : 'Bottom'}</span>
                  <input
                    type="color"
                    value={creator.backdropGradBottom}
                    onChange={(event) =>
                      creator.onChangeBackdropGradBottom(event.target.value)
                    }
                    className="h-5 w-7 cursor-pointer rounded border border-white/[0.15] bg-transparent p-0.5"
                  />
                </label>
              </div>
            </div>
          ) : null}

          {creator.backdropMode === 'image' ? (
            <div className="space-y-2 rounded-lg bg-[#13151b] p-2.5">
              <input
                ref={backdropInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) creator.onUploadBackdropImage(file);
                  event.target.value = '';
                }}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => backdropInputRef.current?.click()}
                  className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-[#e8e4dc] hover:bg-white/[0.14]"
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {creator.backdropFileName ??
                      (locale === 'id' ? 'Pilih gambar latar…' : 'Choose backdrop…')}
                  </span>
                </button>
                {creator.backdropFileName ? (
                  <button
                    type="button"
                    onClick={creator.onClearBackdropImage}
                    aria-label={locale === 'id' ? 'Hapus gambar' : 'Remove backdrop'}
                    className="shrink-0 rounded-md p-1.5 text-[#858996] hover:bg-white/[0.08] hover:text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#858996]">
                  <span>{locale === 'id' ? 'Gelapkan latar' : 'Backdrop dim'}</span>
                  <span className="font-mono text-[#e8e4dc]">
                    {Math.round(creator.backdropDim * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.92}
                  step={0.04}
                  value={creator.backdropDim}
                  onChange={(event) =>
                    creator.onChangeBackdropDim(Number(event.target.value))
                  }
                  className="kf-slider w-full"
                />
              </label>
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#858996]">
                  <span>{locale === 'id' ? 'Blur latar' : 'Backdrop blur'}</span>
                  <span className="font-mono text-[#e8e4dc]">
                    {`${creator.backdropBlur}px`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={creator.backdropBlur}
                  onChange={(event) =>
                    creator.onChangeBackdropBlur(Number(event.target.value))
                  }
                  className="kf-slider w-full"
                />
              </label>
            </div>
          ) : null}

          {creator.backdropMode === 'chroma' ? (
            <p className="text-[10px] text-emerald-300/90">
              {locale === 'id'
                ? 'Latar hijau murni (#00FF00) siap untuk Chroma Key di CapCut / Premiere.'
                : 'Pure green screen (#00FF00) ready for Chroma Key in CapCut / Premiere.'}
            </p>
          ) : null}

          {/* Export Resolution (720p60 vs 1080p60) */}
          <div className="space-y-1.5">
            <span className="block text-[11px] text-[#858996]">
              {locale === 'id' ? 'Resolusi rekaman' : 'Export resolution'}
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#13151b] p-1">
              {(['720p', '1080p'] as const).map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => creator.onChangeExportResolution(res)}
                  className={cn(
                    'rounded-md py-1.5 font-mono text-[11px] font-medium transition-colors',
                    creator.exportResolution === res
                      ? 'bg-[#e8e4dc] text-[#09090b]'
                      : 'text-[#858996] hover:text-[#e8e4dc]',
                  )}
                >
                  {`${res}60`}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Channel Watermark */}
          <label className="block space-y-1.5">
            <span className="block text-[11px] text-[#858996]">
              {locale === 'id'
                ? 'Watermark channel (kosong = tanpa)'
                : 'Channel watermark (blank = hidden)'}
            </span>
            <input
              type="text"
              maxLength={32}
              value={creator.exportWatermark}
              onChange={(event) => creator.onChangeExportWatermark(event.target.value)}
              placeholder="@YourChannel"
              className="w-full rounded-md bg-[#13151b] px-2.5 py-1.5 text-[11px] text-[#e8e4dc] placeholder:text-[#858996]/60 focus:ring-1 focus:ring-white/20 focus:outline-none"
            />
          </label>

          {/* Toggle Piano Keybed in Video Export */}
          <button
            type="button"
            onClick={() =>
              creator.onChangeExportIncludePiano(!creator.exportIncludePiano)
            }
            className={cn(
              'flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors',
              creator.exportIncludePiano
                ? 'bg-white/[0.1] text-[#e8e4dc] ring-1 ring-white/[0.18]'
                : 'bg-[#13151b] text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]',
            )}
          >
            <span>
              {locale === 'id' ? 'Piano di video rekaman' : 'Include piano in export'}
            </span>
            <span className="font-mono text-[10px]">
              {creator.exportIncludePiano ? 'On' : 'Off'}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
