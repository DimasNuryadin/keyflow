import type { MidiNoteEvent } from '@/types/midi';

/**
 * Cached prefix maximum end-time arrays keyed by the song's `notes` array reference.
 * Allows O(log N + K) visible-window queries even on 50,000+ note Black MIDI files
 * without ever missing long sustained notes that started earlier.
 */
const prefixMaxCache = new WeakMap<MidiNoteEvent[], Float32Array>();

function getPrefixMaxEnd(notes: MidiNoteEvent[]): Float32Array {
  const cached = prefixMaxCache.get(notes);
  if (cached && cached.length === notes.length) return cached;

  const arr = new Float32Array(notes.length);
  let runningMax = 0;
  for (let i = 0; i < notes.length; i += 1) {
    const n = notes[i];
    const end = n ? n.startTime + n.duration : 0;
    if (end > runningMax) runningMax = end;
    arr[i] = runningMax;
  }

  prefixMaxCache.set(notes, arr);
  return arr;
}

/**
 * Returns `[startIndex, endIndex)` covering all notes that could overlap
 * `[windowStart, windowEnd]`. Assumes `notes` is sorted by `startTime`.
 */
export function findVisibleNoteRange(
  notes: MidiNoteEvent[],
  windowStart: number,
  windowEnd: number,
): [number, number] {
  const len = notes.length;
  if (len === 0) return [0, 0];

  const prefixMax = getPrefixMaxEnd(notes);

  // Lower bound: first index where prefixMaxEnd >= windowStart
  let lo = 0;
  let hi = len;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((prefixMax[mid] ?? 0) < windowStart) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const startIndex = lo;

  // Upper bound: first index where startTime > windowEnd
  lo = startIndex;
  hi = len;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((notes[mid]?.startTime ?? 0) <= windowEnd) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const endIndex = lo;

  return [startIndex, endIndex];
}
