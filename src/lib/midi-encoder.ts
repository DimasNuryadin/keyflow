import type { MidiNoteEvent, MidiSong } from '@/types/midi';

/**
 * Zero-dependency Standard MIDI File (SMF Format 0) encoder.
 * Turns user-recorded live piano performances into downloadable `.mid` files
 * and playable Keyflow `MidiSong` objects.
 */

export interface RecordedRawNote {
  note: number;
  velocity: number; // 0..1
  startTime: number; // seconds
  duration: number; // seconds
}

function writeVarLen(value: number): number[] {
  let v = Math.max(0, Math.round(value));
  const bytes: number[] = [v & 0x7f];
  while ((v >>= 7) > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
  }
  return bytes;
}

function writeUint32BE(val: number): number[] {
  return [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
}

function writeUint16BE(val: number): number[] {
  return [(val >>> 8) & 0xff, val & 0xff];
}

export function encodeMidiBytes(notes: RecordedRawNote[], bpm = 120): Uint8Array {
  const ticksPerBeat = 480;
  const ticksPerSecond = (ticksPerBeat * Math.max(20, bpm)) / 60;
  const usPerBeat = Math.round(60_000_000 / Math.max(20, bpm));

  interface RawEvent {
    tick: number;
    data: number[];
  }

  const events: RawEvent[] = [
    // Set Tempo meta event (FF 51 03 tt tt tt)
    {
      tick: 0,
      data: [
        0xff,
        0x51,
        0x03,
        (usPerBeat >>> 16) & 0xff,
        (usPerBeat >>> 8) & 0xff,
        usPerBeat & 0xff,
      ],
    },
  ];

  for (const n of notes) {
    const startTick = Math.max(0, Math.round(n.startTime * ticksPerSecond));
    const endTick = Math.max(
      startTick + 1,
      Math.round((n.startTime + Math.max(0.05, n.duration)) * ticksPerSecond),
    );
    const midiNote = Math.max(0, Math.min(127, Math.round(n.note)));
    const vel = Math.max(1, Math.min(127, Math.round(n.velocity * 127)));
    events.push({ tick: startTick, data: [0x90, midiNote, vel] });
    events.push({ tick: endTick, data: [0x80, midiNote, 0x00] });
  }

  events.sort((a, b) => a.tick - b.tick);

  const trackData: number[] = [];
  let lastTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - lastTick);
    lastTick = ev.tick;
    trackData.push(...writeVarLen(delta), ...ev.data);
  }
  // End of Track meta event
  trackData.push(0x00, 0xff, 0x2f, 0x00);

  const header: number[] = [
    0x4d,
    0x54,
    0x68,
    0x64, // MThd
    ...writeUint32BE(6),
    ...writeUint16BE(0), // Format 0
    ...writeUint16BE(1), // 1 track
    ...writeUint16BE(ticksPerBeat),
  ];

  const trackHeader: number[] = [
    0x4d,
    0x54,
    0x72,
    0x6b, // MTrk
    ...writeUint32BE(trackData.length),
  ];

  return new Uint8Array([...header, ...trackHeader, ...trackData]);
}

export function buildSongFromRecording(
  rawNotes: RecordedRawNote[],
  title: string,
): MidiSong {
  const sorted = [...rawNotes].sort((a, b) => a.startTime - b.startTime);
  const firstStart = sorted[0]?.startTime ?? 0;

  let minNote = 127;
  let maxNote = 0;

  const notes: MidiNoteEvent[] = sorted.map((n, index) => {
    if (n.note < minNote) minNote = n.note;
    if (n.note > maxNote) maxNote = n.note;
    return {
      id: `rec-${index}`,
      note: n.note,
      velocity: Math.max(0.1, Math.min(1, n.velocity)),
      startTime: Math.max(0, n.startTime - firstStart),
      duration: Math.max(0.08, n.duration),
      trackIndex: 0,
      hand: n.note < 60 ? 'left' : 'right',
    };
  });

  const duration = notes.reduce((max, n) => Math.max(max, n.startTime + n.duration), 1);

  return {
    id: `recording-${Date.now()}`,
    title,
    composer: 'Recorded in Keyflow',
    bpm: 120,
    ticksPerBeat: 480,
    duration,
    timeSignature: [4, 4],
    tracks: [
      {
        index: 0,
        name: 'Recording',
        noteCount: notes.length,
        minNote: notes.length > 0 ? minNote : 60,
        maxNote: notes.length > 0 ? maxNote : 60,
        defaultHand: 'right',
      },
    ],
    notes,
    sustainEvents: [],
    isDemo: false,
  };
}

export function downloadMidiFile(bytes: Uint8Array, title: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'keyflow-recording';
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.mid`;
  anchor.click();
  URL.revokeObjectURL(url);
}
