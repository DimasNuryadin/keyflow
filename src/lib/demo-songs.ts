import type {
  HandAssignment,
  MidiNoteEvent,
  MidiSong,
  MidiSustainEvent,
  MidiTrackInfo,
} from '@/types/midi';

function buildTrackSummary(
  notes: MidiNoteEvent[],
  trackNames: Record<number, string>,
): MidiTrackInfo[] {
  const byTrack = new Map<
    number,
    { count: number; min: number; max: number; hand: HandAssignment }
  >();

  for (const n of notes) {
    const existing = byTrack.get(n.trackIndex);
    if (!existing) {
      byTrack.set(n.trackIndex, {
        count: 1,
        min: n.note,
        max: n.note,
        hand: n.hand,
      });
    } else {
      existing.count += 1;
      existing.min = Math.min(existing.min, n.note);
      existing.max = Math.max(existing.max, n.note);
    }
  }

  return Array.from(byTrack.entries())
    .sort(([a], [b]) => a - b)
    .map(([index, info]) => ({
      index,
      name: trackNames[index] ?? `Track ${index + 1}`,
      noteCount: info.count,
      minNote: info.min,
      maxNote: info.max,
      defaultHand: info.hand,
    }));
}

function finalizeDemoSong(params: {
  id: string;
  title: string;
  composer: string;
  bpm: number;
  timeSignature: [number, number];
  notes: MidiNoteEvent[];
  sustainEvents: MidiSustainEvent[];
  trackNames: Record<number, string>;
}): MidiSong {
  const sortedNotes = [...params.notes].sort(
    (a, b) => a.startTime - b.startTime || a.note - b.note,
  );
  const duration = sortedNotes.reduce(
    (max, n) => Math.max(max, n.startTime + n.duration),
    0,
  );

  return {
    id: params.id,
    title: params.title,
    composer: params.composer,
    duration,
    bpm: params.bpm,
    ticksPerBeat: 480,
    timeSignature: params.timeSignature,
    tracks: buildTrackSummary(sortedNotes, params.trackNames),
    notes: sortedNotes,
    sustainEvents: params.sustainEvents,
    isDemo: true,
  };
}

/**
 * Demo 1: Expressive C-minor nocturne with flowing left-hand arpeggios.
 * Great for testing sustain pedal aura and hand-split coloring.
 */
