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
import { findVisibleNoteRange } from '@/lib/midi-index';
import { parseMidiFile } from '@/lib/midi-parser';
import { parseMusicXml } from '@/lib/musicxml-parser';
import {
  PIANO_VOICE_PRESETS,
  getPianoAudioEngine,
  type PianoVoiceId,
} from '@/lib/piano-engine';
import type { SamplerProgress } from '@/lib/salamander-sampler';
import type { CustomSf2Status } from '@/lib/sf2-sampler';
import {
  deleteSavedSong,
  listSavedSongs,
  saveUploadedSong,
  type SavedSongEntry,
} from '@/lib/song-store';
import type {
  ActiveNoteState,
  HandAssignment,
  MidiSong,
  PlaybackStatus,
} from '@/types/midi';

export type TimingJudgment = 'perfect' | 'early' | 'late';

/** Clean anticipation lead-in before notes reach the hit-line (stage starts empty). */
export const LEAD_IN_SECONDS = 3.0;

const CHORD_GROUP_EPSILON = 0.045;
const JUDGMENT_WINDOW = 0.24;
const PERFECT_WINDOW = 0.085;
const UI_TIME_SYNC_MS = 60;
const MAX_AUDIO_NOTES_PER_FRAME = 10;

function isSustainAt(song: MidiSong, time: number): boolean {
  if (time < 0) return false;
  let active = false;
  for (const event of song.sustainEvents) {
    if (event.time > time) break;
    active = event.active;
  }
  return active;
}

/**
 * High-performance MIDI player hook designed to handle 45,000+ note Black MIDIs:
 * - Exposes mutable `currentTimeRef` for zero-re-render 60–120 FPS canvas drawing
 * - Throttles React `currentTime` UI updates (~16 FPS) so the DOM never lags
 * - Uses O(log N + K) `prefixMaxEnd` binary search for active notes
 * - Starts every song with a 3-second empty lead-in gap
 */
