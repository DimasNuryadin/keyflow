import type {
  HandAssignment,
  MidiNoteEvent,
  MidiSong,
  MidiSustainEvent,
  MidiTrackInfo,
  TempoChange,
} from '@/types/midi';

interface RawNoteEvent {
  tick: number;
  note: number;
  velocity: number;
  trackIndex: number;
  isNoteOn: boolean;
}

interface RawSustainEvent {
  tick: number;
  active: boolean;
}

interface RawTempoEvent {
  tick: number;
  microsecondsPerBeat: number;
}

const DEFAULT_MPB = 500_000; // 120 BPM
const MIDDLE_C = 60;

class ByteReader {
  private view: DataView;
  private offset = 0;

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer);
  }

  get position(): number {
    return this.offset;
  }

  get length(): number {
    return this.view.byteLength;
  }

  seek(nextOffset: number): void {
    this.offset = nextOffset;
  }

  readUint8(): number {
    const value = this.view.getUint8(this.offset);
    this.offset += 1;
    return value;
  }

  readUint16(): number {
    const value = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return value;
  }

  readUint32(): number {
    const value = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return value;
  }

  readString(byteLength: number): string {
    const bytes = new Uint8Array(this.view.buffer, this.offset, byteLength);
    this.offset += byteLength;
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  readVlq(): number {
    let result = 0;
    for (let i = 0; i < 4; i += 1) {
      const byte = this.readUint8();
      result = (result << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) break;
    }
    return result;
  }
}

/**
 * Builds an absolute time table from SMF tempo meta events so variable-tempo
 * MIDI files play back accurately.
 */
function buildTempoMap(rawTempos: RawTempoEvent[], ticksPerBeat: number): TempoChange[] {
  const sorted = [...rawTempos].sort((a, b) => a.tick - b.tick);
  if (sorted.length === 0 || sorted[0]?.tick !== 0) {
    sorted.unshift({ tick: 0, microsecondsPerBeat: DEFAULT_MPB });
  }

  const map: TempoChange[] = [];
  let elapsedSeconds = 0;
  let prevTick = 0;
  let prevMpb = DEFAULT_MPB;

  for (const event of sorted) {
    const deltaTicks = event.tick - prevTick;
    elapsedSeconds += (deltaTicks * prevMpb) / 1_000_000 / ticksPerBeat;

    map.push({
      tick: event.tick,
      microsecondsPerBeat: event.microsecondsPerBeat,
      bpm: Math.round((60_000_000 / event.microsecondsPerBeat) * 10) / 10,
      time: elapsedSeconds,
    });

    prevTick = event.tick;
    prevMpb = event.microsecondsPerBeat;
  }

  return map;
}

function tickToSeconds(
  tick: number,
  tempoMap: TempoChange[],
  ticksPerBeat: number,
): number {
  let active = tempoMap[0] ?? {
    tick: 0,
    microsecondsPerBeat: DEFAULT_MPB,
    bpm: 120,
    time: 0,
  };

  for (let i = 1; i < tempoMap.length; i += 1) {
    const candidate = tempoMap[i];
    if (!candidate || candidate.tick > tick) break;
    active = candidate;
  }

  return (
    active.time +
    ((tick - active.tick) * active.microsecondsPerBeat) / 1_000_000 / ticksPerBeat
  );
}

function guessHandFromName(name: string): HandAssignment | null {
  const lower = name.toLowerCase();
  if (
    lower.includes('left') ||
    lower.includes('bass') ||
    lower.includes('l.h') ||
    lower.includes('lh')
  ) {
    return 'left';
  }
  if (
    lower.includes('right') ||
    lower.includes('melody') ||
    lower.includes('treble') ||
    lower.includes('r.h') ||
    lower.includes('rh')
  ) {
    return 'right';
  }
  return null;
}

