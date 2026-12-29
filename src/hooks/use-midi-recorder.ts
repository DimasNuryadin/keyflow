'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildSongFromRecording,
  downloadMidiFile,
  encodeMidiBytes,
  type RecordedRawNote,
} from '@/lib/midi-encoder';
import type { ActiveNoteState, MidiSong } from '@/types/midi';

/**
 * Captures live user piano input (Web MIDI, QWERTY, mouse/touch) into a
 * playable `MidiSong` and downloadable SMF Format 0 `.mid` file.
 */
export function useMidiRecorder(activeNotes: Map<number, ActiveNoteState>) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [lastRecording, setLastRecording] = useState<RecordedRawNote[]>([]);

  const startMsRef = useRef(0);
  const openNotesRef = useRef<Map<number, { startTime: number; velocity: number }>>(
    new Map(),
  );
  const finishedNotesRef = useRef<RecordedRawNote[]>([]);

  const startRecording = useCallback(() => {
    startMsRef.current = performance.now();
    openNotesRef.current.clear();
    finishedNotesRef.current = [];
    setRecordedCount(0);
    setIsRecording(true);
  }, []);

  const stopRecording = useCallback((): MidiSong | null => {
    const endSec = (performance.now() - startMsRef.current) / 1000;
    for (const [note, open] of openNotesRef.current) {
      finishedNotesRef.current.push({
        note,
        velocity: open.velocity,
        startTime: open.startTime,
        duration: Math.max(0.08, endSec - open.startTime),
      });
    }
    openNotesRef.current.clear();
    setIsRecording(false);

    const snapshot = [...finishedNotesRef.current];
    setLastRecording(snapshot);
    if (snapshot.length === 0) return null;

    const stamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    return buildSongFromRecording(snapshot, `Keyflow Take ${stamp}`);
  }, []);

  const downloadLastMidi = useCallback(
    (title = 'keyflow-take') => {
      if (lastRecording.length === 0) return;
      const bytes = encodeMidiBytes(lastRecording, 120);
      downloadMidiFile(bytes, title);
    },
    [lastRecording],
  );

  // Track note-on & note-off edges from the user's live input map
  useEffect(() => {
    if (!isRecording) return;
    const nowSec = (performance.now() - startMsRef.current) / 1000;

    for (const [note, entry] of activeNotes) {
      if (!openNotesRef.current.has(note)) {
        openNotesRef.current.set(note, {
          startTime: nowSec,
          velocity: entry.velocity,
        });
      }
    }

    let added = false;
    for (const [note, open] of openNotesRef.current) {
      if (!activeNotes.has(note)) {
        finishedNotesRef.current.push({
          note,
          velocity: open.velocity,
          startTime: open.startTime,
          duration: Math.max(0.08, nowSec - open.startTime),
        });
        openNotesRef.current.delete(note);
        added = true;
      }
    }

    if (added) {
      setRecordedCount(finishedNotesRef.current.length);
    }
  }, [activeNotes, isRecording]);

  return {
    isRecording,
    recordedCount,
    hasLastRecording: lastRecording.length > 0,
    startRecording,
    stopRecording,
    downloadLastMidi,
  };
}
