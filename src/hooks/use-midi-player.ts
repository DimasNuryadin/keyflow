'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDemoSongs } from '@/lib/demo-songs';
import { parseMidiFile } from '@/lib/midi-parser';
import { getPianoAudioEngine } from '@/lib/piano-engine';
import type {
  ActiveNoteState,
  HandAssignment,
  MidiSong,
  PlaybackStatus,
} from '@/types/midi';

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
 * Drives accurate MIDI file playback synchronized with the Web Audio piano engine.
 * Uses a `requestAnimationFrame` clock anchored to `performance.now()` to prevent drift.
 */
export function useMidiPlayer() {
  const demoSongs = useMemo(() => getDemoSongs(), []);
  const [song, setSong] = useState<MidiSong>(() => demoSongs[0]!);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [reverbMix, setReverbMixState] = useState(0.24);
  const [mutedTracks, setMutedTracks] = useState<Set<number>>(() => new Set());
  const [mutedHands, setMutedHands] = useState<Set<HandAssignment>>(() => new Set());
  const [importError, setImportError] = useState<string | null>(null);

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const timeRef = useRef<number>(0);
  const nextNoteIdxRef = useRef<number>(0);
  const songRef = useRef<MidiSong>(song);
  const rateRef = useRef<number>(playbackRate);
  const mutedTracksRef = useRef<Set<number>>(mutedTracks);
  const mutedHandsRef = useRef<Set<HandAssignment>>(mutedHands);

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

  const runLoop = useCallback(() => {
    const step = (now: number) => {
      const deltaSeconds = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const activeSong = songRef.current;
      const nextTime = timeRef.current + deltaSeconds * rateRef.current;

      // Trigger notes crossing into the current frame window.
      const engine = getPianoAudioEngine();
      while (nextNoteIdxRef.current < activeSong.notes.length) {
        const note = activeSong.notes[nextNoteIdxRef.current];
        if (!note || note.startTime > nextTime) break;

        nextNoteIdxRef.current += 1;
        if (
          !mutedTracksRef.current.has(note.trackIndex) &&
          !mutedHandsRef.current.has(note.hand)
        ) {
          const sustainHeld = isSustainAt(activeSong, note.startTime);
          const effectiveDuration =
            (note.duration + (sustainHeld ? 0.85 : 0)) / Math.max(0.25, rateRef.current);
          engine.playNote(note.note, note.velocity, effectiveDuration);
        }
      }

      if (nextTime >= activeSong.duration + 0.4) {
        timeRef.current = activeSong.duration;
        setCurrentTime(activeSong.duration);
        setStatus('paused');
        rafRef.current = null;
        return;
      }

      timeRef.current = nextTime;
      setCurrentTime(nextTime);
      rafRef.current = requestAnimationFrame(step);
    };

    lastFrameRef.current = performance.now();
    rafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    return () => {
      stopLoop();
    };
  }, [stopLoop]);

  const play = useCallback(() => {
    const activeSong = songRef.current;
    if (timeRef.current >= activeSong.duration) {
      timeRef.current = 0;
      setCurrentTime(0);
      syncNextNotePointer(activeSong, 0);
    }
    stopLoop();
    setStatus('playing');
    runLoop();
  }, [runLoop, stopLoop, syncNextNotePointer]);

  const pause = useCallback(() => {
    stopLoop();
    setStatus('paused');
  }, [stopLoop]);

  const togglePlay = useCallback(() => {
    if (status === 'playing') {
      pause();
    } else {
      play();
    }
  }, [pause, play, status]);

  const stop = useCallback(() => {
    stopLoop();
    timeRef.current = 0;
    syncNextNotePointer(songRef.current, 0);
    setCurrentTime(0);
    setStatus('idle');
    getPianoAudioEngine().stopAll();
  }, [stopLoop, syncNextNotePointer]);

  const seek = useCallback(
    (targetTime: number) => {
      const clamped = Math.max(0, Math.min(songRef.current.duration, targetTime));
      timeRef.current = clamped;
      syncNextNotePointer(songRef.current, clamped);
      setCurrentTime(clamped);
    },
    [syncNextNotePointer],
  );

  const loadSong = useCallback(
    (nextSong: MidiSong) => {
      stopLoop();
      songRef.current = nextSong;
      timeRef.current = 0;
      nextNoteIdxRef.current = 0;
      setSong(nextSong);
      setCurrentTime(0);
      setStatus('idle');
      setMutedTracks(new Set());
      setMutedHands(new Set());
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
      if (next.has(trackIndex)) {
        next.delete(trackIndex);
      } else {
        next.add(trackIndex);
      }
      return next;
    });
  }, []);

  const toggleHandMute = useCallback((hand: HandAssignment) => {
    setMutedHands((prev) => {
      const next = new Set(prev);
      if (next.has(hand)) {
        next.delete(hand);
      } else {
        next.add(hand);
      }
      return next;
    });
  }, []);

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(Math.max(0.25, Math.min(2, rate)));
  }, []);

  const setReverbMix = useCallback((mix: number) => {
    const clamped = Math.max(0, Math.min(0.8, mix));
    setReverbMixState(clamped);
    getPianoAudioEngine().setReverbMix(clamped);
  }, []);

  const activeSongNotes = useMemo(() => {
    const map = new Map<number, ActiveNoteState>();
    if (status !== 'playing' && status !== 'paused') return map;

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
      status === 'playing' || status === 'paused'
        ? isSustainAt(song, currentTime)
        : false,
    [currentTime, song, status],
  );

  return {
    demoSongs,
    song,
    status,
    currentTime,
    playbackRate,
    reverbMix,
    mutedTracks,
    mutedHands,
    importError,
    activeSongNotes,
    songSustainActive,
    play,
    pause,
    togglePlay,
    stop,
    seek,
    loadDemoSong,
    importMidiFile,
    toggleTrackMute,
    toggleHandMute,
    setPlaybackRate,
    setReverbMix,
  };
}
