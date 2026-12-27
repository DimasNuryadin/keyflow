/**
 * Two-row computer keyboard mapping for playing piano without a MIDI controller.
 * Keys are stored as `KeyboardEvent.code` so layouts remain consistent across caps lock.
 *
 * Lower row (base octave + 0): Z..M + , . /  (black keys: S D G H J L ;)
 * Upper row (base octave + 1): Q..P + [ ]    (black keys: 2 3 5 6 7 9 0 =)
 */
export interface QwertyKeyBinding {
  code: string;
  label: string;
  /** Semitone offset relative to the selected base C octave (e.g. C3 = 48). */
  semitoneOffset: number;
}

export const QWERTY_KEY_BINDINGS: QwertyKeyBinding[] = [
  // Lower octave (C -> E5 relative)
  { code: 'KeyZ', label: 'Z', semitoneOffset: 0 },
  { code: 'KeyS', label: 'S', semitoneOffset: 1 },
  { code: 'KeyX', label: 'X', semitoneOffset: 2 },
  { code: 'KeyD', label: 'D', semitoneOffset: 3 },
  { code: 'KeyC', label: 'C', semitoneOffset: 4 },
  { code: 'KeyV', label: 'V', semitoneOffset: 5 },
  { code: 'KeyG', label: 'G', semitoneOffset: 6 },
  { code: 'KeyB', label: 'B', semitoneOffset: 7 },
  { code: 'KeyH', label: 'H', semitoneOffset: 8 },
  { code: 'KeyN', label: 'N', semitoneOffset: 9 },
  { code: 'KeyJ', label: 'J', semitoneOffset: 10 },
  { code: 'KeyM', label: 'M', semitoneOffset: 11 },
  { code: 'Comma', label: ',', semitoneOffset: 12 },
  { code: 'KeyL', label: 'L', semitoneOffset: 13 },
  { code: 'Period', label: '.', semitoneOffset: 14 },
  { code: 'Semicolon', label: ';', semitoneOffset: 15 },
  { code: 'Slash', label: '/', semitoneOffset: 16 },

  // Upper octave (C+1 -> G+2)
  { code: 'KeyQ', label: 'Q', semitoneOffset: 12 },
  { code: 'Digit2', label: '2', semitoneOffset: 13 },
  { code: 'KeyW', label: 'W', semitoneOffset: 14 },
  { code: 'Digit3', label: '3', semitoneOffset: 15 },
  { code: 'KeyE', label: 'E', semitoneOffset: 16 },
  { code: 'KeyR', label: 'R', semitoneOffset: 17 },
  { code: 'Digit5', label: '5', semitoneOffset: 18 },
  { code: 'KeyT', label: 'T', semitoneOffset: 19 },
  { code: 'Digit6', label: '6', semitoneOffset: 20 },
  { code: 'KeyY', label: 'Y', semitoneOffset: 21 },
  { code: 'Digit7', label: '7', semitoneOffset: 22 },
  { code: 'KeyU', label: 'U', semitoneOffset: 23 },
  { code: 'KeyI', label: 'I', semitoneOffset: 24 },
  { code: 'Digit9', label: '9', semitoneOffset: 25 },
  { code: 'KeyO', label: 'O', semitoneOffset: 26 },
  { code: 'Digit0', label: '0', semitoneOffset: 27 },
  { code: 'KeyP', label: 'P', semitoneOffset: 28 },
  { code: 'BracketLeft', label: '[', semitoneOffset: 29 },
  { code: 'Equal', label: '=', semitoneOffset: 30 },
  { code: 'BracketRight', label: ']', semitoneOffset: 31 },
];

export const DEFAULT_BASE_OCTAVE = 3; // C3 = MIDI 48
export const MIN_BASE_OCTAVE = 1; // C1 = MIDI 24
export const MAX_BASE_OCTAVE = 6; // C6 = MIDI 84

const CODE_TO_BINDING = new Map(QWERTY_KEY_BINDINGS.map((b) => [b.code, b]));

/**
 * Returns the MIDI note mapped to a keyboard code for the current base octave.
 */
export function resolveQwertyNote(code: string, baseOctave: number): number | null {
  const binding = CODE_TO_BINDING.get(code);
  if (!binding) return null;
  const baseC = (baseOctave + 1) * 12;
  const note = baseC + binding.semitoneOffset;
  return note >= 21 && note <= 108 ? note : null;
}

/**
 * Builds a lookup table from MIDI note number to the primary QWERTY key label.
 * Prefers upper-row labels for the overlapping octave (C+1 to E+1) because they sit
 * in the main typing position.
 */
export function buildNoteToQwertyLabelMap(baseOctave: number): Map<number, string> {
  const map = new Map<number, string>();
  const baseC = (baseOctave + 1) * 12;

  for (const binding of QWERTY_KEY_BINDINGS) {
    const note = baseC + binding.semitoneOffset;
    if (note >= 21 && note <= 108) {
      map.set(note, binding.label);
    }
  }

  return map;
}

/**
 * Returns true if the keyboard event originates from an editable form control.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
  );
}
