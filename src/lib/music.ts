import type { KeyboardRangeId } from '@/types/midi';

const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

const BLACK_KEY_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export const MIN_MIDI_NOTE = 21; // A0
export const MAX_MIDI_NOTE = 108; // C8

export interface KeyboardRangePreset {
  id: KeyboardRangeId;
  startNote: number;
  endNote: number;
  label: string;
}

export const KEYBOARD_RANGE_PRESETS: Record<
  Exclude<KeyboardRangeId, 'auto'>,
  KeyboardRangePreset
> = {
  '25': { id: '25', startNote: 48, endNote: 72, label: '25' }, // C3 - C5
  '49': { id: '49', startNote: 36, endNote: 84, label: '49' }, // C2 - C6
  '61': { id: '61', startNote: 36, endNote: 96, label: '61' }, // C2 - C7
  '88': { id: '88', startNote: 21, endNote: 108, label: '88' }, // A0 - C8
};

export const KEYBOARD_RANGE_ORDER: KeyboardRangeId[] = ['auto', '25', '49', '61', '88'];

/**
 * Computes a Synthesia-style Auto-Fit MIDI key range so every note in the song
 * is visible with balanced padding and white-key outer edges.
 */
export function computeSongNoteRange(notes: Array<{ note: number }>): {
  startNote: number;
  endNote: number;
  keyCount: number;
} {
  if (notes.length === 0) {
    return { startNote: 36, endNote: 96, keyCount: 61 };
  }

  let min = MAX_MIDI_NOTE;
  let max = MIN_MIDI_NOTE;
  for (const n of notes) {
    if (n.note < min) min = n.note;
    if (n.note > max) max = n.note;
  }

  // Pad by 2 semitones on each side, clamped to standard 88-key limits.
  let startNote = Math.max(MIN_MIDI_NOTE, min - 2);
  let endNote = Math.min(MAX_MIDI_NOTE, max + 2);

  // Ensure at least ~2.5 octaves so sparse songs still look well proportioned.
  while (
    endNote - startNote < 30 &&
    (startNote > MIN_MIDI_NOTE || endNote < MAX_MIDI_NOTE)
  ) {
    if (startNote > MIN_MIDI_NOTE) startNote -= 1;
    if (endNote < MAX_MIDI_NOTE) endNote += 1;
  }

  // Snap outer boundaries to white keys so the keyboard never clips a half black key.
  while (isBlackKey(startNote) && startNote > MIN_MIDI_NOTE) {
    startNote -= 1;
  }
  while (isBlackKey(endNote) && endNote < MAX_MIDI_NOTE) {
    endNote += 1;
  }

  return {
    startNote,
    endNote,
    keyCount: endNote - startNote + 1,
  };
}

export interface PianoKeyDescriptor {
  note: number;
  name: string;
  octave: number;
  label: string;
  isBlack: boolean;
  /** Index among white keys in the visible range (used for horizontal positioning). */
  whiteIndex: number;
}

/**
 * Returns true if the given MIDI note number corresponds to a black key (sharp/flat).
 */
export function isBlackKey(midiNote: number): boolean {
  const pitchClass = ((midiNote % 12) + 12) % 12;
  return BLACK_KEY_PITCH_CLASSES.has(pitchClass);
}

/**
 * Converts a MIDI note number (e.g. 60) into scientific pitch notation (e.g. "C4").
 */
export function midiToNoteName(midiNote: number): string {
  const pitchClass = ((midiNote % 12) + 12) % 12;
  const octave = Math.floor(midiNote / 12) - 1;
  return `${NOTE_NAMES[pitchClass] ?? 'C'}${octave}`;
}

/**
 * Converts a MIDI note number to equal-temperament frequency in Hz (A4 = 440 Hz).
 */
export function midiToFrequency(midiNote: number): number {
  return 440 * Math.pow(2, (midiNote - 69) / 12);
}

/**
 * Builds an ordered list of piano key descriptors for a given MIDI range.
 */
export function buildPianoKeys(
  startNote: number,
  endNote: number,
): { keys: PianoKeyDescriptor[]; whiteKeyCount: number } {
  const keys: PianoKeyDescriptor[] = [];
  let whiteCount = 0;

  for (let note = startNote; note <= endNote; note += 1) {
    const black = isBlackKey(note);
    const pitchClass = ((note % 12) + 12) % 12;
    const name = NOTE_NAMES[pitchClass] ?? 'C';
    const octave = Math.floor(note / 12) - 1;

    keys.push({
      note,
      name,
      octave,
      label: `${name}${octave}`,
      isBlack: black,
      // Black keys anchor to the preceding white key index.
      whiteIndex: black ? whiteCount - 1 : whiteCount,
    });

    if (!black) {
      whiteCount += 1;
    }
  }

  return { keys, whiteKeyCount: whiteCount };
}

/**
 * Formats seconds into compact `MM:SS` timecode for transport readouts.
 */
export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes the horizontal center percentage (0–100) for a note within a key range.
 * Shared by the Stage 2 visualizer light columns and future Stage 4 WebGL renderer.
 */
export function getNoteCenterPercent(
  midiNote: number,
  startNote: number,
  endNote: number,
): number | null {
  if (midiNote < startNote || midiNote > endNote) return null;
  const { keys, whiteKeyCount } = buildPianoKeys(startNote, endNote);
  if (whiteKeyCount === 0) return null;

  const target = keys.find((key) => key.note === midiNote);
  if (!target) return null;

  if (target.isBlack) {
    return ((target.whiteIndex + 1) / whiteKeyCount) * 100;
  }
  return ((target.whiteIndex + 0.5) / whiteKeyCount) * 100;
}
