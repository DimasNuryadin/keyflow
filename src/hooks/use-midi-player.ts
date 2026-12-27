'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearSongAnalytics,
  createEmptySongAnalytics,
  loadSongAnalytics,
  saveSongAnalytics,
  type SongAnalytics,
} from '@/lib/analytics-store';
import { getDemoSongs } from '@/lib/demo-songs';
import { parseMidiFile } from '@/lib/midi-parser';
import {
  PIANO_VOICE_PRESETS,
  getPianoAudioEngine,
  type PianoVoiceId,
} from '@/lib/piano-engine';
import type {
  ActiveNoteState,
  HandAssignment,
  MidiSong,
  PlaybackStatus,
} from '@/types/midi';

export type TimingJudgment = 'perfect' | 'early' | 'late';

const CHORD_GROUP_EPSILON = 0.045;
const JUDGMENT_WINDOW = 0.24;
const PERFECT_WINDOW = 0.085;

/**
 * Computes whether the sustain pedal (CC64) is active at a given timestamp.
 */
function isSustainAt(song: MidiSong, time: number): boolean {
  let active = false;
  for (const event of song.sustainEvents) {
    if (event.time > time) break;
    active = event.active;
  }
  return active;
}

/**
 * Drives accurate MIDI file playback with Stage 5 practice tools:
 * Wait Mode, A-B Smart Loop, Auto-Tempo Ramp, Metronome, and timing judgment.
 */
