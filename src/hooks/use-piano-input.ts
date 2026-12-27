'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPianoAudioEngine } from '@/lib/piano-engine';
import {
  DEFAULT_BASE_OCTAVE,
  MAX_BASE_OCTAVE,
  MIN_BASE_OCTAVE,
  isEditableTarget,
  resolveQwertyNote,
} from '@/lib/qwerty-map';
import { useWebMidi } from '@/hooks/use-web-midi';
import type { ActiveNoteState, InputSource } from '@/types/midi';

interface UsePianoInputOptions {
  /** Fired whenever the user strikes a key via MIDI, QWERTY, or pointer. */
  onUserNoteOn?: (note: number, velocity: number, source: InputSource) => void;
}

/**
 * Unifies mouse/touch, computer keyboard (QWERTY), and Web MIDI API input
 * into a single reactive piano state backed by the shared Keyflow audio engine.
 */
export function usePianoInput(options: UsePianoInputOptions = {}) {
  const [activeNotes, setActiveNotes] = useState<Map<number, ActiveNoteState>>(
    () => new Map(),
  );
  const [lastNote, setLastNote] = useState<ActiveNoteState | null>(null);
  const [sustainActive, setSustainActive] = useState(false);
  const [baseOctave, setBaseOctave] = useState(DEFAULT_BASE_OCTAVE);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const sustainRef = useRef(false);
  const pressedSourcesRef = useRef<Map<number, Set<InputSource>>>(new Map());
  const activeKeyCodesRef = useRef<Map<string, number>>(new Map());
  const baseOctaveRef = useRef(DEFAULT_BASE_OCTAVE);
  const onUserNoteOnRef = useRef(options.onUserNoteOn);

  useEffect(() => {
    baseOctaveRef.current = baseOctave;
  }, [baseOctave]);

  useEffect(() => {
    onUserNoteOnRef.current = options.onUserNoteOn;
  }, [options.onUserNoteOn]);

  useEffect(() => {
    getPianoAudioEngine().setEnabled(soundEnabled);
  }, [soundEnabled]);

  const pressNote = useCallback((note: number, velocity: number, source: InputSource) => {
    const clampedVel = Math.max(0.05, Math.min(1, velocity));
    let sources = pressedSourcesRef.current.get(note);
    if (!sources) {
      sources = new Set<InputSource>();
      pressedSourcesRef.current.set(note, sources);
    }
    sources.add(source);

    getPianoAudioEngine().noteOn(note, clampedVel);
    onUserNoteOnRef.current?.(note, clampedVel, source);

    const entry: ActiveNoteState = {
      note,
      velocity: clampedVel,
      source,
      sustained: false,
      timestamp: Date.now(),
    };

    setLastNote(entry);
    setActiveNotes((prev) => {
      const next = new Map(prev);
      next.set(note, entry);
      return next;
    });
  }, []);

  const releaseNote = useCallback((note: number, source: InputSource) => {
    const sources = pressedSourcesRef.current.get(note);
    if (sources) {
      sources.delete(source);
      if (sources.size > 0) {
        return;
      }
      pressedSourcesRef.current.delete(note);
    }

    if (sustainRef.current) {
      setActiveNotes((prev) => {
        const existing = prev.get(note);
        if (!existing) return prev;
        const next = new Map(prev);
        next.set(note, { ...existing, sustained: true });
        return next;
      });
      return;
    }

    getPianoAudioEngine().noteOff(note);
    setActiveNotes((prev) => {
      if (!prev.has(note)) return prev;
      const next = new Map(prev);
      next.delete(note);
      return next;
    });
  }, []);

  const setSustain = useCallback((active: boolean) => {
    sustainRef.current = active;
    setSustainActive(active);

    if (!active) {
      setActiveNotes((prev) => {
        const next = new Map(prev);
        let changed = false;
        for (const [note, entry] of next) {
          if (entry.sustained) {
            next.delete(note);
            getPianoAudioEngine().noteOff(note);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, []);

  const releaseAllKeyboardNotes = useCallback(() => {
    for (const [, note] of activeKeyCodesRef.current) {
      releaseNote(note, 'keyboard');
    }
    activeKeyCodesRef.current.clear();
  }, [releaseNote]);

  const shiftOctave = useCallback(
    (delta: number) => {
      releaseAllKeyboardNotes();
      setBaseOctave((prev) =>
        Math.max(MIN_BASE_OCTAVE, Math.min(MAX_BASE_OCTAVE, prev + delta)),
      );
    },
    [releaseAllKeyboardNotes],
  );

  // Computer keyboard (QWERTY) listener + Shift sustain + Arrow octave shift.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        if (!event.repeat) {
          setSustain(true);
        }
        return;
      }

      if (event.code === 'ArrowLeft' && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) shiftOctave(-1);
        return;
      }

      if (event.code === 'ArrowRight' && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) shiftOctave(1);
        return;
      }

      if (event.repeat || activeKeyCodesRef.current.has(event.code)) return;

      const note = resolveQwertyNote(event.code, baseOctaveRef.current);
      if (note === null) return;

      event.preventDefault();
      activeKeyCodesRef.current.set(event.code, note);
      pressNote(note, 0.78, 'keyboard');
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        setSustain(false);
        return;
      }

      const note = activeKeyCodesRef.current.get(event.code);
      if (note === undefined) return;

      activeKeyCodesRef.current.delete(event.code);
      releaseNote(note, 'keyboard');
    };

    const handleWindowBlur = () => {
      releaseAllKeyboardNotes();
      setSustain(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [pressNote, releaseNote, setSustain, shiftOctave, releaseAllKeyboardNotes]);

  const handleMidiNoteOn = useCallback(
    (note: number, velocity: number) => pressNote(note, velocity, 'midi'),
    [pressNote],
  );

  const handleMidiNoteOff = useCallback(
    (note: number) => releaseNote(note, 'midi'),
    [releaseNote],
  );

  const midi = useWebMidi({
    onNoteOn: handleMidiNoteOn,
    onNoteOff: handleMidiNoteOff,
    onSustainChange: setSustain,
  });

  return useMemo(
    () => ({
      activeNotes,
      lastNote,
      sustainActive,
      baseOctave,
      soundEnabled,
      setSoundEnabled,
      setSustain,
      shiftOctave,
      pressNote,
      releaseNote,
      midi,
    }),
    [
      activeNotes,
      lastNote,
      sustainActive,
      baseOctave,
      soundEnabled,
      setSustain,
      shiftOctave,
      pressNote,
      releaseNote,
      midi,
    ],
  );
}