function createNocturnePrelude(): MidiSong {
  const bpm = 92;
  const beat = 60 / bpm;
  const notes: MidiNoteEvent[] = [];
  const sustainEvents: MidiSustainEvent[] = [];

  // Chord progression: Cm - Ab - Eb - Bb (2 cycles)
  const lhPatterns: number[][] = [
    [48, 55, 60, 63, 60, 55],
    [44, 51, 56, 60, 56, 51],
    [39, 46, 51, 55, 51, 46],
    [46, 53, 58, 62, 58, 53],
    [48, 55, 60, 63, 60, 55],
    [41, 48, 53, 56, 53, 48],
    [43, 50, 55, 59, 55, 50],
    [48, 55, 60, 63, 67, 60],
  ];

  const rhMelody: Array<
    Array<{ offset: number; note: number; dur: number; vel: number }>
  > = [
    [
      { offset: 0, note: 72, dur: 1.5, vel: 0.72 },
      { offset: 1.5, note: 74, dur: 0.5, vel: 0.65 },
      { offset: 2, note: 75, dur: 1.0, vel: 0.78 },
    ],
    [
      { offset: 0, note: 75, dur: 1.0, vel: 0.74 },
      { offset: 1, note: 72, dur: 1.5, vel: 0.68 },
      { offset: 2.5, note: 68, dur: 0.5, vel: 0.6 },
    ],
    [
      { offset: 0, note: 70, dur: 1.5, vel: 0.76 },
      { offset: 1.5, note: 72, dur: 0.5, vel: 0.64 },
      { offset: 2, note: 70, dur: 1.0, vel: 0.68 },
    ],
    [
      { offset: 0, note: 65, dur: 1.0, vel: 0.66 },
      { offset: 1, note: 70, dur: 1.0, vel: 0.72 },
      { offset: 2, note: 74, dur: 1.0, vel: 0.78 },
    ],
    [
      { offset: 0, note: 75, dur: 1.5, vel: 0.82 },
      { offset: 1.5, note: 77, dur: 0.5, vel: 0.74 },
      { offset: 2, note: 79, dur: 1.0, vel: 0.86 },
    ],
    [
      { offset: 0, note: 77, dur: 1.0, vel: 0.78 },
      { offset: 1, note: 75, dur: 0.5, vel: 0.68 },
      { offset: 1.5, note: 72, dur: 1.5, vel: 0.7 },
    ],
    [
      { offset: 0, note: 74, dur: 1.0, vel: 0.76 },
      { offset: 1, note: 71, dur: 1.0, vel: 0.68 },
      { offset: 2, note: 67, dur: 1.0, vel: 0.66 },
    ],
    [{ offset: 0, note: 72, dur: 3.0, vel: 0.8 }],
  ];

  lhPatterns.forEach((pattern, barIdx) => {
    const barStart = barIdx * 3 * beat;
    sustainEvents.push({ time: barStart, active: true });
    sustainEvents.push({ time: barStart + 2.88 * beat, active: false });

    pattern.forEach((note, step) => {
      notes.push({
        note,
        startTime: barStart + step * 0.5 * beat,
        duration: 0.48 * beat,
        velocity: step === 0 ? 0.64 : 0.46,
        hand: 'left',
        trackIndex: 0,
      });
    });

    const melody = rhMelody[barIdx] ?? [];
    for (const m of melody) {
      notes.push({
        note: m.note,
        startTime: barStart + m.offset * beat,
        duration: m.dur * beat * 0.94,
        velocity: m.vel,
        hand: 'right',
        trackIndex: 1,
      });
    }
  });

  return finalizeDemoSong({
    id: 'demo-nocturne',
    title: 'Nocturne Prelude',
    composer: 'Keyflow Original',
    bpm,
    timeSignature: [3, 4],
    notes,
    sustainEvents,
    trackNames: { 0: 'Left Hand', 1: 'Right Hand' },
  });
}

/**
 * Demo 2: High-energy virtuoso ostinato etude (inspired by rapid-fire showpieces).
 * Purpose-built to stress-test Keyflow's GPU visualizer and particle scaling.
 */
function createClockworkEtude(): MidiSong {
  const bpm = 152;
  const beat = 60 / bpm;
  const sixteenth = beat / 4;
  const notes: MidiNoteEvent[] = [];

  // Phase 1: Building single-note E repetition -> rising chromatic bursts
  for (let i = 0; i < 8; i += 1) {
    notes.push({
      note: 76, // E5
      startTime: i * 0.5 * beat,
      duration: 0.22 * beat,
      velocity: 0.65 + (i / 8) * 0.28,
      hand: 'right',
      trackIndex: 1,
    });
  }

  const baseBars = 4;
  const phase2Start = 4 * beat;
  const bassRoots = [40, 48, 45, 47]; // E - C - A - B
  const arpOffsets = [0, 7, 12, 16, 12, 7, 16, 19];

  for (let bar = 0; bar < baseBars; bar += 1) {
    const barStart = phase2Start + bar * 4 * beat;
    const root = bassRoots[bar] ?? 40;

    // Driving left-hand bass octave jumps
    for (let b = 0; b < 8; b += 1) {
      notes.push({
        note: b % 2 === 0 ? root : root + 12,
        startTime: barStart + b * 0.5 * beat,
        duration: 0.3 * beat,
        velocity: b % 2 === 0 ? 0.85 : 0.72,
        hand: 'left',
        trackIndex: 0,
      });
    }

    // Rapid right-hand sixteenth-note cascade
    for (let s = 0; s < 16; s += 1) {
      const offset = arpOffsets[s % arpOffsets.length] ?? 0;
      const pitch = 64 + offset + (bar % 2 === 1 && s >= 8 ? 3 : 0);
      notes.push({
        note: Math.min(96, pitch),
        startTime: barStart + s * sixteenth,
        duration: sixteenth * 0.85,
        velocity: s % 4 === 0 ? 0.96 : 0.74,
        hand: 'right',
        trackIndex: 1,
      });
    }
  }

  // Phase 3: Finale cascading chords
  const finaleStart = phase2Start + baseBars * 4 * beat;
  const runNotes = [76, 75, 74, 72, 71, 69, 67, 66, 64, 67, 71, 74, 76, 79, 83, 88];
  runNotes.forEach((pitch, idx) => {
    notes.push({
      note: pitch,
      startTime: finaleStart + idx * sixteenth,
      duration: sixteenth * 0.9,
      velocity: 0.82 + (idx / runNotes.length) * 0.16,
      hand: 'right',
      trackIndex: 1,
    });
    if (idx % 4 === 0) {
      notes.push({
        note: 40 + (idx >= 8 ? 7 : 0),
        startTime: finaleStart + idx * sixteenth,
        duration: beat * 0.8,
        velocity: 0.9,
        hand: 'left',
        trackIndex: 0,
      });
    }
  });

  // Final emphatic E minor chord
  const endTime = finaleStart + runNotes.length * sixteenth;
  for (const pitch of [40, 52, 64, 67, 71, 76, 88]) {
    notes.push({
      note: pitch,
      startTime: endTime,
      duration: 2.5 * beat,
      velocity: 0.95,
      hand: pitch < 60 ? 'left' : 'right',
      trackIndex: pitch < 60 ? 0 : 1,
    });
  }

  return finalizeDemoSong({
    id: 'demo-clockwork',
    title: 'Clockwork Etude (FX Test)',
    composer: 'Keyflow Original',
    bpm,
    timeSignature: [4, 4],
    notes,
    sustainEvents: [],
    trackNames: { 0: 'Left Hand', 1: 'Right Hand' },
  });
}