export function useMidiPlayer() {
  const demoSongs = useMemo(() => getDemoSongs(), []);
  const [rawSong, setRawSong] = useState<MidiSong>(() => demoSongs[0]!);
  const [transposeSemitones, setTransposeState] = useState(0);
  const song = useMemo<MidiSong>(() => {
    if (transposeSemitones === 0) return rawSong;
    return {
      ...rawSong,
      notes: rawSong.notes.map((n) => ({
        ...n,
        note: Math.max(21, Math.min(108, n.note + transposeSemitones)),
      })),
    };
  }, [rawSong, transposeSemitones]);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [currentTime, setCurrentTime] = useState(-LEAD_IN_SECONDS);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [reverbMix, setReverbMixState] = useState(0.28);
  const [voiceId, setVoiceIdState] = useState<PianoVoiceId>('salamander');
  const [samplerProgress, setSamplerProgress] = useState<SamplerProgress>({
    status: 'idle',
    loaded: 0,
    total: 21,
  });
  const [sf2Status, setSf2Status] = useState<CustomSf2Status>({
    status: 'idle',
    name: null,
    fileName: null,
    presetIndex: 0,
    presets: [],
    error: null,
  });
  const [mutedTracks, setMutedTracks] = useState<Set<number>>(() => new Set());
  const [mutedHands, setMutedHands] = useState<Set<HandAssignment>>(() => new Set());
  const [importError, setImportError] = useState<string | null>(null);
  const [savedSongs, setSavedSongs] = useState<SavedSongEntry[]>([]);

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
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [songFinished, setSongFinished] = useState(false);
  const [lastJudgment, setLastJudgment] = useState<TimingJudgment | null>(null);
  const [analytics, setAnalytics] = useState<SongAnalytics>(() =>
    createEmptySongAnalytics(),
  );

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(-LEAD_IN_SECONDS);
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
    songRef.current = song;
  }, [song]);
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

  useEffect(() => {
    const id = window.setTimeout(() => {
      setAnalytics(loadSongAnalytics(song.id));
    }, 0);
    return () => window.clearTimeout(id);
  }, [song.id]);

  useEffect(() => {
    return getPianoAudioEngine().subscribeSampler(setSamplerProgress);
  }, []);

  useEffect(() => {
    return getPianoAudioEngine().subscribeCustomSf2(setSf2Status);
  }, []);

  useEffect(() => {
    let active = true;
    void listSavedSongs().then((rows) => {
      if (active) setSavedSongs(rows);
    });
    return () => {
      active = false;
    };
  }, []);

  const measureDuration = useMemo(() => {
    const beatSec = 60 / Math.max(20, song.bpm);
    return beatSec * Math.max(1, song.timeSignature[0]);
  }, [song.bpm, song.timeSignature]);

  const recordMeasureOutcome = useCallback((isHit: boolean) => {
    const activeSong = songRef.current;
    const beatSec = 60 / Math.max(20, activeSong.bpm);
    const barSec = beatSec * Math.max(1, activeSong.timeSignature[0]);
    const measureIndex = Math.max(
      0,
      Math.floor(Math.max(0, currentTimeRef.current) / barSec),
    );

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

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const syncNextNotePointer = useCallback((targetSong: MidiSong, targetTime: number) => {
    if (targetTime <= 0) {
      nextNoteIdxRef.current = 0;
      return;
    }
    const len = targetSong.notes.length;
    let lo = 0;
    let hi = len;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if ((targetSong.notes[mid]?.startTime ?? 0) < targetTime) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    nextNoteIdxRef.current = lo;
  }, []);

  const isNotePlayable = useCallback(
    (trackIndex: number, hand: HandAssignment) =>
      !mutedTracksRef.current.has(trackIndex) && !mutedHandsRef.current.has(hand),
    [],
  );

  const runLoop = useCallback(() => {
    const step = (now: number) => {
      const deltaSeconds = Math.min(0.08, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const activeSong = songRef.current;
      const effectiveStart = loopStartRef.current ?? 0;
      const effectiveEnd = loopEndRef.current ?? activeSong.duration;
      const nextTime = currentTimeRef.current + deltaSeconds * rateRef.current;

      if (nextTime >= 0) {
        const beatSeconds = 60 / Math.max(20, activeSong.bpm);
        const beatIndex = Math.floor(nextTime / beatSeconds);
        if (beatIndex !== lastBeatIndexRef.current) {
          lastBeatIndexRef.current = beatIndex;
          const beatsPerBar = Math.max(1, activeSong.timeSignature[0]);
          const beatInBar = (beatIndex % beatsPerBar) + 1;
          setCurrentBeat(beatInBar);
          if (metronomeRef.current) {
            getPianoAudioEngine().playMetronomeClick(beatInBar === 1);
          }
        }
      }

      if (waitModeRef.current && nextTime >= 0) {
        while (nextNoteIdxRef.current < activeSong.notes.length) {
          const candidate = activeSong.notes[nextNoteIdxRef.current];
          if (!candidate) break;
          if (!isNotePlayable(candidate.trackIndex, candidate.hand)) {
            nextNoteIdxRef.current += 1;
            continue;
          }
          if (candidate.startTime > nextTime) break;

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
            currentTimeRef.current = targetTime;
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
      } else if (nextTime >= 0) {
        const engine = getPianoAudioEngine();
        const batch: Array<{ note: number; velocity: number; duration: number }> = [];

        while (nextNoteIdxRef.current < activeSong.notes.length) {
          const note = activeSong.notes[nextNoteIdxRef.current];
          if (!note || note.startTime > nextTime) break;

          nextNoteIdxRef.current += 1;
          if (isNotePlayable(note.trackIndex, note.hand)) {
            const sustainHeld = isSustainAt(activeSong, note.startTime);
            batch.push({
              note: note.note,
              velocity: note.velocity,
              duration:
                (note.duration + (sustainHeld ? 0.65 : 0)) /
                Math.max(0.25, rateRef.current),
            });
          }
        }

        if (batch.length > MAX_AUDIO_NOTES_PER_FRAME) {
          batch.sort((a, b) => b.velocity - a.velocity);
          batch.length = MAX_AUDIO_NOTES_PER_FRAME;
        }
        for (const item of batch) {
          engine.playNote(item.note, item.velocity, item.duration);
        }
      }

      if (
        loopEnabledRef.current &&
        effectiveEnd > effectiveStart &&
        nextTime >= effectiveEnd
      ) {
        currentTimeRef.current = effectiveStart;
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

      if (nextTime >= activeSong.duration + 0.5) {
        currentTimeRef.current = activeSong.duration;
        setCurrentTime(activeSong.duration);
        setStatus('paused');
        statusRef.current = 'paused';
        setSongFinished(true);
        rafRef.current = null;
        return;
      }

      currentTimeRef.current = nextTime;

      if (now - lastUiSyncRef.current >= UI_TIME_SYNC_MS) {
        lastUiSyncRef.current = now;
        setCurrentTime(nextTime);
      }

      rafRef.current = requestAnimationFrame(step);
    };

    lastFrameRef.current = performance.now();
    lastUiSyncRef.current = lastFrameRef.current;
    rafRef.current = requestAnimationFrame(step);
  }, [isNotePlayable, syncNextNotePointer]);

  useEffect(() => {
    return () => {
      stopLoop();
    };
  }, [stopLoop]);

  const play = useCallback(() => {
    const activeSong = songRef.current;
    if (currentTimeRef.current >= activeSong.duration) {
      currentTimeRef.current = loopEnabledRef.current
        ? (loopStartRef.current ?? -LEAD_IN_SECONDS)
        : -LEAD_IN_SECONDS;
      setCurrentTime(currentTimeRef.current);
      syncNextNotePointer(activeSong, currentTimeRef.current);
    }
    waitingNotesRef.current.clear();
    setWaitingNotes(new Set());
    stopLoop();
    lastBeatIndexRef.current = -1;
    setSongFinished(false);
    setStatus('playing');
    statusRef.current = 'playing';
    runLoop();
  }, [runLoop, stopLoop, syncNextNotePointer]);

  const pause = useCallback(() => {
    stopLoop();
    waitingNotesRef.current.clear();
    setWaitingNotes(new Set());
    setCurrentTime(currentTimeRef.current);
    setStatus('paused');
    statusRef.current = 'paused';
    getPianoAudioEngine().stopAll();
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
    const startAt = loopEnabledRef.current
      ? (loopStartRef.current ?? -LEAD_IN_SECONDS)
      : -LEAD_IN_SECONDS;
    currentTimeRef.current = startAt;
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
      const clamped = Math.max(
        -LEAD_IN_SECONDS,
        Math.min(songRef.current.duration, targetTime),
      );
      currentTimeRef.current = clamped;
      lastBeatIndexRef.current = -1;
      waitingNotesRef.current.clear();
      setWaitingNotes(new Set());
      syncNextNotePointer(songRef.current, clamped);
      setCurrentTime(clamped);
    },
    [syncNextNotePointer],
  );

  const notifyUserNoteOn = useCallback(
    (note: number) => {
      if (statusRef.current === 'waiting' && waitingNotesRef.current.size > 0) {
        setAttemptCount((prev) => prev + 1);
        if (waitingNotesRef.current.has(note)) {
          const next = new Set(waitingNotesRef.current);
          next.delete(note);
          waitingNotesRef.current = next;
          setWaitingNotes(next);
          setHitCount((prev) => prev + 1);
          setCombo((prev) => {
            const nextCombo = prev + 1;
            setMaxCombo((m) => Math.max(m, nextCombo));
            return nextCombo;
          });
          setLastJudgment('perfect');
          recordMeasureOutcome(true);

          if (next.size === 0) {
            setStatus('playing');
            statusRef.current = 'playing';
            runLoop();
          }
        } else {
          setCombo(0);
          setLastJudgment('late');
          recordMeasureOutcome(false);
        }
        return;
      }

      if (statusRef.current !== 'playing' || currentTimeRef.current < 0) return;
      const nowTime = currentTimeRef.current;
      const [startIdx, endIdx] = findVisibleNoteRange(
        songRef.current.notes,
        nowTime - JUDGMENT_WINDOW,
        nowTime + JUDGMENT_WINDOW,
      );

      let bestDelta = Number.POSITIVE_INFINITY;
      for (let i = startIdx; i < endIdx; i += 1) {
        const candidate = songRef.current.notes[i];
        if (!candidate || candidate.note !== note) continue;
        if (!isNotePlayable(candidate.trackIndex, candidate.hand)) continue;

        const delta = nowTime - candidate.startTime;
        if (Math.abs(delta) < Math.abs(bestDelta)) {
          bestDelta = delta;
        }
      }

      if (Number.isFinite(bestDelta)) {
        setAttemptCount((prev) => prev + 1);
        setHitCount((prev) => prev + 1);
        setCombo((prev) => {
          const nextCombo = prev + 1;
          setMaxCombo((m) => Math.max(m, nextCombo));
          return nextCombo;
        });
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
      currentTimeRef.current = -LEAD_IN_SECONDS;
      nextNoteIdxRef.current = 0;
      lastBeatIndexRef.current = -1;
      waitingNotesRef.current.clear();
      setRawSong(nextSong);
      setTransposeState(0);
      setCurrentTime(-LEAD_IN_SECONDS);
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
      setCombo(0);
      setMaxCombo(0);
      setSongFinished(false);
      setLastJudgment(null);
      setImportError(null);
      getPianoAudioEngine().stopAll();
    },
    [stopLoop],
  );

  const loadCustomSong = useCallback(
    async (customSong: MidiSong) => {
      loadSong(customSong);
      await saveUploadedSong(customSong);
      setSavedSongs(await listSavedSongs());
    },
    [loadSong],
  );

  const setTranspose = useCallback((semitones: number) => {
    const clamped = Math.max(-12, Math.min(12, Math.round(semitones)));
    setTransposeState(clamped);
    getPianoAudioEngine().stopAll();
  }, []);

  const dismissSummary = useCallback(() => {
    setSongFinished(false);
  }, []);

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
      const isMidi = lower.endsWith('.mid') || lower.endsWith('.midi');
      const isXml = lower.endsWith('.xml') || lower.endsWith('.musicxml');

      if (!isMidi && !isXml) {
        setImportError('Please choose a .mid, .midi, .xml, or .musicxml file.');
        return;
      }

      try {
        const parsed = isXml
          ? parseMusicXml(await file.text(), file.name)
          : parseMidiFile(await file.arrayBuffer(), file.name);
        loadSong(parsed);
        await saveUploadedSong(parsed);
        setSavedSongs(await listSavedSongs());
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to parse score file.';
        setImportError(message);
      }
    },
    [loadSong],
  );

  const loadSavedSong = useCallback(
    (id: string) => {
      const match = savedSongs.find((entry) => entry.id === id);
      if (match) loadSong(match.song);
    },
    [loadSong, savedSongs],
  );

  const removeSavedSong = useCallback(async (id: string) => {
    await deleteSavedSong(id);
    setSavedSongs(await listSavedSongs());
  }, []);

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

  const importSoundFont = useCallback(async (file: File) => {
    const ok = await getPianoAudioEngine().loadCustomSoundFont(file);
    if (ok) {
      setVoiceIdState('customSf2');
    }
  }, []);

  const setSf2Preset = useCallback((index: number) => {
    getPianoAudioEngine().setCustomSf2Preset(index);
  }, []);

  const clearSoundFont = useCallback(() => {
    getPianoAudioEngine().clearCustomSoundFont();
    setVoiceIdState((prev) => (prev === 'customSf2' ? 'salamander' : prev));
  }, []);

  const setLoopPointA = useCallback(() => {
    const a = Math.max(0, currentTimeRef.current);
    setLoopStart(a);
    if (loopEndRef.current !== null && loopEndRef.current <= a) {
      setLoopEnd(null);
    }
  }, []);

  const setLoopPointB = useCallback(() => {
    const b = Math.max(0, currentTimeRef.current);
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
    setCombo(0);
    setMaxCombo(0);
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

  // O(log N + K) active notes for piano key highlighting & chord detection
  const activeSongNotes = useMemo(() => {
    const map = new Map<number, ActiveNoteState>();
    if (currentTime < 0) return map;
    if (status !== 'playing' && status !== 'waiting') return map;

    const [startIdx, endIdx] = findVisibleNoteRange(song.notes, currentTime, currentTime);

    for (let i = startIdx; i < endIdx; i += 1) {
      const n = song.notes[i];
      if (!n) continue;
      if (
        n.startTime <= currentTime &&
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
    () => (status === 'playing' ? isSustainAt(song, currentTime) : false),
    [currentTime, song, status],
  );

  const accuracyPct =
    attemptCount > 0 ? Math.round((hitCount / attemptCount) * 100) : null;

  return {
    demoSongs,
    savedSongs,
    song,
    transposeSemitones,
    status,
    currentTime,
    currentTimeRef,
    playbackRate,
    reverbMix,
    voiceId,
    samplerProgress,
    sf2Status,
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
    combo,
    maxCombo,
    songFinished,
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
    loadSavedSong,
    loadCustomSong,
    removeSavedSong,
    importMidiFile,
    setTranspose,
    dismissSummary,
    toggleTrackMute,
    toggleHandMute,
    setPlaybackRate,
    setReverbMix,
    setVoiceId,
    importSoundFont,
    setSf2Preset,
    clearSoundFont,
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
