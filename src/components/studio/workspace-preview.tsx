'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { InputToolbar } from '@/components/studio/input-toolbar';
import { PianoKeyboard } from '@/components/studio/piano-keyboard';
import { SongLibrary } from '@/components/studio/song-library';
import { ThemeSelector } from '@/components/studio/theme-selector';
import { TransportBar } from '@/components/studio/transport-bar';
import { useMidiPlayer } from '@/hooks/use-midi-player';
import { usePianoInput } from '@/hooks/use-piano-input';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import {
  KEYBOARD_RANGE_PRESETS,
  buildPianoKeys,
  isBlackKey,
  midiToNoteName,
} from '@/lib/music';
import { useTheme } from '@/themes/provider';
import type { ActiveNoteState, KeyLabelMode, KeyboardRangeId } from '@/types/midi';

const LOOKAHEAD_SECONDS = 2.6;

const ROADMAP_ITEMS = [
  { key: 's0', done: true },
  { key: 's1', done: true },
  { key: 's2', done: true },
  { key: 's3', done: true },
  { key: 's4', done: false },
  { key: 's5', done: false },
  { key: 's6', done: false },
  { key: 's7', done: false },
] as const;

/**
 * Keyflow studio workspace integrating MIDI song library, transport controls,
 * falling-note preview stage, interactive piano, elemental themes, and roadmap.
 */