export function useMidiPlayer() {
  const demoSongs = useMemo(() => getDemoSongs(), []);
  const [song, setSong] = useState<MidiSong>(() => demoSongs[0]!);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [reverbMix, setReverbMixState] = useState(0.28);
  const [voiceId, setVoiceIdState] = useState<PianoVoiceId>('concertGrand');
  const [mutedTracks, setMutedTracks] = useState<Set<number>>(() => new Set());
  const [mutedHands, setMutedHands] = useState<Set<HandAssignment>>(() => new Set());
  const [importError, setImportError] = useState<string | null>(null);

  // Stage 5 Practice States
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);
  const [autoRampEnabled, setAutoRampEnabled] = useState(false);
  const [rampStep, setRampStep] = useState(0.05);
  const [loopPassCount, setLoopPassCount] = useState(0);
  const [waitModeEnabled, setWaitModeEnabled] = useState(false);
  const [waitingNotes, setWaitingNotes] = useState<Set<number>>(() => new Set());
  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(1);
  const [hitCount, setHitCount] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [lastJudgment, setLastJudgment] = useState<TimingJudgment | null>(null);
  const [analytics, setAnalytics] = useState<SongAnalytics>(() =>
    createEmptySongAnalytics(),
  );

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const timeRef = useRef<number>(0);
  const nextNoteIdxRef = useRef<number>(0);
  const lastBeatIndexRef = useRef<number>(-1);
  const songRef = useRef<MidiSong>(song);
  const rateRef = useRef<number>(playbackRate);
  const mutedTracksRef = useRef<Set<number>>(mutedTracks);
  const mutedHandsRef = useRef<Set<HandAssignment>>(mutedHands);
  const loopEnabledRef = useRef(false);
  const loopStartRef = useRef<number | null>(null);
  const loopEndRef = useRef<number | null>(null);
  const autoRampRef = useRef(false);
  const rampStepRef = useRef(0.05);
  const waitModeRef = useRef(false);
  const waitingNotesRef = useRef<Set<number>>(new Set());
  const metronomeRef = useRef(false);
  const statusRef = useRef<PlaybackStatus>('idle');

  useEffect(() => {
    // Load persisted per-measure heatmap stats after mount (SSR-safe).
    const id = window.setTimeout(() => {
      setAnalytics(loadSongAnalytics(song.id));
    }, 0);
    return () => window.clearTimeout(id);
  }, [song.id]);

  const measureDuration = useMemo(() => {
    const beatSec = 60 / Math.max(20, song.bpm);
    return beatSec * Math.max(1, song.timeSignature[0]);
  }, [song.bpm, song.timeSignature]);

  const recordMeasureOutcome = useCallback((isHit: boolean) => {
    const activeSong = songRef.current;
    const beatSec = 60 / Math.max(20, activeSong.bpm);
    const barSec = beatSec * Math.max(1, activeSong.timeSignature[0]);
    const measureIndex = Math.max(0, Math.floor(timeRef.current / barSec));

    setAnalytics((prev) => {
      const prevBar = prev.measures[measureIndex] ?? { hits: 0, misses: 0 };
      const nextBar = {
        hits: prevBar.hits + (isHit ? 1 : 0),
        misses: prevBar.misses + (isHit ? 0 : 1),
      };
      const totalHits = prev.totalHits + (isHit ? 1 : 0);
      const totalMisses = prev.totalMisses + (isHit ? 0 : 1);
      const totalAttempts = totalHits + totalMisses;
      const accuracy =
        totalAttempts > 0 ? Math.round((totalHits / totalAttempts) * 100) : null;
      const next: SongAnalytics = {
        measures: { ...prev.measures, [measureIndex]: nextBar },
        totalHits,
        totalMisses,
        bestAccuracy:
          accuracy === null
            ? prev.bestAccuracy
            : Math.max(prev.bestAccuracy ?? 0, accuracy),
      };
      saveSongAnalytics(activeSong.id, next);
      return next;
    });
  }, []);

  useEffect(() => {
    songRef.current = song;
  }, [song]);
  useEffect(() => {
    rateRef.current = playbackRate;
  }, [playbackRate]);
  useEffect(() => {
    mutedTracksRef.current = mutedTracks;
  }, [mutedTracks]);
  useEffect(() => {
    mutedHandsRef.current = mutedHands;
  }, [mutedHands]);
  useEffect(() => {
    loopEnabledRef.current = loopEnabled;
  }, [loopEnabled]);
  useEffect(() => {
    loopStartRef.current = loopStart;
  }, [loopStart]);
  useEffect(() => {
    loopEndRef.current = loopEnd;
  }, [loopEnd]);
  useEffect(() => {
    autoRampRef.current = autoRampEnabled;
  }, [autoRampEnabled]);
  useEffect(() => {
    rampStepRef.current = rampStep;
  }, [rampStep]);
  useEffect(() => {
    waitModeRef.current = waitModeEnabled;
  }, [waitModeEnabled]);
  useEffect(() => {
    metronomeRef.current = metronomeEnabled;
  }, [metronomeEnabled]);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const syncNextNotePointer = useCallback((targetSong: MidiSong, targetTime: number) => {
    let idx = 0;
    while (idx < targetSong.notes.length) {
      const note = targetSong.notes[idx];
      if (!note || note.startTime >= targetTime) break;
      idx += 1;
    }
    nextNoteIdxRef.current = idx;
  }, []);

  const isNotePlayable = useCallback(
    (trackIndex: number, hand: HandAssignment) =>
      !mutedTracksRef.current.has(trackIndex) && !mutedHandsRef.current.has(hand),
    [],
  );

  const runLoop = useCallback(() => {
    const step = (now: number) => {
      const deltaSeconds = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const activeSong = songRef.current;
      const effectiveStart = loopStartRef.current ?? 0;
      const effectiveEnd = loopEndRef.current ?? activeSong.duration;
      const nextTime = timeRef.current + deltaSeconds * rateRef.current;

      // Metronome pulse synced to song BPM & time signature
      const beatSeconds = 60 / Math.max(20, activeSong.bpm);
      const beatIndex = Math.floor(nextTime / beatSeconds);
      if (beatIndex !== lastBeatIndexRef.current && nextTime >= 0) {
        lastBeatIndexRef.current = beatIndex;
        const beatsPerBar = Math.max(1, activeSong.timeSignature[0]);
        const beatInBar = (beatIndex % beatsPerBar) + 1;
        setCurrentBeat(beatInBar);
        if (metronomeRef.current) {
          getPianoAudioEngine().playMetronomeClick(beatInBar === 1);
        }
      }

      // Wait Mode: freeze right on the next unplayed chord/note cluster
      if (waitModeRef.current) {
        while (nextNoteIdxRef.current < activeSong.notes.length) {
          const candidate = activeSong.notes[nextNoteIdxRef.current];
          if (!candidate) break;
          if (!isNotePlayable(candidate.trackIndex, candidate.hand)) {
            nextNoteIdxRef.current += 1;
            continue;
          }
          if (candidate.startTime > nextTime) break;

          // Collect all simultaneous playable notes at this arrival time
          const targetTime = candidate.startTime;
          const chordTargets = new Set<number>();
          let scan = nextNoteIdxRef.current;
          while (scan < activeSong.notes.length) {
            const sibling = activeSong.notes[scan];
            if (!sibling || sibling.startTime - targetTime > CHORD_GROUP_EPSILON) break;
            if (isNotePlayable(sibling.trackIndex, sibling.hand)) {
              chordTargets.add(sibling.note);
            }
            scan += 1;
          }

          if (chordTargets.size > 0) {
            nextNoteIdxRef.current = scan;
            timeRef.current = targetTime;
            waitingNotesRef.current = chordTargets;
            setWaitingNotes(new Set(chordTargets));
            setCurrentTime(targetTime);
            setStatus('waiting');
            statusRef.current = 'waiting';
            rafRef.current = null;
            return;
          }

          nextNoteIdxRef.current = scan;
        }
      } else {
        // Normal playback: trigger audio for notes crossing frame window
        const engine = getPianoAudioEngine();
        while (nextNoteIdxRef.current < activeSong.notes.length) {
          const note = activeSong.notes[nextNoteIdxRef.current];
          if (!note || note.startTime > nextTime) break;

          nextNoteIdxRef.current += 1;
          if (isNotePlayable(note.trackIndex, note.hand)) {
            const sustainHeld = isSustainAt(activeSong, note.startTime);
            const effectiveDuration =
              (note.duration + (sustainHeld ? 0.85 : 0)) /
              Math.max(0.25, rateRef.current);
            engine.playNote(note.note, note.velocity, effectiveDuration);
          }
        }
      }

      // Check A-B Smart Loop wrap + optional Auto-Tempo Ramp
      if (
        loopEnabledRef.current &&
        effectiveEnd > effectiveStart &&
        nextTime >= effectiveEnd
      ) {
        timeRef.current = effectiveStart;
        lastBeatIndexRef.current = -1;
        syncNextNotePointer(activeSong, effectiveStart);
        setLoopPassCount((prev) => prev + 1);
        setCurrentTime(effectiveStart);

        if (autoRampRef.current && rateRef.current < 1) {
          const ramped = Math.min(
            1,
            Math.round((rateRef.current + rampStepRef.current) * 100) / 100,
          );
          rateRef.current = ramped;
          setPlaybackRateState(ramped);
        }

        rafRef.current = requestAnimationFrame(step);
        return;
      }

      if (nextTime >= activeSong.duration + 0.4) {
        timeRef.current = activeSong.duration;
        setCurrentTime(activeSong.duration);
        setStatus('paused');
        statusRef.current = 'paused';
        rafRef.current = null;
        return;
      }

      timeRef.current = nextTime;
      setCurrentTime(nextTime);
      rafRef.current = requestAnimationFrame(step);
    };

    lastFrameRef.current = performance.now();
    rafRef.current = requestAnimationFrame(step);
  }, [isNotePlayable, syncNextNotePointer]);

  useEffect(() => {
    return () => {
      stopLoop();
    };
  }, [stopLoop]);

  const play = useCallback(() => {
    const activeSong = songRef.current;
    if (timeRef.current >= activeSong.duration) {
      timeRef.current = loopEnabledRef.current ? (loopStartRef.current ?? 0) : 0;
      setCurrentTime(timeRef.current);
      syncNextNotePointer(activeSong, timeRef.current);
    }
    waitingNotesRef.current.clear();
    setWaitingNotes(new Set());
    stopLoop();
    lastBeatIndexRef.current = -1;
    setStatus('playing');
    statusRef.current = 'playing';
    runLoop();
  }, [runLoop, stopLoop, syncNextNotePointer]);

  const pause = useCallback(() => {
    stopLoop();
    waitingNotesRef.current.clear();
    setWaitingNotes(new Set());
    setStatus('paused');
    statusRef.current = 'paused';
  }, [stopLoop]);

  const togglePlay = useCallback(() => {
    if (status === 'playing' || status === 'waiting') {
      pause();
    } else {
      play();
    }
  }, [pause, play, status]);

  const stop = useCallback(() => {
    stopLoop();
    const startAt = loopEnabledRef.current ? (loopStartRef.current ?? 0) : 0;
    timeRef.current = startAt;
    lastBeatIndexRef.current = -1;
    waitingNotesRef.current.clear();
    setWaitingNotes(new Set());
    syncNextNotePointer(songRef.current, startAt);
    setCurrentTime(startAt);
    setCurrentBeat(1);
    setStatus('idle');
    statusRef.current = 'idle';
    getPianoAudioEngine().stopAll();
  }, [stopLoop, syncNextNotePointer]);

  const seek = useCallback(
    (targetTime: number) => {
      const clamped = Math.max(0, Math.min(songRef.current.duration, targetTime));
      timeRef.current = clamped;
      lastBeatIndexRef.current = -1;
      waitingNotesRef.current.clear();
      setWaitingNotes(new Set());
      syncNextNotePointer(songRef.current, clamped);
      setCurrentTime(clamped);
    },
    [syncNextNotePointer],
  );

  /**
   * Evaluates a user-pressed key (from Web MIDI, QWERTY, or pointer) against
   * Wait Mode target notes and timing windows.
   */
  const notifyUserNoteOn = useCallback(
    (note: number) => {
      // Wait Mode resolution
      if (statusRef.current === 'waiting' && waitingNotesRef.current.size > 0) {
        setAttemptCount((prev) => prev + 1);
        if (waitingNotesRef.current.has(note)) {
          const next = new Set(waitingNotesRef.current);
          next.delete(note);
          waitingNotesRef.current = next;
          setWaitingNotes(next);
          setHitCount((prev) => prev + 1);
          setLastJudgment('perfect');
          recordMeasureOutcome(true);

          if (next.size === 0) {
            setStatus('playing');
            statusRef.current = 'playing';
            runLoop();
          }
        } else {
          setLastJudgment('late');
          recordMeasureOutcome(false);
        }
        return;
      }

      // Live play-along timing judgment during normal playback
      if (statusRef.current !== 'playing') return;
      const nowTime = timeRef.current;
      let bestDelta = Number.POSITIVE_INFINITY;

      for (const candidate of songRef.current.notes) {
        if (candidate.startTime > nowTime + JUDGMENT_WINDOW) break;
        if (candidate.startTime < nowTime - JUDGMENT_WINDOW) continue;
        if (candidate.note !== note) continue;
        if (!isNotePlayable(candidate.trackIndex, candidate.hand)) continue;

        const delta = nowTime - candidate.startTime;
        if (Math.abs(delta) < Math.abs(bestDelta)) {
          bestDelta = delta;
        }
      }

      if (Number.isFinite(bestDelta)) {
        setAttemptCount((prev) => prev + 1);
        setHitCount((prev) => prev + 1);
        recordMeasureOutcome(true);
        if (Math.abs(bestDelta) <= PERFECT_WINDOW) {
          setLastJudgment('perfect');
        } else {
          setLastJudgment(bestDelta < 0 ? 'early' : 'late');
        }
      }
    },
    [isNotePlayable, recordMeasureOutcome, runLoop],
  );

  const loadSong = useCallback(
    (nextSong: MidiSong) => {
      stopLoop();
      songRef.current = nextSong;
      timeRef.current = 0;
      nextNoteIdxRef.current = 0;
      lastBeatIndexRef.current = -1;
      waitingNotesRef.current.clear();
      setSong(nextSong);
      setCurrentTime(0);
      setStatus('idle');
      statusRef.current = 'idle';
      setMutedTracks(new Set());
      setMutedHands(new Set());
      setWaitingNotes(new Set());
      setLoopStart(null);
      setLoopEnd(null);
      setLoopEnabled(false);
      setLoopPassCount(0);
      setHitCount(0);
      setAttemptCount(0);
      setLastJudgment(null);
      setImportError(null);
      getPianoAudioEngine().stopAll();
    },
    [stopLoop],
  );

  const loadDemoSong = useCallback(
    (demoId: string) => {
      const match = demoSongs.find((item) => item.id === demoId);
      if (match) loadSong(match);
    },
    [demoSongs, loadSong],
  );

  const importMidiFile = useCallback(
    async (file: File) => {
      setImportError(null);
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.mid') && !lower.endsWith('.midi')) {
        setImportError('Please choose a .mid or .midi file.');
        return;
      }

      try {
        const buffer = await file.arrayBuffer();
        const parsed = parseMidiFile(buffer, file.name);
        loadSong(parsed);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to parse MIDI file.';
        setImportError(message);
      }
    },
    [loadSong],
  );

  const toggleTrackMute = useCallback((trackIndex: number) => {
    setMutedTracks((prev) => {
      const next = new Set(prev);
      if (next.has(trackIndex)) next.delete(trackIndex);
      else next.add(trackIndex);
      return next;
    });
  }, []);

  const toggleHandMute = useCallback((hand: HandAssignment) => {
    setMutedHands((prev) => {
      const next = new Set(prev);
      if (next.has(hand)) next.delete(hand);
      else next.add(hand);
      return next;
    });
  }, []);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.max(0.25, Math.min(2, rate));
    rateRef.current = clamped;
    setPlaybackRateState(clamped);
  }, []);

  const setReverbMix = useCallback((mix: number) => {
    const clamped = Math.max(0, Math.min(0.8, mix));
    setReverbMixState(clamped);
    getPianoAudioEngine().setReverbMix(clamped);
  }, []);

  const setVoiceId = useCallback((nextVoice: PianoVoiceId) => {
    setVoiceIdState(nextVoice);
    const engine = getPianoAudioEngine();
    engine.setVoice(nextVoice);
    const preset = PIANO_VOICE_PRESETS.find((item) => item.id === nextVoice);
    if (preset) {
      setReverbMixState(preset.defaultReverb);
      engine.setReverbMix(preset.defaultReverb);
    }
  }, []);

  const setLoopPointA = useCallback(() => {
    const a = timeRef.current;
    setLoopStart(a);
    if (loopEndRef.current !== null && loopEndRef.current <= a) {
      setLoopEnd(null);
    }
  }, []);

  const setLoopPointB = useCallback(() => {
    const b = timeRef.current;
    const a = loopStartRef.current ?? 0;
    if (b <= a + 0.5) return;
    if (loopStartRef.current === null) {
      setLoopStart(0);
    }
    setLoopEnd(b);
    setLoopEnabled(true);
  }, []);

  const clearLoop = useCallback(() => {
    setLoopEnabled(false);
    setLoopStart(null);
    setLoopEnd(null);
    setLoopPassCount(0);
  }, []);

  const toggleLoop = useCallback(() => {
    setLoopEnabled((prev) => !prev);
  }, []);

  const toggleWaitMode = useCallback(() => {
    setWaitModeEnabled((prev) => {
      const next = !prev;
      if (!next && statusRef.current === 'waiting') {
        waitingNotesRef.current.clear();
        setWaitingNotes(new Set());
        setStatus('playing');
        statusRef.current = 'playing';
        runLoop();
      }
      return next;
    });
  }, [runLoop]);

  const toggleAutoRamp = useCallback(() => {
    setAutoRampEnabled((prev) => !prev);
  }, []);

  const toggleMetronome = useCallback(() => {
    setMetronomeEnabled((prev) => !prev);
  }, []);

  const resetPracticeStats = useCallback(() => {
    setHitCount(0);
    setAttemptCount(0);
    setLastJudgment(null);
    setLoopPassCount(0);
  }, []);

  const resetSongAnalytics = useCallback(() => {
    clearSongAnalytics(songRef.current.id);
    setAnalytics(createEmptySongAnalytics());
  }, []);

  const seekToMeasure = useCallback(
    (measureIndex: number) => {
      seek(Math.max(0, measureIndex * measureDuration));
    },
    [measureDuration, seek],
  );

  const activeSongNotes = useMemo(() => {
    const map = new Map<number, ActiveNoteState>();
    if (status !== 'playing' && status !== 'paused' && status !== 'waiting') return map;

    for (const n of song.notes) {
      if (n.startTime > currentTime) break;
      if (
        n.startTime + n.duration >= currentTime &&
        !mutedTracks.has(n.trackIndex) &&
        !mutedHands.has(n.hand)
      ) {
        map.set(n.note, {
          note: n.note,
          velocity: n.velocity,
          source: 'playback',
          sustained: false,
          hand: n.hand,
          timestamp: n.startTime,
        });
      }
    }
    return map;
  }, [currentTime, mutedHands, mutedTracks, song.notes, status]);

  const songSustainActive = useMemo(
    () =>
      status === 'playing' || status === 'paused' || status === 'waiting'
        ? isSustainAt(song, currentTime)
        : false,
    [currentTime, song, status],
  );

  const accuracyPct =
    attemptCount > 0 ? Math.round((hitCount / attemptCount) * 100) : null;

  return {
    demoSongs,
    song,
    status,
    currentTime,
    playbackRate,
    reverbMix,
    voiceId,
    mutedTracks,
    mutedHands,
    importError,
    activeSongNotes,
    songSustainActive,
    loopEnabled,
    loopStart,
    loopEnd,
    autoRampEnabled,
    rampStep,
    loopPassCount,
    waitModeEnabled,
    waitingNotes,
    metronomeEnabled,
    currentBeat,
    hitCount,
    attemptCount,
    accuracyPct,
    lastJudgment,
    analytics,
    measureDuration,
    play,
    pause,
    togglePlay,
    stop,
    seek,
    seekToMeasure,
    loadDemoSong,
    importMidiFile,
    toggleTrackMute,
    toggleHandMute,
    setPlaybackRate,
    setReverbMix,
    setVoiceId,
    setLoopPointA,
    setLoopPointB,
    clearLoop,
    toggleLoop,
    toggleWaitMode,
    toggleAutoRamp,
    setRampStep,
    toggleMetronome,
    resetPracticeStats,
    resetSongAnalytics,
    notifyUserNoteOn,
  };
}
