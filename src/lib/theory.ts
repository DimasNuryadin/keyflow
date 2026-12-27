const PITCH_NAMES = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export interface DetectedChord {
  symbol: string;
  rootName: string;
  rootPitchClass: number;
  quality: string;
  bassName: string | null;
  noteNames: string[];
}

export interface DetectedKey {
  tonicPitchClass: number;
  tonicName: string;
  mode: 'major' | 'minor';
  label: string;
}

export interface CircleOfFifthsItem {
  index: number;
  pitchClass: number;
  major: string;
  minor: string;
  minorPitchClass: number;
}

export const CIRCLE_OF_FIFTHS: CircleOfFifthsItem[] = [
  { index: 0, pitchClass: 0, major: 'C', minor: 'Am', minorPitchClass: 9 },
  { index: 1, pitchClass: 7, major: 'G', minor: 'Em', minorPitchClass: 4 },
  { index: 2, pitchClass: 2, major: 'D', minor: 'Bm', minorPitchClass: 11 },
  { index: 3, pitchClass: 9, major: 'A', minor: 'F#m', minorPitchClass: 6 },
  { index: 4, pitchClass: 4, major: 'E', minor: 'C#m', minorPitchClass: 1 },
  { index: 5, pitchClass: 11, major: 'B', minor: 'G#m', minorPitchClass: 8 },
  { index: 6, pitchClass: 6, major: 'F#', minor: 'Ebm', minorPitchClass: 3 },
  { index: 7, pitchClass: 1, major: 'Db', minor: 'Bbm', minorPitchClass: 10 },
  { index: 8, pitchClass: 8, major: 'Ab', minor: 'Fm', minorPitchClass: 5 },
  { index: 9, pitchClass: 3, major: 'Eb', minor: 'Cm', minorPitchClass: 0 },
  { index: 10, pitchClass: 10, major: 'Bb', minor: 'Gm', minorPitchClass: 7 },
  { index: 11, pitchClass: 5, major: 'F', minor: 'Dm', minorPitchClass: 2 },
];

interface ChordPattern {
  suffix: string;
  quality: string;
  intervals: number[];
}

const CHORD_PATTERNS: ChordPattern[] = [
  { suffix: '', quality: 'Major', intervals: [0, 4, 7] },
  { suffix: 'm', quality: 'Minor', intervals: [0, 3, 7] },
  { suffix: 'dim', quality: 'Diminished', intervals: [0, 3, 6] },
  { suffix: 'aug', quality: 'Augmented', intervals: [0, 4, 8] },
  { suffix: 'sus2', quality: 'Suspended 2nd', intervals: [0, 2, 7] },
  { suffix: 'sus4', quality: 'Suspended 4th', intervals: [0, 5, 7] },
  { suffix: '5', quality: 'Power', intervals: [0, 7] },
  { suffix: 'maj7', quality: 'Major 7th', intervals: [0, 4, 7, 11] },
  { suffix: '7', quality: 'Dominant 7th', intervals: [0, 4, 7, 10] },
  { suffix: 'm7', quality: 'Minor 7th', intervals: [0, 3, 7, 10] },
  { suffix: 'dim7', quality: 'Diminished 7th', intervals: [0, 3, 6, 9] },
  { suffix: 'm7b5', quality: 'Half-Dim 7th', intervals: [0, 3, 6, 10] },
  { suffix: '6', quality: 'Major 6th', intervals: [0, 4, 7, 9] },
  { suffix: 'm6', quality: 'Minor 6th', intervals: [0, 3, 7, 9] },
  { suffix: 'add9', quality: 'Add 9', intervals: [0, 2, 4, 7] },
];

// Simplified Krumhansl-Schmuckler key profiles for fast key detection.
const MAJOR_PROFILE = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];
const MINOR_PROFILE = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];

export function pitchClassToName(pitchClass: number): string {
  return PITCH_NAMES[((pitchClass % 12) + 12) % 12] ?? 'C';
}

/**
 * Detects the most likely chord symbol (including slash inversions)
 * from currently active MIDI note numbers.
 */