function cleanFileTitle(filename: string): string {
  return filename
    .replace(/\.(mid|midi)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

/**
 * Parses a Standard MIDI File (SMF Format 0 or 1) into a Keyflow `MidiSong`.
 * Zero external dependencies — supports VLQ, running status, tempo maps,
 * time signatures, track names, Note On/Off, and Sustain Pedal (CC64).
 */
export function parseMidiFile(buffer: ArrayBuffer, filename = 'Untitled.mid'): MidiSong {
  if (buffer.byteLength < 14) {
    throw new Error('File is too small to be a valid MIDI file.');
  }

  const reader = new ByteReader(buffer);
  const headerId = reader.readString(4);
  if (headerId !== 'MThd') {
    throw new Error('Invalid MIDI header (expected MThd).');
  }

  const headerLength = reader.readUint32();
  const format = reader.readUint16();
  const trackCount = reader.readUint16();
  const division = reader.readUint16();

  if (format > 2) {
    throw new Error(`Unsupported MIDI format: ${format}.`);
  }
  if ((division & 0x8000) !== 0) {
    throw new Error('SMPTE timecode division is not supported yet.');
  }

  const ticksPerBeat = Math.max(1, division);
  reader.seek(8 + headerLength);

  const rawNotes: RawNoteEvent[] = [];
  const rawSustain: RawSustainEvent[] = [];
  const rawTempos: RawTempoEvent[] = [];
  const trackNames = new Map<number, string>();
  let timeSignature: [number, number] = [4, 4];

  for (let trackIndex = 0; trackIndex < trackCount; trackIndex += 1) {
    if (reader.position + 8 > reader.length) break;

    const chunkId = reader.readString(4);
    const chunkLength = reader.readUint32();
    const trackEnd = Math.min(reader.length, reader.position + chunkLength);

    if (chunkId !== 'MTrk') {
      reader.seek(trackEnd);
      continue;
    }

    let currentTick = 0;
    let runningStatus = 0;

    while (reader.position < trackEnd) {
      const delta = reader.readVlq();
      currentTick += delta;

      let statusByte = reader.readUint8();
      if (statusByte < 0x80) {
        // Running status: reuse previous status byte.
        reader.seek(reader.position - 1);
        statusByte = runningStatus;
      } else if (statusByte < 0xf0) {
        runningStatus = statusByte;
      }

      if (statusByte === 0xff) {
        // Meta event
        const metaType = reader.readUint8();
        const metaLength = reader.readVlq();
        const metaStart = reader.position;

        if (metaType === 0x51 && metaLength === 3) {
          const mpb =
            (reader.readUint8() << 16) | (reader.readUint8() << 8) | reader.readUint8();
          if (mpb > 0) {
            rawTempos.push({ tick: currentTick, microsecondsPerBeat: mpb });
          }
        } else if (metaType === 0x58 && metaLength >= 2) {
          const numerator = reader.readUint8();
          const denomPow = reader.readUint8();
          timeSignature = [numerator, Math.pow(2, denomPow)];
        } else if (metaType === 0x03 && metaLength > 0) {
          const label = reader.readString(metaLength).trim();
          if (label && !trackNames.has(trackIndex)) {
            trackNames.set(trackIndex, label);
          }
        } else if (metaType === 0x2f) {
          // End of track
          reader.seek(metaStart + metaLength);
          break;
        }

        reader.seek(metaStart + metaLength);
        continue;
      }

      if (statusByte === 0xf0 || statusByte === 0xf7) {
        const sysexLength = reader.readVlq();
        reader.seek(reader.position + sysexLength);
        continue;
      }

      const command = statusByte & 0xf0;
      const channel = statusByte & 0x0f;

      if (command === 0x90 || command === 0x80) {
        const note = reader.readUint8();
        const velocity = reader.readUint8();
        // Skip drum channel 10 (index 9) for cleaner piano playback.
        if (channel !== 9) {
          rawNotes.push({
            tick: currentTick,
            note,
            velocity,
            trackIndex,
            isNoteOn: command === 0x90 && velocity > 0,
          });
        }
      } else if (command === 0xb0) {
        const controller = reader.readUint8();
        const value = reader.readUint8();
        if (controller === 64 && channel !== 9) {
          rawSustain.push({ tick: currentTick, active: value >= 64 });
        }
      } else if (command === 0xa0 || command === 0xe0) {
        reader.seek(reader.position + 2);
      } else if (command === 0xc0 || command === 0xd0) {
        reader.seek(reader.position + 1);
      }
    }

    reader.seek(trackEnd);
  }

  const tempoMap = buildTempoMap(rawTempos, ticksPerBeat);

  // Pair Note On with Note Off events per (trackIndex, note).
  const openNotes = new Map<string, RawNoteEvent[]>();
  const pairedNotes: Array<{
    note: number;
    startTick: number;
    endTick: number;
    velocity: number;
    trackIndex: number;
  }> = [];

  for (const event of rawNotes) {
    const key = `${event.trackIndex}:${event.note}`;
    if (event.isNoteOn) {
      let stack = openNotes.get(key);
      if (!stack) {
        stack = [];
        openNotes.set(key, stack);
      }
      stack.push(event);
    } else {
      const stack = openNotes.get(key);
      const start = stack?.shift();
      if (start) {
        pairedNotes.push({
          note: start.note,
          startTick: start.tick,
          endTick: Math.max(start.tick + 1, event.tick),
          velocity: start.velocity / 127,
          trackIndex: start.trackIndex,
        });
      }
    }
  }

  // Group stats per track for UI inspection and default hand assignment.
  const trackBuckets = new Map<
    number,
    { notes: number[]; minNote: number; maxNote: number }
  >();
  for (const item of pairedNotes) {
    let bucket = trackBuckets.get(item.trackIndex);
    if (!bucket) {
      bucket = { notes: [], minNote: 127, maxNote: 0 };
      trackBuckets.set(item.trackIndex, bucket);
    }
    bucket.notes.push(item.note);
    if (item.note < bucket.minNote) bucket.minNote = item.note;
    if (item.note > bucket.maxNote) bucket.maxNote = item.note;
  }

  const tracks: MidiTrackInfo[] = [];
  const trackDefaultHand = new Map<number, HandAssignment>();
  const nonEmptyTracks = Array.from(trackBuckets.keys()).sort((a, b) => a - b);

  for (const idx of nonEmptyTracks) {
    const bucket = trackBuckets.get(idx);
    if (!bucket) continue;

    const avgPitch =
      bucket.notes.reduce((sum, pitch) => sum + pitch, 0) / bucket.notes.length;
    const rawName = trackNames.get(idx) || `Track ${idx + 1}`;
    const guessedByName = guessHandFromName(rawName);
    const defaultHand: HandAssignment =
      guessedByName ?? (avgPitch < MIDDLE_C ? 'left' : 'right');

    trackDefaultHand.set(idx, defaultHand);
    tracks.push({
      index: idx,
      name: rawName,
      noteCount: bucket.notes.length,
      minNote: bucket.minNote,
      maxNote: bucket.maxNote,
      defaultHand,
    });
  }

  // When a file has only a single note track, split hands cleanly at Middle C (60).
  const singleTrackMode = tracks.length === 1;

  const notes: MidiNoteEvent[] = pairedNotes
    .map((item) => {
      const startTime = tickToSeconds(item.startTick, tempoMap, ticksPerBeat);
      const endTime = tickToSeconds(item.endTick, tempoMap, ticksPerBeat);
      const hand: HandAssignment = singleTrackMode
        ? item.note < MIDDLE_C
          ? 'left'
          : 'right'
        : (trackDefaultHand.get(item.trackIndex) ??
          (item.note < MIDDLE_C ? 'left' : 'right'));

      return {
        note: item.note,
        startTime,
        duration: Math.max(0.05, endTime - startTime),
        velocity: Math.max(0.1, Math.min(1, item.velocity)),
        hand,
        trackIndex: item.trackIndex,
      };
    })
    .sort((a, b) => a.startTime - b.startTime || a.note - b.note);

  if (notes.length === 0) {
    throw new Error('This MIDI file contains no playable piano notes.');
  }

  const sustainEvents: MidiSustainEvent[] = rawSustain
    .map((ev) => ({
      time: tickToSeconds(ev.tick, tempoMap, ticksPerBeat),
      active: ev.active,
    }))
    .sort((a, b) => a.time - b.time);

  const duration = notes.reduce(
    (max, note) => Math.max(max, note.startTime + note.duration),
    0,
  );

  const firstTempo = tempoMap[0]?.bpm ?? 120;

  return {
    id: `imported-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanFileTitle(filename) || 'Untitled MIDI',
    composer: 'Imported MIDI',
    duration,
    bpm: firstTempo,
    ticksPerBeat,
    timeSignature,
    tracks,
    notes,
    sustainEvents,
    isDemo: false,
  };
}
