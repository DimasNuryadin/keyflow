'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Circle, FileMusic, Square, Video } from 'lucide-react';
import { InputToolbar } from '@/components/studio/input-toolbar';
import { LearningPanel } from '@/components/studio/learning-panel';
import { PianoKeyboard } from '@/components/studio/piano-keyboard';
import { PracticeBar } from '@/components/studio/practice-bar';
import { SheetMusicView } from '@/components/studio/sheet-music-view';
import { SongLibrary } from '@/components/studio/song-library';
import { ThemeSelector } from '@/components/studio/theme-selector';
import { TransportBar } from '@/components/studio/transport-bar';
import { VisualizerCanvas } from '@/components/studio/visualizer-canvas';
import { useMidiPlayer } from '@/hooks/use-midi-player';
import { usePianoInput } from '@/hooks/use-piano-input';
import { useVideoExport } from '@/hooks/use-video-export';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { KEYBOARD_RANGE_PRESETS, formatTime, midiToNoteName } from '@/lib/music';
import { useTheme } from '@/themes/provider';
import type { ActiveNoteState, KeyLabelMode, KeyboardRangeId } from '@/types/midi';

const ROADMAP_ITEMS = [
  { key: 's0', done: true },
  { key: 's1', done: true },
  { key: 's2', done: true },
  { key: 's3', done: true },
  { key: 's4', done: true },
  { key: 's5', done: true },
  { key: 's6', done: true },
  { key: 's7', done: true },
] as const;

/**
 * Full Keyflow studio workspace integrating MIDI transport, practice tools,
 * optional Grand Staff notation sync, high-FPS elemental visualizer, WebM
 * export, interactive piano, music theory panel, and elemental themes.
 */