export function WorkspacePreview() {
  const { t } = useI18n();
  const { settings, activePreset, activeAccentColor } = useTheme();
  const input = usePianoInput();
  const player = useMidiPlayer();

  const [rangeId, setRangeId] = useState<KeyboardRangeId>('61');
  const [labelMode, setLabelMode] = useState<KeyLabelMode>('cOnly');

  const themeCopy = t.themes[settings.themeId];
  const rangePreset = KEYBOARD_RANGE_PRESETS[rangeId];

  // Precompute horizontal key positions once per range change.
  const keyLayout = useMemo(() => {
    const built = buildPianoKeys(rangePreset.startNote, rangePreset.endNote);
    const positionByNote = new Map<number, { centerPct: number; widthPct: number }>();

    for (const k of built.keys) {
      if (k.isBlack) {
        positionByNote.set(k.note, {
          centerPct: ((k.whiteIndex + 1) / built.whiteKeyCount) * 100,
          widthPct: (0.58 / built.whiteKeyCount) * 100,
        });
      } else {
        positionByNote.set(k.note, {
          centerPct: ((k.whiteIndex + 0.5) / built.whiteKeyCount) * 100,
          widthPct: (0.86 / built.whiteKeyCount) * 100,
        });
      }
    }

    return { whiteKeyCount: built.whiteKeyCount, positionByNote };
  }, [rangePreset.startNote, rangePreset.endNote]);

  // Merge user-played notes and MIDI playback notes onto the keyboard & stage.
  const combinedActiveNotes = useMemo(() => {
    const merged = new Map<number, ActiveNoteState>(player.activeSongNotes);
    for (const [note, entry] of input.activeNotes) {
      merged.set(note, entry);
    }
    return merged;
  }, [input.activeNotes, player.activeSongNotes]);

  const activeNoteEntries = useMemo(
    () => Array.from(combinedActiveNotes.values()).sort((a, b) => a.note - b.note),
    [combinedActiveNotes],
  );

  // Window of upcoming & currently held notes for smooth falling-bar preview.
  const visibleFallingNotes = useMemo(() => {
    const windowStart = player.currentTime;
    const windowEnd = windowStart + LOOKAHEAD_SECONDS;
    const items = [];

    for (const n of player.song.notes) {
      if (n.startTime > windowEnd) break;
      if (n.startTime + n.duration < windowStart) continue;
      if (player.mutedTracks.has(n.trackIndex) || player.mutedHands.has(n.hand)) continue;

      const pos = keyLayout.positionByNote.get(n.note);
      if (!pos) continue;

      const bottomPct = Math.max(
        0,
        ((n.startTime - windowStart) / LOOKAHEAD_SECONDS) * 100,
      );
      const topTime = Math.min(windowEnd, n.startTime + n.duration);
      const effectiveStart = Math.max(windowStart, n.startTime);
      const heightPct = Math.max(
        1.8,
        ((topTime - effectiveStart) / LOOKAHEAD_SECONDS) * 100,
      );
      const isActive =
        n.startTime <= windowStart && n.startTime + n.duration >= windowStart;

      items.push({
        note: n.note,
        startTime: n.startTime,
        velocity: n.velocity,
        hand: n.hand,
        black: isBlackKey(n.note),
        centerPct: pos.centerPct,
        widthPct: pos.widthPct,
        bottomPct,
        heightPct,
        isActive,
      });
    }

    return items;
  }, [
    keyLayout.positionByNote,
    player.currentTime,
    player.mutedHands,
    player.mutedTracks,
    player.song.notes,
  ]);

  const getNoteColor = (note: number, velocity: number, hand?: string) => {
    if (settings.colorMode === 'handSplit') {
      const isLeft = hand === 'left' || (!hand && note < 60);
      return isLeft ? settings.leftHandColor : settings.rightHandColor;
    }
    if (settings.colorMode === 'velocity') {
      return velocity > 0.75 ? activePreset.secondaryColor : activeAccentColor;
    }
    return activeAccentColor;
  };

  const sustainVisible = input.sustainActive || player.songSustainActive;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1.5">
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

      {/* Transport Bar */}
      <TransportBar
        songTitle={player.song.title}
        status={player.status}
        currentTime={player.currentTime}
        duration={player.song.duration}
        playbackRate={player.playbackRate}
        reverbMix={player.reverbMix}
        onTogglePlay={player.togglePlay}
        onStop={player.stop}
        onSeek={player.seek}
        onChangeRate={player.setPlaybackRate}
        onChangeReverb={player.setReverbMix}
      />

      {/* Visualizer Stage + Interactive Piano Dock */}
      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#07080a]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#11141a]/80 px-4 py-2">
          <span className="font-mono text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
            {t.studio.stageLabel}
          </span>
          <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-500">
            {activeNoteEntries.length > 0 ? (
              <span className="text-zinc-300">
                {t.studio.stageActiveNotes}:{' '}
                {activeNoteEntries
                  .slice(0, 6)
                  .map((e) => midiToNoteName(e.note))
                  .join(' ')}
              </span>
            ) : null}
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

        {/* Falling MIDI Notes Stage */}
        <div className="relative h-64 overflow-hidden bg-[#050608] sm:h-72">
          {/* Subtle octave grid lines */}
          <div
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px)',
              backgroundSize: `${(7 / Math.max(1, keyLayout.whiteKeyCount)) * 100}% 100%`,
            }}
            aria-hidden="true"
          />

          {/* Falling note bars */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {visibleFallingNotes.map((item, idx) => {
              const color = getNoteColor(item.note, item.velocity, item.hand);
              return (
                <div
                  key={`${item.note}-${item.startTime}-${idx}`}
                  className="absolute -translate-x-1/2 rounded-[4px] border border-white/25"
                  style={{
                    left: `${item.centerPct}%`,
                    width: `${item.widthPct}%`,
                    bottom: `${item.bottomPct}%`,
                    height: `${item.heightPct}%`,
                    background: item.isActive
                      ? `linear-gradient(to top, #ffffffcc, ${color}ee 35%, ${color}aa)`
                      : `linear-gradient(to top, ${color}dd, ${color}66)`,
                    boxShadow: activePreset.hasParticles
                      ? item.isActive
                        ? `0 0 22px ${color}`
                        : `0 0 12px ${color}66`
                      : 'none',
                    opacity: item.black ? 0.92 : 1,
                    zIndex: item.black ? 2 : 1,
                  }}
                />
              );
            })}
          </div>

          {/* Ambient glow bursts at hit-line for active notes */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16">
            {activePreset.hasParticles
              ? activeNoteEntries.map((entry) => {
                  const pos = keyLayout.positionByNote.get(entry.note);
                  if (!pos) return null;
                  const color = getNoteColor(entry.note, entry.velocity, entry.hand);
                  return (
                    <span
                      key={entry.note}
                      className="absolute bottom-0 h-14 w-14 -translate-x-1/2 rounded-full blur-xl"
                      style={{
                        left: `${pos.centerPct}%`,
                        backgroundColor: color,
                        opacity: 0.35 + entry.velocity * 0.45,
                      }}
                    />
                  );
                })
              : null}
          </div>

          {/* Sustain pedal aura ribbon */}
          {sustainVisible ? (
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-10 transition-opacity duration-150"
              style={{
                background: `linear-gradient(to top, ${activeAccentColor}33, transparent)`,
              }}
              aria-hidden="true"
            />
          ) : null}

          {/* Idle overlay tip */}
          {player.status === 'idle' && activeNoteEntries.length === 0 ? (
            <div className="pointer-events-none relative flex h-full items-center justify-center px-6">
              <span className="rounded-md border border-white/[0.08] bg-[#090b0e]/85 px-3 py-1.5 font-mono text-[11px] text-zinc-400 backdrop-blur-sm">
                {t.studio.stageIdleHint}
              </span>
            </div>
          ) : null}

          {/* Elemental Hit-Line */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[2px] transition-all duration-300"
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
            activeNotes={combinedActiveNotes}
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

      {/* Song Library & Importer */}
      <SongLibrary
        demoSongs={player.demoSongs}
        activeSong={player.song}
        mutedTracks={player.mutedTracks}
        mutedHands={player.mutedHands}
        importError={player.importError}
        onSelectDemo={player.loadDemoSong}
        onImportFile={player.importMidiFile}
        onToggleTrackMute={player.toggleTrackMute}
        onToggleHandMute={player.toggleHandMute}
      />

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
