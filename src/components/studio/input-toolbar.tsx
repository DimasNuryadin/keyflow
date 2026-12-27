'use client';

import { ChevronLeft, ChevronRight, Usb, Volume2, VolumeX } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { KEYBOARD_RANGE_ORDER, midiToFrequency, midiToNoteName } from '@/lib/music';
import { MAX_BASE_OCTAVE, MIN_BASE_OCTAVE } from '@/lib/qwerty-map';
import type {
  ActiveNoteState,
  KeyLabelMode,
  KeyboardRangeId,
  MidiConnectionStatus,
  MidiDeviceInfo,
} from '@/types/midi';

interface InputToolbarProps {
  midiStatus: MidiConnectionStatus;
  midiDevices: MidiDeviceInfo[];
  selectedDeviceId: string;
  onSelectDevice: (id: string) => void;
  onEnableMidi: () => void;
  rangeId: KeyboardRangeId;
  onChangeRange: (range: KeyboardRangeId) => void;
  baseOctave: number;
  onShiftOctave: (delta: number) => void;
  labelMode: KeyLabelMode;
  onChangeLabelMode: (mode: KeyLabelMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  sustainActive: boolean;
  onToggleSustain: () => void;
  lastNote: ActiveNoteState | null;
}

const LABEL_MODES: KeyLabelMode[] = ['cOnly', 'qwerty', 'all', 'off'];

/**
 * Compact studio toolbar controlling Web MIDI devices, keyboard range,
 * octave shift, key labels, sustain pedal, audio mute, and live note telemetry.
 */
export function InputToolbar({
  midiStatus,
  midiDevices,
  selectedDeviceId,
  onSelectDevice,
  onEnableMidi,
  rangeId,
  onChangeRange,
  baseOctave,
  onShiftOctave,
  labelMode,
  onChangeLabelMode,
  soundEnabled,
  onToggleSound,
  sustainActive,
  onToggleSustain,
  lastNote,
}: InputToolbarProps) {
  const { t } = useI18n();

  const statusDotClass =
    midiStatus === 'connected'
      ? 'bg-emerald-400'
      : midiStatus === 'denied' || midiStatus === 'unsupported'
        ? 'bg-rose-400'
        : midiStatus === 'requesting'
          ? 'bg-amber-400'
          : 'bg-zinc-500';

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#11141a] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Web MIDI Control Group */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0d1015] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300">
            <span className={cn('h-1.5 w-1.5 rounded-full', statusDotClass)} />
            <Usb className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            <span>{t.input.midiStatus[midiStatus]}</span>
          </span>

          {midiStatus === 'idle' || midiStatus === 'denied' ? (
            <button
              type="button"
              onClick={onEnableMidi}
              className="rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-950 transition-colors hover:bg-white active:scale-[0.98]"
            >
              {t.input.midiEnable}
            </button>
          ) : null}

          {midiDevices.length > 0 ? (
            <select
              value={selectedDeviceId}
              onChange={(event) => onSelectDevice(event.target.value)}
              aria-label={t.input.midiLabel}
              className="rounded-lg border border-white/[0.08] bg-[#0d1015] px-2 py-1.5 text-xs text-zinc-200 focus:border-white/[0.2] focus:outline-none"
            >
              <option value="all">{t.input.midiAllDevices}</option>
              {midiDevices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {/* Live Note Telemetry */}
        <div className="flex items-center gap-2 font-mono text-[11px]">
          {lastNote ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0d1015] px-2.5 py-1.5 text-zinc-300">
              <span className="font-semibold text-zinc-100">
                {midiToNoteName(lastNote.note)}
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400">#{lastNote.note}</span>
              <span className="hidden text-zinc-600 sm:inline">·</span>
              <span className="hidden text-zinc-400 sm:inline">
                {midiToFrequency(lastNote.note).toFixed(1)} Hz
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400">
                {t.input.velocityShort} {Math.round(lastNote.velocity * 100)}%
              </span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                {t.input.sourceLabels[lastNote.source]}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Keyboard Settings Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Range */}
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
              {t.input.rangeLabel}
            </span>
            <div className="inline-flex rounded-lg border border-white/[0.07] bg-[#0d1015] p-0.5">
              {KEYBOARD_RANGE_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeRange(id)}
                  className={cn(
                    'rounded-md px-2 py-0.5 font-mono text-[11px] font-medium transition-colors',
                    rangeId === id
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>

          {/* QWERTY Octave Shift */}
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
              {t.input.octaveLabel}
            </span>
            <div className="inline-flex items-center rounded-lg border border-white/[0.07] bg-[#0d1015]">
              <button
                type="button"
                onClick={() => onShiftOctave(-1)}
                disabled={baseOctave <= MIN_BASE_OCTAVE}
                aria-label="Octave down"
                className="px-1.5 py-1 text-zinc-400 transition-colors hover:text-zinc-100 disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="px-1.5 font-mono text-[11px] font-medium text-zinc-200">
                C{baseOctave}
              </span>
              <button
                type="button"
                onClick={() => onShiftOctave(1)}
                disabled={baseOctave >= MAX_BASE_OCTAVE}
                aria-label="Octave up"
                className="px-1.5 py-1 text-zinc-400 transition-colors hover:text-zinc-100 disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Key Labels */}
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
              {t.input.labelsLabel}
            </span>
            <div className="inline-flex rounded-lg border border-white/[0.07] bg-[#0d1015] p-0.5">
              {LABEL_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeLabelMode(mode)}
                  className={cn(
                    'rounded-md px-2 py-0.5 font-mono text-[11px] font-medium transition-colors',
                    labelMode === mode
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {t.input.labelModes[mode]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sustain & Sound Toggles */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSustain}
            className={cn(
              'rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors active:scale-[0.98]',
              sustainActive
                ? 'border-white/[0.25] bg-zinc-100 text-zinc-950'
                : 'border-white/[0.08] bg-[#0d1015] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200',
            )}
          >
            {sustainActive ? t.input.sustainOn : t.input.sustainOff}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors active:scale-[0.98]',
              soundEnabled
                ? 'border-white/[0.08] bg-[#0d1015] text-zinc-200 hover:border-white/[0.16]'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300',
            )}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{soundEnabled ? t.input.soundOn : t.input.soundOff}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
