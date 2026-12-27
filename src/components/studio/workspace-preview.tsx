'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { InputToolbar } from '@/components/studio/input-toolbar';
import { PianoKeyboard } from '@/components/studio/piano-keyboard';
import { ThemeSelector } from '@/components/studio/theme-selector';
import { usePianoInput } from '@/hooks/use-piano-input';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import {
  KEYBOARD_RANGE_PRESETS,
  getNoteCenterPercent,
  midiToNoteName,
} from '@/lib/music';
import { useTheme } from '@/themes/provider';
import type { KeyLabelMode, KeyboardRangeId } from '@/types/midi';

const ROADMAP_ITEMS = [
  { key: 's0', done: true },
  { key: 's1', done: true },
  { key: 's2', done: true },
  { key: 's3', done: false },
  { key: 's4', done: false },
  { key: 's5', done: false },
  { key: 's6', done: false },
  { key: 's7', done: false },
] as const;

/**
 * Interactive Keyflow studio shell combining live visualizer stage,
 * input controls (Web MIDI / QWERTY / pointer), elemental themes, and roadmap.
 */
export function WorkspacePreview() {
  const { t } = useI18n();
  const { settings, activePreset, activeAccentColor } = useTheme();
  const input = usePianoInput();

  const [rangeId, setRangeId] = useState<KeyboardRangeId>('61');
  const [labelMode, setLabelMode] = useState<KeyLabelMode>('qwerty');

  const themeCopy = t.themes[settings.themeId];
  const rangePreset = KEYBOARD_RANGE_PRESETS[rangeId];

  const activeNoteEntries = useMemo(
    () => Array.from(input.activeNotes.values()).sort((a, b) => a.note - b.note),
    [input.activeNotes],
  );

  const getNoteColor = (note: number, velocity: number) => {
    if (settings.colorMode === 'handSplit') {
      return note < 60 ? settings.leftHandColor : settings.rightHandColor;
    }
    if (settings.colorMode === 'velocity') {
      return velocity > 0.72 ? activePreset.secondaryColor : activeAccentColor;
    }
    return activeAccentColor;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-zinc-500 uppercase">
          {t.studio.eyebrow}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
          {t.studio.headline}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-400">
          {t.studio.subtitle}
        </p>
      </div>

      {/* Input & Device Toolbar */}
      <InputToolbar
        midiStatus={input.midi.status}
        midiDevices={input.midi.devices}
        selectedDeviceId={input.midi.selectedDeviceId}
        onSelectDevice={input.midi.setSelectedDeviceId}
        onEnableMidi={() => void input.midi.enableMidi()}
        rangeId={rangeId}
        onChangeRange={setRangeId}
        baseOctave={input.baseOctave}
        onShiftOctave={input.shiftOctave}
        labelMode={labelMode}
        onChangeLabelMode={setLabelMode}
        soundEnabled={input.soundEnabled}
        onToggleSound={() => input.setSoundEnabled((prev) => !prev)}
        sustainActive={input.sustainActive}
        onToggleSustain={() => input.setSustain(!input.sustainActive)}
        lastNote={input.lastNote}
      />

      {/* Visualizer Stage + Interactive Piano Dock */}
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

        {/* Live light-beam stage reacting to pressed keys */}
        <div className="relative h-52 overflow-hidden bg-[#050608] sm:h-60">
          {/* Subtle octave grid lines */}
          <div
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px)',
              backgroundSize: '14.285% 100%',
            }}
            aria-hidden="true"
          />

          {/* Live vertical glow beams aligned to pressed keys */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {activeNoteEntries.map((entry) => {
              const centerPct = getNoteCenterPercent(
                entry.note,
                rangePreset.startNote,
                rangePreset.endNote,
              );
              if (centerPct === null) return null;
              const color = getNoteColor(entry.note, entry.velocity);
              const heightPct = Math.round(35 + entry.velocity * 60);

              return (
                <div
                  key={entry.note}
                  className="absolute bottom-0 w-4 -translate-x-1/2 rounded-t-[4px] border-x border-t border-white/25 transition-all duration-75"
                  style={{
                    left: `${centerPct}%`,
                    height: `${heightPct}%`,
                    opacity: entry.sustained ? 0.55 : 0.95,
                    background: `linear-gradient(to top, ${color}dd, ${color}44 65%, transparent)`,
                    boxShadow: activePreset.hasParticles ? `0 0 24px ${color}88` : 'none',
                  }}
                />
              );
            })}
          </div>

          {/* Sustain pedal aura ribbon */}
          {input.sustainActive ? (
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-14 transition-opacity duration-150"
              style={{
                background: `linear-gradient(to top, ${activeAccentColor}33, transparent)`,
              }}
              aria-hidden="true"
            />
          ) : null}

          {/* Center telemetry / idle guidance */}
          <div className="pointer-events-none relative flex h-full flex-col items-center justify-center px-6 text-center">
            {activeNoteEntries.length > 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="mr-1 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                  {t.studio.stageActiveNotes}
                </span>
                {activeNoteEntries.map((entry) => (
                  <span
                    key={entry.note}
                    className={cn(
                      'rounded-md border px-2 py-0.5 font-mono text-xs font-medium backdrop-blur-sm',
                      entry.sustained
                        ? 'border-white/[0.12] bg-[#090b0e]/70 text-zinc-300'
                        : 'border-white/[0.22] bg-[#090b0e]/90 text-zinc-100',
                    )}
                  >
                    {midiToNoteName(entry.note)}
                  </span>
                ))}
              </div>
            ) : (
              <span className="rounded-md border border-white/[0.08] bg-[#090b0e]/85 px-3 py-1.5 font-mono text-[11px] text-zinc-400 backdrop-blur-sm">
                {t.studio.stageIdleHint}
              </span>
            )}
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

        {/* Interactive Piano Keyboard */}
        <div className="bg-[#090b0e] px-2 pt-0 pb-2">
          <PianoKeyboard
            startNote={rangePreset.startNote}
            endNote={rangePreset.endNote}
            activeNotes={input.activeNotes}
            labelMode={labelMode}
            baseOctave={input.baseOctave}
            accentColor={activeAccentColor}
            secondaryColor={activePreset.secondaryColor}
            leftHandColor={settings.leftHandColor}
            rightHandColor={settings.rightHandColor}
            colorMode={settings.colorMode}
            hasGlow={activePreset.hasParticles}
            onPressNote={input.pressNote}
            onReleaseNote={input.releaseNote}
          />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-2">
            <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
              {t.studio.keyboardDockLabel} · {rangeId}
            </span>
            <span className="text-[11px] text-zinc-500">{t.input.shortcutTip}</span>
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
