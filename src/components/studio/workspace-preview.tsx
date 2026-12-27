'use client';

import { CheckCircle2, Circle, Keyboard, Usb } from 'lucide-react';
import { ThemeSelector } from '@/components/studio/theme-selector';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { useTheme } from '@/themes/provider';

const WHITE_KEY_COUNT = 28;
const BLACK_KEY_PATTERN = new Set([1, 2, 4, 5, 6]);
const SAMPLE_NOTE_COLUMNS = [
  { left: '18%', top: '18%', height: '24%', hand: 'left' as const },
  { left: '25%', top: '42%', height: '16%', hand: 'left' as const },
  { left: '54%', top: '14%', height: '30%', hand: 'right' as const },
  { left: '61%', top: '34%', height: '20%', hand: 'right' as const },
  { left: '68%', top: '52%', height: '18%', hand: 'right' as const },
];

const ROADMAP_ITEMS = [
  { key: 's0', done: true },
  { key: 's1', done: true },
  { key: 's2', done: false },
  { key: 's3', done: false },
  { key: 's4', done: false },
  { key: 's5', done: false },
  { key: 's6', done: false },
  { key: 's7', done: false },
] as const;

/**
 * Stage 1 studio shell showing the live elemental theme preview,
 * placeholder visualizer/piano dock, and clean build roadmap.
 */
export function WorkspacePreview() {
  const { t } = useI18n();
  const { settings, activePreset, activeAccentColor } = useTheme();
  const themeCopy = t.themes[settings.themeId];

  const getNoteColor = (hand: 'left' | 'right') => {
    if (settings.colorMode === 'handSplit') {
      return hand === 'left' ? settings.leftHandColor : settings.rightHandColor;
    }
    return activeAccentColor;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-zinc-500 uppercase">
            {t.studio.eyebrow}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            {t.studio.headline}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
            {t.studio.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#11141a] px-2.5 py-1.5 font-mono text-[11px] text-zinc-400">
            <Usb className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            {t.studio.midiDisconnected}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#11141a] px-2.5 py-1.5 font-mono text-[11px] text-zinc-400">
            <Keyboard className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            {t.studio.keyboardReady}
          </span>
        </div>
      </div>

      {/* Visualizer + Piano Dock Shell Preview */}
      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#07080a]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#11141a]/80 px-4 py-2.5">
          <span className="font-mono text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
            {t.studio.stageLabel}
          </span>
          <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-500">
            <span>
              {t.studio.previewHitLineLabel}:{' '}
              <strong className="font-medium text-zinc-300">
                {activePreset.hitLineStyle.toUpperCase()}
              </strong>
            </span>
            <span>
              {t.studio.previewFxLabel}:{' '}
              <strong className="font-medium text-zinc-300">{themeCopy.fxTag}</strong>
            </span>
          </div>
        </div>

        {/* Dark falling-note stage preview */}
        <div className="relative h-56 overflow-hidden bg-[#050608] sm:h-64">
          {/* Subtle octave grid lines */}
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.16) 1px, transparent 1px)',
              backgroundSize: '14.285% 100%',
            }}
            aria-hidden="true"
          />

          {/* Sample translucent falling note bars */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {SAMPLE_NOTE_COLUMNS.map((note, idx) => {
              const color = getNoteColor(note.hand);
              return (
                <div
                  key={idx}
                  className="absolute w-3 rounded-[4px] border border-white/30 transition-all duration-300 sm:w-4"
                  style={{
                    left: note.left,
                    top: note.top,
                    height: note.height,
                    background: `linear-gradient(to bottom, ${color}cc, ${color}44)`,
                    boxShadow: activePreset.hasParticles
                      ? `0 0 18px ${color}88`
                      : `0 0 0 transparent`,
                  }}
                />
              );
            })}
          </div>

          {/* Ambient glow above hit-line */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 transition-all duration-300"
            style={{
              background: activePreset.hasParticles
                ? `radial-gradient(ellipse 65% 80% at 50% 100%, ${activeAccentColor}44, transparent 70%)`
                : 'none',
            }}
            aria-hidden="true"
          />

          {/* Center caption */}
          <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
            <span className="rounded-md border border-white/[0.1] bg-[#090b0e]/85 px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-200 backdrop-blur-sm">
              {t.studio.stagePlaceholderTitle}
            </span>
            <p className="mt-2 max-w-md text-xs text-zinc-400">
              {t.studio.stagePlaceholderHint}
            </p>
          </div>

          {/* Elemental Hit-Line */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] transition-all duration-300"
            style={{
              background: `linear-gradient(to right, transparent, ${activeAccentColor}, ${activePreset.secondaryColor}, ${activeAccentColor}, transparent)`,
              boxShadow: activePreset.hasParticles
                ? `0 0 14px ${activeAccentColor}, 0 0 28px ${activeAccentColor}66`
                : 'none',
            }}
            aria-hidden="true"
          />
        </div>

        {/* Keyboard silhouette dock */}
        <div className="relative bg-[#090b0e] px-2 pt-0 pb-2">
          <div className="relative flex h-20 w-full gap-[1px] overflow-hidden rounded-b-lg sm:h-24">
            {Array.from({ length: WHITE_KEY_COUNT }).map((_, index) => {
              const degree = index % 7;
              const isHighlighted = index === 10 || index === 15;
              const hasBlackAfter = BLACK_KEY_PATTERN.has(degree);

              return (
                <div
                  key={index}
                  className="relative flex-1 rounded-b-[3px] bg-gradient-to-b from-zinc-200 to-zinc-50 transition-colors"
                  style={
                    isHighlighted
                      ? {
                          boxShadow: `inset 0 8px 18px -4px ${activeAccentColor}`,
                        }
                      : undefined
                  }
                >
                  {hasBlackAfter && index < WHITE_KEY_COUNT - 1 ? (
                    <span
                      className="pointer-events-none absolute top-0 -right-[32%] z-10 h-[60%] w-[64%] rounded-b-[3px] bg-gradient-to-b from-zinc-800 to-zinc-950 shadow-md"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-2">
            <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
              {t.studio.keyboardDockLabel}
            </span>
            <span className="text-[11px] text-zinc-500">{t.studio.keyboardDockHint}</span>
          </div>
        </div>
      </section>

      <ThemeSelector />

      {/* Build Stages Summary */}
      <section className="rounded-xl border border-white/[0.08] bg-[#11141a] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
            {t.studio.roadmapTitle}
          </h2>
          <span className="rounded-md bg-zinc-800/80 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-300">
            {t.studio.roadmapProgress}
          </span>
        </div>

        <ul className="mt-3.5 grid gap-2 sm:grid-cols-2">
          {ROADMAP_ITEMS.map((item, idx) => (
            <li
              key={item.key}
              className={cn(
                'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs',
                item.done
                  ? 'border-white/[0.1] bg-[#181c24]/70 text-zinc-100'
                  : 'border-white/[0.05] bg-[#0d1015] text-zinc-400',
              )}
            >
              {item.done ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="h-3.5 w-3.5 shrink-0 text-zinc-600"
                  aria-hidden="true"
                />
              )}
              <span className="font-mono text-[11px] text-zinc-500">S{idx}</span>
              <span className="truncate">{t.stages[item.key]}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
