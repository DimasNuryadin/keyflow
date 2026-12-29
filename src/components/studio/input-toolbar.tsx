'use client';

import { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Music,
  Upload,
  Usb,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { KEYBOARD_RANGE_ORDER, midiToFrequency, midiToNoteName } from '@/lib/music';
import { PIANO_VOICE_PRESETS, type PianoVoiceId } from '@/lib/piano-engine';
import type { SamplerProgress } from '@/lib/salamander-sampler';
import type { CustomSf2Status } from '@/lib/sf2-sampler';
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
  voiceId: PianoVoiceId;
  samplerProgress?: SamplerProgress;
  sf2Status: CustomSf2Status;
  onChangeVoice: (voiceId: PianoVoiceId) => void;
  onUploadSf2: (file: File) => void;
  onSelectSf2Preset: (index: number) => void;
  onClearSf2: () => void;
  rangeId: KeyboardRangeId;
  onChangeRange: (range: KeyboardRangeId) => void;
  baseOctave: number;
  onShiftOctave: (delta: number) => void;
  transposeSemitones: number;
  onChangeTranspose: (semitones: number) => void;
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
 * Clean single-column piano voice, keyboard & Web MIDI settings crafted for the Inspector Drawer.
 */
export function InputToolbar({
  midiStatus,
  midiDevices,
  selectedDeviceId,
  onSelectDevice,
  onEnableMidi,
  voiceId,
  samplerProgress,
  sf2Status,
  onChangeVoice,
  onUploadSf2,
  onSelectSf2Preset,
  onClearSf2,
  rangeId,
  onChangeRange,
  baseOctave,
  onShiftOctave,
  transposeSemitones,
  onChangeTranspose,
  labelMode,
  onChangeLabelMode,
  soundEnabled,
  onToggleSound,
  sustainActive,
  onToggleSustain,
  lastNote,
}: InputToolbarProps) {
  const { locale, t } = useI18n();
  const sf2InputRef = useRef<HTMLInputElement | null>(null);

  const statusDotClass =
    midiStatus === 'connected'
      ? 'bg-emerald-400'
      : midiStatus === 'denied' || midiStatus === 'unsupported'
        ? 'bg-rose-400'
        : midiStatus === 'requesting'
          ? 'bg-amber-400'
          : 'bg-zinc-500';

  return (
    <div className="space-y-5">
      {/* Piano Sound / Instrument Selector */}
      <div className="space-y-2.5">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-[#e8e4dc]">
          <Music className="h-3.5 w-3.5 text-[#858996]" aria-hidden="true" />
          <span>{locale === 'id' ? 'Pilihan suara piano' : 'Piano instrument'}</span>
        </span>
        <div className="space-y-1.5">
          {PIANO_VOICE_PRESETS.map((voice) => {
            const active = voiceId === voice.id;
            return (
              <button
                key={voice.id}
                type="button"
                onClick={() => onChangeVoice(voice.id)}
                className={cn(
                  'flex w-full flex-col items-start rounded-lg px-3 py-2 text-left transition-all active:scale-[0.99]',
                  active
                    ? 'bg-white/[0.1] ring-1 ring-white/[0.22]'
                    : 'bg-[#13151b] hover:bg-white/[0.06]',
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#e8e4dc]">
                    {locale === 'id' ? voice.labelId : voice.labelEn}
                  </span>
                  {voice.isSampled && samplerProgress ? (
                    <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[9px] text-[#e8e4dc]/80">
                      {samplerProgress.status === 'ready'
                        ? 'HD'
                        : samplerProgress.status === 'loading'
                          ? `${Math.round((samplerProgress.loaded / Math.max(1, samplerProgress.total)) * 100)}%`
                          : samplerProgress.status === 'error'
                            ? 'Fallback'
                            : 'Sample'}
                    </span>
                  ) : null}
                </div>
                <span className="mt-0.5 text-[11px] text-[#858996]">
                  {locale === 'id' ? voice.descriptionId : voice.descriptionEn}
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom SoundFont 2 (.sf2) Upload & Preset Picker */}
        <div className="space-y-2 rounded-lg border border-dashed border-white/[0.12] bg-[#101218] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#e8e4dc]">
              {locale === 'id' ? 'SoundFont Kustom (.sf2)' : 'Custom SoundFont (.sf2)'}
            </span>
            {sf2Status.status === 'ready' ? (
              <button
                type="button"
                onClick={onClearSf2}
                title={locale === 'id' ? 'Hapus SoundFont' : 'Remove SoundFont'}
                className="rounded p-1 text-[#858996] hover:bg-white/[0.08] hover:text-[#e8e4dc]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <input
            ref={sf2InputRef}
            type="file"
            accept=".sf2"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUploadSf2(file);
              event.target.value = '';
            }}
          />

          {sf2Status.status === 'ready' ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onChangeVoice('customSf2')}
                className={cn(
                  'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[11px] transition-colors',
                  voiceId === 'customSf2'
                    ? 'bg-white/[0.12] text-[#e8e4dc] ring-1 ring-white/[0.22]'
                    : 'bg-[#171922] text-[#858996] hover:text-[#e8e4dc]',
                )}
              >
                <span className="truncate font-medium">
                  {sf2Status.name ?? sf2Status.fileName}
                </span>
                <span className="ml-2 shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
                  SF2
                </span>
              </button>

              {sf2Status.presets.length > 1 ? (
                <select
                  value={sf2Status.presetIndex}
                  onChange={(event) => {
                    onSelectSf2Preset(Number(event.target.value));
                    if (voiceId !== 'customSf2') onChangeVoice('customSf2');
                  }}
                  aria-label={locale === 'id' ? 'Preset SoundFont' : 'SoundFont preset'}
                  className="w-full rounded-md bg-[#171922] px-2.5 py-1.5 text-[11px] text-[#e8e4dc] focus:outline-none"
                >
                  {sf2Status.presets.map((p) => (
                    <option key={p.index} value={p.index} className="bg-[#0b0c10]">
                      {`${String(p.bank).padStart(3, '0')}:${String(p.program).padStart(3, '0')} · ${p.name}`}
                    </option>
                  ))}
                </select>
              ) : null}

              <button
                type="button"
                onClick={() => sf2InputRef.current?.click()}
                className="w-full rounded-md bg-white/[0.05] px-2.5 py-1.5 text-[11px] text-[#858996] transition-colors hover:bg-white/[0.09] hover:text-[#e8e4dc]"
              >
                {locale === 'id' ? 'Ganti file .sf2' : 'Replace .sf2 file'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={sf2Status.status === 'loading'}
              onClick={() => sf2InputRef.current?.click()}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-white/[0.07] px-3 py-2 text-[11px] font-medium text-[#e8e4dc] transition-colors hover:bg-white/[0.12] disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {sf2Status.status === 'loading'
                  ? locale === 'id'
                    ? 'Memuat SoundFont…'
                    : 'Loading SoundFont…'
                  : locale === 'id'
                    ? 'Upload file .sf2 (Steinway, dll.)'
                    : 'Upload .sf2 file (Steinway, etc.)'}
              </span>
            </button>
          )}

          {sf2Status.status === 'error' && sf2Status.error ? (
            <p className="text-[10px] text-rose-300">{sf2Status.error}</p>
          ) : (
            <p className="text-[10px] text-[#858996]">
              {locale === 'id'
                ? 'Berjalan 100% lokal di browser — atau drop file .sf2 ke layar.'
                : 'Runs 100% locally in your browser — or drop any .sf2 onto the stage.'}
            </p>
          )}
        </div>
      </div>

      {/* Web MIDI */}
      <div className="space-y-2.5 border-t border-white/[0.065] pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs text-[#e8e4dc]">
            <span className={cn('h-2 w-2 rounded-full', statusDotClass)} />
            <Usb className="h-3.5 w-3.5 text-[#858996]" aria-hidden="true" />
            <span>{t.input.midiStatus[midiStatus]}</span>
          </span>
        </div>

        {midiStatus === 'idle' || midiStatus === 'denied' ? (
          <button
            type="button"
            onClick={onEnableMidi}
            className="w-full rounded-lg bg-[#e8e4dc] px-3 py-2 text-xs font-medium text-[#09090b] transition-transform hover:bg-white active:scale-[0.98]"
          >
            {t.input.midiEnable}
          </button>
        ) : null}

        {midiDevices.length > 0 ? (
          <select
            value={selectedDeviceId}
            onChange={(event) => onSelectDevice(event.target.value)}
            aria-label={t.input.midiLabel}
            className="w-full rounded-lg bg-[#13151b] px-3 py-2 text-xs text-[#e8e4dc] focus:outline-none"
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

      {/* Piano Range */}
      <div className="space-y-2 border-t border-white/[0.065] pt-4">
        <span className="block text-xs font-medium text-[#e8e4dc]">
          {t.input.rangeLabel}
        </span>
        <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#13151b] p-1">
          {KEYBOARD_RANGE_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeRange(id)}
              className={cn(
                'rounded-md py-1.5 font-mono text-[11px] font-medium transition-colors',
                rangeId === id
                  ? 'bg-[#e8e4dc] text-[#09090b]'
                  : 'text-[#858996] hover:text-[#e8e4dc]',
              )}
            >
              {id === 'auto' ? 'Auto' : id}
            </button>
          ))}
        </div>
      </div>

      {/* Key Labels */}
      <div className="space-y-2 border-t border-white/[0.065] pt-4">
        <span className="block text-xs font-medium text-[#e8e4dc]">
          {t.input.labelsLabel}
        </span>
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#13151b] p-1">
          {LABEL_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeLabelMode(mode)}
              className={cn(
                'rounded-md py-1.5 text-[11px] font-medium transition-colors',
                labelMode === mode
                  ? 'bg-[#e8e4dc] text-[#09090b]'
                  : 'text-[#858996] hover:text-[#e8e4dc]',
              )}
            >
              {t.input.labelModes[mode]}
            </button>
          ))}
        </div>
      </div>

      {/* QWERTY Octave Shift */}
      <div className="flex items-center justify-between border-t border-white/[0.065] pt-4">
        <span className="text-xs font-medium text-[#e8e4dc]">{t.input.octaveLabel}</span>
        <div className="inline-flex items-center rounded-lg bg-[#13151b]">
          <button
            type="button"
            onClick={() => onShiftOctave(-1)}
            disabled={baseOctave <= MIN_BASE_OCTAVE}
            aria-label="Octave down"
            className="px-2.5 py-1.5 text-[#858996] hover:text-[#e8e4dc] disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="px-2 font-mono text-xs font-medium text-[#e8e4dc]">
            C{baseOctave}
          </span>
          <button
            type="button"
            onClick={() => onShiftOctave(1)}
            disabled={baseOctave >= MAX_BASE_OCTAVE}
            aria-label="Octave up"
            className="px-2.5 py-1.5 text-[#858996] hover:text-[#e8e4dc] disabled:opacity-35"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Song Transpose (-12 to +12 semitones) */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#e8e4dc]">
          {locale === 'id' ? 'Transpose nada dasar' : 'Song transpose'}
        </span>
        <div className="inline-flex items-center rounded-lg bg-[#13151b]">
          <button
            type="button"
            onClick={() => onChangeTranspose(transposeSemitones - 1)}
            disabled={transposeSemitones <= -12}
            aria-label="Transpose down"
            className="px-2.5 py-1.5 text-[#858996] hover:text-[#e8e4dc] disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onChangeTranspose(0)}
            title={locale === 'id' ? 'Reset ke 0' : 'Reset to 0'}
            className="min-w-[44px] px-1 font-mono text-xs font-medium text-[#e8e4dc] hover:text-white"
          >
            {transposeSemitones > 0 ? `+${transposeSemitones}` : transposeSemitones}
          </button>
          <button
            type="button"
            onClick={() => onChangeTranspose(transposeSemitones + 1)}
            disabled={transposeSemitones >= 12}
            aria-label="Transpose up"
            className="px-2.5 py-1.5 text-[#858996] hover:text-[#e8e4dc] disabled:opacity-35"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Sustain & Audio */}
      <div className="grid grid-cols-2 gap-2 border-t border-white/[0.065] pt-4">
        <button
          type="button"
          onClick={onToggleSustain}
          className={cn(
            'rounded-lg px-3 py-2 text-xs font-medium transition-colors active:scale-[0.98]',
            sustainActive
              ? 'bg-[#e8e4dc] text-[#09090b]'
              : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
          )}
        >
          {sustainActive ? t.input.sustainOn : t.input.sustainOff}
        </button>

        <button
          type="button"
          onClick={onToggleSound}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors active:scale-[0.98]',
            soundEnabled
              ? 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]'
              : 'bg-rose-500/15 text-rose-300',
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

      {/* Live Telemetry */}
      {lastNote ? (
        <div className="rounded-lg bg-[#13151b] p-3 font-mono text-[11px] text-[#858996]">
          <div className="flex items-center justify-between text-[#e8e4dc]">
            <span className="text-sm font-semibold">{midiToNoteName(lastNote.note)}</span>
            <span>{midiToFrequency(lastNote.note).toFixed(1)} Hz</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>
              MIDI #{lastNote.note} · {t.input.velocityShort}{' '}
              {Math.round(lastNote.velocity * 100)}%
            </span>
            <span>{t.input.sourceLabels[lastNote.source]}</span>
          </div>
        </div>
      ) : null}

      <p className="text-[11px] text-[#858996]">{t.input.shortcutTip}</p>
    </div>
  );
}