/**
 * Demo 3: Clean chord progression ideal for beginners and harmony practice.
 */
function createSunriseChords(): MidiSong {
  const bpm = 86;
  const beat = 60 / bpm;
  const notes: MidiNoteEvent[] = [];
  const sustainEvents: MidiSustainEvent[] = [];

  const progression: Array<{ bass: number[]; treble: number[] }> = [
    { bass: [48, 55], treble: [60, 64, 67, 72] }, // C
    { bass: [47, 55], treble: [62, 67, 71] }, // G/B
    { bass: [45, 52], treble: [60, 64, 67, 69] }, // Am7
    { bass: [41, 48], treble: [60, 64, 65, 69] }, // Fmaj7
    { bass: [50, 57], treble: [60, 62, 65, 69] }, // Dm7
    { bass: [43, 50], treble: [59, 62, 65, 67] }, // G7
    { bass: [48, 55], treble: [60, 64, 67, 72] }, // C
  ];

  progression.forEach((chord, idx) => {
    const start = idx * 4 * beat;
    sustainEvents.push({ time: start, active: true });
    sustainEvents.push({ time: start + 3.85 * beat, active: false });

    chord.bass.forEach((note) => {
      notes.push({
        note,
        startTime: start,
        duration: 3.6 * beat,
        velocity: 0.62,
        hand: 'left',
        trackIndex: 0,
      });
    });

    // Gentle staggered chord arpeggio + sustain
    chord.treble.forEach((note, step) => {
      notes.push({
        note,
        startTime: start + step * 0.25 * beat,
        duration: (3.4 - step * 0.25) * beat,
        velocity: 0.68 + step * 0.03,
        hand: 'right',
        trackIndex: 1,
      });
    });
  });

  return finalizeDemoSong({
    id: 'demo-sunrise',
    title: 'Sunrise Progression',
    composer: 'Keyflow Study',
    bpm,
    timeSignature: [4, 4],
    notes,
    sustainEvents,
    trackNames: { 0: 'Left Hand', 1: 'Right Hand' },
  });
}

let cachedDemos: MidiSong[] | null = null;

export function getDemoSongs(): MidiSong[] {
  if (!cachedDemos) {
    cachedDemos = [
      createClockworkEtude(),
      createNocturnePrelude(),
      createSunriseChords(),
    ];
  }
  return cachedDemos;
}