export function WorkspacePreview() {
  const { t } = useI18n();
  const { settings, activePreset, activeAccentColor } = useTheme();
  const player = useMidiPlayer();
  const input = usePianoInput({ onUserNoteOn: player.notifyUserNoteOn });
  const videoExport = useVideoExport();

  const [rangeId, setRangeId] = useState<KeyboardRangeId>('61');
  const [labelMode, setLabelMode] = useState<KeyLabelMode>('cOnly');
  const [showSheetMusic, setShowSheetMusic] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    canvasRef.current = canvas;
  }, []);

  const themeCopy = t.themes[settings.themeId];
  const rangePreset = KEYBOARD_RANGE_PRESETS[rangeId];

  // Merge user-played notes and MIDI playback notes onto the keyboard & visualizer.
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

  const sustainVisible = input.sustainActive || player.songSustainActive;

  const frameState = useMemo(
    () => ({
      song: player.song,
      currentTime: player.currentTime,
      isPlaying: player.status === 'playing',
      startNote: rangePreset.startNote,
      endNote: rangePreset.endNote,
      mutedTracks: player.mutedTracks,
      mutedHands: player.mutedHands,
      activeNotes: combinedActiveNotes,
      sustainActive: sustainVisible,
      themeId: settings.themeId,
      preset: activePreset,
      colorMode: settings.colorMode,
      primaryColor: activeAccentColor,
      leftHandColor: settings.leftHandColor,
      rightHandColor: settings.rightHandColor,
      fxIntensity: settings.fxIntensity,
      lookaheadSeconds: settings.lookaheadSeconds,
      showNoteLabelsOnBars: settings.showNoteLabelsOnBars,
    }),
    [
      activeAccentColor,
      activePreset,
      combinedActiveNotes,
      player.currentTime,
      player.mutedHands,
      player.mutedTracks,
      player.song,
      player.status,
      rangePreset.endNote,
      rangePreset.startNote,
      settings.colorMode,
      settings.fxIntensity,
      settings.leftHandColor,
      settings.lookaheadSeconds,
      settings.rightHandColor,
      settings.showNoteLabelsOnBars,
      settings.themeId,
      sustainVisible,
    ],
  );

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
        loopEnabled={player.loopEnabled}
        loopStart={player.loopStart}
        loopEnd={player.loopEnd}
        onTogglePlay={player.togglePlay}
        onStop={player.stop}
        onSeek={player.seek}
        onChangeRate={player.setPlaybackRate}
        onChangeReverb={player.setReverbMix}
      />

      {/* Practice Controls (Wait Mode, A-B Loop, Tempo Ramp, Metronome) */}
      <PracticeBar
        waitModeEnabled={player.waitModeEnabled}
        waitingNotes={player.waitingNotes}
        onToggleWaitMode={player.toggleWaitMode}
        loopEnabled={player.loopEnabled}
        loopStart={player.loopStart}
        loopEnd={player.loopEnd}
        onSetLoopA={player.setLoopPointA}
        onSetLoopB={player.setLoopPointB}
        onToggleLoop={player.toggleLoop}
        onClearLoop={player.clearLoop}
        autoRampEnabled={player.autoRampEnabled}
        rampStep={player.rampStep}
        loopPassCount={player.loopPassCount}
        onToggleAutoRamp={player.toggleAutoRamp}
        onChangeRampStep={player.setRampStep}
        metronomeEnabled={player.metronomeEnabled}
        currentBeat={player.currentBeat}
        beatsPerBar={player.song.timeSignature[0]}
        onToggleMetronome={player.toggleMetronome}
        accuracyPct={player.accuracyPct}
        hitCount={player.hitCount}
        lastJudgment={player.lastJudgment}
        onResetStats={player.resetPracticeStats}
      />

      {/* Synchronized Grand Staff Sheet Music (Split View) */}
      {showSheetMusic ? (
        <SheetMusicView
          song={player.song}
          currentTime={player.currentTime}
          measureDuration={player.measureDuration}
          mutedTracks={player.mutedTracks}
          mutedHands={player.mutedHands}
          leftHandColor={settings.leftHandColor}
          rightHandColor={settings.rightHandColor}
          accentColor={activeAccentColor}
          colorMode={settings.colorMode}
          onSeek={player.seek}
        />
      ) : null}

      {/* Visualizer Stage + Interactive Piano Dock */}
      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#07080a]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#11141a]/80 px-4 py-2">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
              {t.studio.stageLabel}
            </span>

            <button
              type="button"
              onClick={() => setShowSheetMusic((prev) => !prev)}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium transition-colors',
                showSheetMusic
                  ? 'border-white/[0.18] bg-[#181c24] text-zinc-100'
                  : 'border-white/[0.07] bg-[#0d1015] text-zinc-400 hover:text-zinc-200',
              )}
            >
              <FileMusic className="h-3 w-3" aria-hidden="true" />
              <span>{t.notation.toggleButton}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (videoExport.isRecording) {
                  videoExport.stopRecording();
                } else {
                  videoExport.startRecording(canvasRef.current, player.song.title);
                }
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium transition-colors',
                videoExport.isRecording
                  ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                  : 'border-white/[0.07] bg-[#0d1015] text-zinc-400 hover:border-white/[0.18] hover:text-zinc-200',
              )}
            >
              {videoExport.isRecording ? (
                <>
                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  <span>
                    {t.notation.stopExport} · {formatTime(videoExport.recordingSeconds)}
                  </span>
                </>
              ) : (
                <>
                  <Video className="h-3 w-3" aria-hidden="true" />
                  <span>{t.notation.exportVideo}</span>
                </>
              )}
            </button>
          </div>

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

        {videoExport.exportError ? (
          <div className="border-b border-rose-500/20 bg-rose-500/10 px-4 py-1.5 text-[11px] text-rose-300">
            {videoExport.exportError}
          </div>
        ) : null}

        <VisualizerCanvas
          frameState={frameState}
          onCanvasReady={handleCanvasReady}
          idleOverlay={
            player.status === 'idle' && activeNoteEntries.length === 0 ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
                <span className="rounded-md border border-white/[0.08] bg-[#090b0e]/85 px-3 py-1.5 font-mono text-[11px] text-zinc-400 backdrop-blur-sm">
                  {t.studio.stageIdleHint}
                </span>
              </div>
            ) : null
          }
        />

        {/* Interactive Piano Keyboard */}
        <div className="bg-[#090b0e] px-2 pt-0 pb-2">
          <PianoKeyboard
            startNote={rangePreset.startNote}
            endNote={rangePreset.endNote}
            activeNotes={combinedActiveNotes}
            targetNotes={player.waitingNotes}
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

      {/* Music Learning & Practice Analytics */}
      <LearningPanel
        song={player.song}
        activeNotes={activeNoteEntries.map((entry) => entry.note)}
        measureDuration={player.measureDuration}
        analytics={player.analytics}
        onSeekToMeasure={player.seekToMeasure}
        onResetAnalytics={player.resetSongAnalytics}
      />

      {/* Theme & Elemental FX Controls */}
      <ThemeSelector />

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