export function detectChord(midiNotes: number[]): DetectedChord | null {
  if (midiNotes.length < 2) return null;

  const sorted = [...midiNotes].sort((a, b) => a - b);
  const bassPitchClass = ((sorted[0]! % 12) + 12) % 12;
  const uniquePitchClasses = Array.from(new Set(sorted.map((n) => ((n % 12) + 12) % 12)));

  if (uniquePitchClasses.length < 2) return null;
  const noteSet = new Set(uniquePitchClasses);

  let bestMatch: { pattern: ChordPattern; root: number; score: number } | null = null;

  for (const root of uniquePitchClasses) {
    for (const pattern of CHORD_PATTERNS) {
      let matched = 0;
      for (const interval of pattern.intervals) {
        if (noteSet.has((root + interval) % 12)) {
          matched += 1;
        }
      }
      if (matched < pattern.intervals.length) continue;

      const extraNotes = uniquePitchClasses.length - pattern.intervals.length;
      if (extraNotes > 1) continue;

      // Favor root position slightly and prefer richer exact matches.
      const score =
        pattern.intervals.length * 10 -
        extraNotes * 4 +
        (root === bassPitchClass ? 3 : 0);

      if (!bestMatch || score > bestMatch.score) {
        bestMatch = { pattern, root, score };
      }
    }
  }

  if (!bestMatch) return null;

  const rootName = pitchClassToName(bestMatch.root);
  const bassName =
    bassPitchClass !== bestMatch.root ? pitchClassToName(bassPitchClass) : null;
  const symbol = bassName
    ? `${rootName}${bestMatch.pattern.suffix}/${bassName}`
    : `${rootName}${bestMatch.pattern.suffix}`;

  return {
    symbol,
    rootName,
    rootPitchClass: bestMatch.root,
    quality: bestMatch.pattern.quality,
    bassName,
    noteNames: uniquePitchClasses.map(pitchClassToName),
  };
}

/**
 * Estimates the overall key signature of a song using a weighted pitch-class
 * histogram matched against Major and Minor tonal profiles.
 */
export function detectSongKey(
  notes: Array<{ note: number; duration: number }>,
): DetectedKey {
  if (notes.length === 0) {
    return { tonicPitchClass: 0, tonicName: 'C', mode: 'major', label: 'C Major' };
  }

  const histogram = new Array<number>(12).fill(0);
  for (const n of notes) {
    const pc = ((n.note % 12) + 12) % 12;
    histogram[pc] = (histogram[pc] ?? 0) + Math.max(0.1, n.duration);
  }

  let bestScore = Number.NEGATIVE_INFINITY;
  let bestTonic = 0;
  let bestMode: 'major' | 'minor' = 'major';

  for (let tonic = 0; tonic < 12; tonic += 1) {
    let majorScore = 0;
    let minorScore = 0;

    for (let offset = 0; offset < 12; offset += 1) {
      const weight = histogram[(tonic + offset) % 12] ?? 0;
      majorScore += weight * (MAJOR_PROFILE[offset] ?? 0);
      minorScore += weight * (MINOR_PROFILE[offset] ?? 0);
    }

    if (majorScore > bestScore) {
      bestScore = majorScore;
      bestTonic = tonic;
      bestMode = 'major';
    }
    if (minorScore > bestScore) {
      bestScore = minorScore;
      bestTonic = tonic;
      bestMode = 'minor';
    }
  }

  const tonicName = pitchClassToName(bestTonic);
  return {
    tonicPitchClass: bestTonic,
    tonicName,
    mode: bestMode,
    label: `${tonicName} ${bestMode === 'major' ? 'Major' : 'Minor'}`,
  };
}

export interface PracticeDrill {
  id: string;
  label: string;
  hint: string;
  targetPitchClasses: number[];
}

const DRILL_TEMPLATES: Array<{
  label: (root: string) => string;
  hint: string;
  intervals: number[];
}> = [
  { label: (r) => `${r} Major`, hint: '1 · 3 · 5', intervals: [0, 4, 7] },
  { label: (r) => `${r} Minor`, hint: '1 · b3 · 5', intervals: [0, 3, 7] },
  { label: (r) => `${r}maj7`, hint: '1 · 3 · 5 · 7', intervals: [0, 4, 7, 11] },
  { label: (r) => `${r}m7`, hint: '1 · b3 · 5 · b7', intervals: [0, 3, 7, 10] },
  { label: (r) => `${r}7`, hint: '1 · 3 · 5 · b7', intervals: [0, 4, 7, 10] },
  { label: (r) => `${r}sus4`, hint: '1 · 4 · 5', intervals: [0, 5, 7] },
  { label: (r) => `${r}dim`, hint: '1 · b3 · b5', intervals: [0, 3, 6] },
];

const DRILL_ROOTS = [0, 2, 4, 5, 7, 9, 10, 3]; // C, D, E, F, G, A, Bb, Eb

export function createRandomDrill(excludeId?: string): PracticeDrill {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const root = DRILL_ROOTS[Math.floor(Math.random() * DRILL_ROOTS.length)] ?? 0;
    const template =
      DRILL_TEMPLATES[Math.floor(Math.random() * DRILL_TEMPLATES.length)] ??
      DRILL_TEMPLATES[0]!;
    const rootName = pitchClassToName(root);
    const id = `${root}-${template.hint}`;
    if (id !== excludeId) {
      return {
        id,
        label: template.label(rootName),
        hint: template.hint,
        targetPitchClasses: template.intervals.map((i) => (root + i) % 12),
      };
    }
  }

  return {
    id: '0-1-3-5',
    label: 'C Major',
    hint: '1 · 3 · 5',
    targetPitchClasses: [0, 4, 7],
  };
}
