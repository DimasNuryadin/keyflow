import type { HandAssignment, MidiNoteEvent } from '@/types/midi';

/**
 * Maps each chromatic pitch class (0..11) to its diatonic step within an octave (C=0..B=6)
 * and whether it requires a sharp accidental.
 */
const CHROMATIC_TO_DIATONIC: Array<{ step: number; sharp: boolean }> = [
  { step: 0, sharp: false }, // C
  { step: 0, sharp: true }, // C#
  { step: 1, sharp: false }, // D
  { step: 1, sharp: true }, // D#
  { step: 2, sharp: false }, // E
  { step: 3, sharp: false }, // F
  { step: 3, sharp: true }, // F#
  { step: 4, sharp: false }, // G
  { step: 4, sharp: true }, // G#
  { step: 5, sharp: false }, // A
  { step: 5, sharp: true }, // A#
  { step: 6, sharp: false }, // B
];

export interface StaffPosition {
  /** Absolute diatonic step where Middle C (C4 = 60) is 28. */
  diatonicStep: number;
  isSharp: boolean;
  clef: 'treble' | 'bass';
  /** Number of ledger lines needed outside the primary 5-line staff. */
  ledgerSteps: number[];
}

export const MIDDLE_C_STEP = 28; // octave 4 * 7 + 0

/**
 * Converts a MIDI note number into a Grand Staff position (Treble or Bass clef).
 * Treble lines correspond to steps 30 (E4), 32 (G4), 34 (B4), 36 (D5), 38 (F5).
 * Bass lines correspond to steps 18 (G2), 20 (B2), 22 (D3), 24 (F3), 26 (A3).
 */
export function midiToStaffPosition(
  midiNote: number,
  hand?: HandAssignment,
): StaffPosition {
  const pitchClass = ((midiNote % 12) + 12) % 12;
  const octave = Math.floor(midiNote / 12) - 1;
  const mapping = CHROMATIC_TO_DIATONIC[pitchClass] ?? { step: 0, sharp: false };
  const diatonicStep = octave * 7 + mapping.step;

  const clef: 'treble' | 'bass' =
    hand === 'left'
      ? midiNote >= 67
        ? 'treble'
        : 'bass'
      : hand === 'right'
        ? midiNote < 55
          ? 'bass'
          : 'treble'
        : midiNote < 60
          ? 'bass'
          : 'treble';

  const ledgerSteps: number[] = [];
  if (clef === 'treble') {
    if (diatonicStep <= 28) {
      for (let s = 28; s >= diatonicStep; s -= 2) ledgerSteps.push(s);
    } else if (diatonicStep >= 40) {
      for (let s = 40; s <= diatonicStep; s += 2) ledgerSteps.push(s);
    }
  } else if (diatonicStep >= 28) {
    for (let s = 28; s <= diatonicStep; s += 2) ledgerSteps.push(s);
  } else if (diatonicStep <= 16) {
    for (let s = 16; s >= diatonicStep; s -= 2) ledgerSteps.push(s);
  }

  return {
    diatonicStep,
    isSharp: mapping.sharp,
    clef,
    ledgerSteps,
  };
}

/**
 * Generates ergonomic piano fingering suggestions (`1–5`) per hand using
 * a lightweight melodic contour heuristic.
 * Users can override any note's fingering manually directly in the Sheet Music view.
 */
export function computeAutoFingerings(notes: MidiNoteEvent[]): Map<string, number> {
  const result = new Map<string, number>();

  const assignForHand = (handNotes: MidiNoteEvent[], isLeft: boolean) => {
    let prevPitch: number | null = null;
    let prevFinger = isLeft ? 5 : 1;

    for (const n of handNotes) {
      const key = noteFingeringKey(n);
      let finger: number;

      if (prevPitch === null) {
        finger = isLeft ? (n.note < 48 ? 5 : 3) : n.note > 72 ? 3 : 1;
      } else {
        const diff = n.note - prevPitch;
        if (diff === 0) {
          finger = prevFinger;
        } else if (Math.abs(diff) >= 10) {
          finger = isLeft ? (diff > 0 ? 1 : 5) : diff > 0 ? 5 : 1;
        } else if (isLeft) {
          // Moving up with left hand moves toward thumb (1).
          const step = Math.round(diff / 2);
          finger = Math.max(1, Math.min(5, prevFinger - step));
        } else {
          // Moving up with right hand moves toward pinky (5).
          const step = Math.round(diff / 2);
          finger = Math.max(1, Math.min(5, prevFinger + step));
        }
      }

      result.set(key, finger);
      prevPitch = n.note;
      prevFinger = finger;
    }
  };

  assignForHand(
    notes.filter((n) => n.hand === 'left'),
    true,
  );
  assignForHand(
    notes.filter((n) => n.hand !== 'left'),
    false,
  );

  return result;
}

export function noteFingeringKey(note: {
  note: number;
  startTime: number;
  trackIndex: number;
}): string {
  return `${note.trackIndex}:${note.note}:${note.startTime.toFixed(3)}`;
}
