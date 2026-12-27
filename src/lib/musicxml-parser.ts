import type {
  HandAssignment,
  MidiNoteEvent,
  MidiSong,
  MidiTrackInfo,
} from '@/types/midi';

const STEP_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function cleanTitle(raw: string): string {
  return raw
    .replace(/\.(musicxml|xml)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function getChildText(parent: Element, tagName: string): string | null {
  const el = parent.getElementsByTagName(tagName)[0];
  return el?.textContent?.trim() ?? null;
}

/**
 * Parses an uncompressed MusicXML (`.xml` / `.musicxml`) score into a Keyflow `MidiSong`.
 * Handles parts, divisions, tempo changes, time signatures, chords, rests,
 * `<backup>`/`<forward>`, multi-staff hand assignment, and tied notes.
 */
export function parseMusicXml(xmlText: string, filename = 'Untitled.musicxml'): MidiSong {
  if (typeof DOMParser === 'undefined') {
    throw new Error('MusicXML parsing requires a browser environment.');
  }

  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error('Invalid MusicXML file structure.');
  }

  const workTitle =
    getChildText(doc.documentElement, 'work-title') ||
    getChildText(doc.documentElement, 'movement-title') ||
    cleanTitle(filename) ||
    'Untitled Score';

  const creator =
    doc.querySelector('identification > creator[type="composer"]')?.textContent?.trim() ||
    doc.querySelector('identification > creator')?.textContent?.trim() ||
    'MusicXML Score';

  const partNameMap = new Map<string, string>();
  const scoreParts = Array.from(doc.getElementsByTagName('score-part'));
  for (const sp of scoreParts) {
    const id = sp.getAttribute('id');
    const name = getChildText(sp, 'part-name');
    if (id && name) {
      partNameMap.set(id, name);
    }
  }

  const parts = Array.from(doc.getElementsByTagName('part'));
  if (parts.length === 0) {
    throw new Error('No <part> elements found in MusicXML file.');
  }

  const notes: MidiNoteEvent[] = [];
  let initialBpm = 120;
  let hasCapturedTempo = false;
  let timeSignature: [number, number] = [4, 4];
  let hasCapturedTimeSig = false;

  const trackMeta = new Map<
    number,
    { name: string; min: number; max: number; count: number; hand: HandAssignment }
  >();

  parts.forEach((part, partIdx) => {
    const partId = part.getAttribute('id') ?? `P${partIdx + 1}`;
    const partLabel = partNameMap.get(partId) ?? `Part ${partIdx + 1}`;

    let divisions = 1;
    let bpm = initialBpm;
    let currentTime = 0;
    let lastNoteStart = 0;
    let maxMeasureTime = 0;

    // Tracks open tied notes keyed by `${staff}:${midiNote}`
    const openTies = new Map<string, MidiNoteEvent>();

    const measures = Array.from(part.getElementsByTagName('measure'));
    for (const measure of measures) {
      let measureCursor = maxMeasureTime;
      const measureStart = maxMeasureTime;
      currentTime = measureStart;
      lastNoteStart = measureStart;

      for (const child of Array.from(measure.children)) {
        const tag = child.tagName;

        if (tag === 'attributes') {
          const divText = getChildText(child, 'divisions');
          if (divText) {
            const parsedDiv = Number.parseFloat(divText);
            if (Number.isFinite(parsedDiv) && parsedDiv > 0) divisions = parsedDiv;
          }

          if (!hasCapturedTimeSig) {
            const beatsText = getChildText(child, 'beats');
            const beatTypeText = getChildText(child, 'beat-type');
            if (beatsText && beatTypeText) {
              const beats = Number.parseInt(beatsText, 10);
              const beatType = Number.parseInt(beatTypeText, 10);
              if (beats > 0 && beatType > 0) {
                timeSignature = [beats, beatType];
                hasCapturedTimeSig = true;
              }
            }
          }
          continue;
        }

        if (tag === 'direction') {
          const soundEl = child.getElementsByTagName('sound')[0];
          const tempoAttr = soundEl?.getAttribute('tempo');
          if (tempoAttr) {
            const parsedTempo = Number.parseFloat(tempoAttr);
            if (Number.isFinite(parsedTempo) && parsedTempo > 10) {
              bpm = parsedTempo;
              if (!hasCapturedTempo) {
                initialBpm = Math.round(parsedTempo * 10) / 10;
                hasCapturedTempo = true;
              }
            }
          }
          continue;
        }

        if (tag === 'sound') {
          const tempoAttr = child.getAttribute('tempo');
          if (tempoAttr) {
            const parsedTempo = Number.parseFloat(tempoAttr);
            if (Number.isFinite(parsedTempo) && parsedTempo > 10) {
              bpm = parsedTempo;
              if (!hasCapturedTempo) {
                initialBpm = Math.round(parsedTempo * 10) / 10;
                hasCapturedTempo = true;
              }
            }
          }
          continue;
        }

        if (tag === 'backup') {
          const durText = getChildText(child, 'duration');
          const durDivs = durText ? Number.parseFloat(durText) : 0;
          const seconds = (durDivs / divisions) * (60 / bpm);
          currentTime = Math.max(measureStart, currentTime - seconds);
          continue;
        }

        if (tag === 'forward') {
          const durText = getChildText(child, 'duration');
          const durDivs = durText ? Number.parseFloat(durText) : 0;
          const seconds = (durDivs / divisions) * (60 / bpm);
          currentTime += seconds;
          if (currentTime > measureCursor) measureCursor = currentTime;
          continue;
        }

        if (tag !== 'note') continue;

        // Ignore grace notes without rhythmic duration
        if (child.getElementsByTagName('grace').length > 0) continue;

        const isChord = child.getElementsByTagName('chord').length > 0;
        const isRest = child.getElementsByTagName('rest').length > 0;
        const durText = getChildText(child, 'duration');
        const durDivs = durText ? Number.parseFloat(durText) : 0;
        const durationSeconds = Math.max(0.05, (durDivs / divisions) * (60 / bpm));

        const noteStart = isChord ? lastNoteStart : currentTime;

        if (!isRest) {
          const pitchEl = child.getElementsByTagName('pitch')[0];
          if (pitchEl) {
            const step = getChildText(pitchEl, 'step') ?? 'C';
            const alterText = getChildText(pitchEl, 'alter');
            const octaveText = getChildText(pitchEl, 'octave');
            const alter = alterText ? Number.parseInt(alterText, 10) : 0;
            const octave = octaveText ? Number.parseInt(octaveText, 10) : 4;
            const semitone = STEP_TO_SEMITONE[step] ?? 0;
            const midiNote = Math.max(
              21,
              Math.min(108, (octave + 1) * 12 + semitone + alter),
            );

            const staffText = getChildText(child, 'staff');
            const staffNum = staffText ? Number.parseInt(staffText, 10) : 1;
            const hand: HandAssignment =
              staffNum >= 2
                ? 'left'
                : parts.length > 1
                  ? partIdx === 0
                    ? 'right'
                    : 'left'
                  : midiNote < 60
                    ? 'left'
                    : 'right';

            const trackIndex = parts.length === 1 ? (hand === 'left' ? 0 : 1) : partIdx;
            const tieEls = Array.from(child.getElementsByTagName('tie'));
            const tieStart = tieEls.some((t) => t.getAttribute('type') === 'start');
            const tieStop = tieEls.some((t) => t.getAttribute('type') === 'stop');
            const tieKey = `${staffNum}:${midiNote}`;

            if (tieStop && openTies.has(tieKey)) {
              const prev = openTies.get(tieKey)!;
              prev.duration += durationSeconds;
              if (!tieStart) {
                openTies.delete(tieKey);
              }
            } else {
              const noteEvent: MidiNoteEvent = {
                note: midiNote,
                startTime: noteStart,
                duration: durationSeconds,
                velocity: hand === 'right' ? 0.78 : 0.64,
                hand,
                trackIndex,
              };
              notes.push(noteEvent);
              if (tieStart) {
                openTies.set(tieKey, noteEvent);
              }

              const meta = trackMeta.get(trackIndex);
              const label =
                parts.length === 1
                  ? hand === 'left'
                    ? 'Left Hand'
                    : 'Right Hand'
                  : partLabel;
              if (!meta) {
                trackMeta.set(trackIndex, {
                  name: label,
                  min: midiNote,
                  max: midiNote,
                  count: 1,
                  hand,
                });
              } else {
                meta.count += 1;
                if (midiNote < meta.min) meta.min = midiNote;
                if (midiNote > meta.max) meta.max = midiNote;
              }
            }
          }
        }

        if (!isChord) {
          lastNoteStart = currentTime;
          currentTime += durationSeconds;
          if (currentTime > measureCursor) measureCursor = currentTime;
        }
      }

      maxMeasureTime = measureCursor;
    }
  });

  if (notes.length === 0) {
    throw new Error('This MusicXML file contains no playable notes.');
  }

  notes.sort((a, b) => a.startTime - b.startTime || a.note - b.note);

  const tracks: MidiTrackInfo[] = Array.from(trackMeta.entries())
    .sort(([a], [b]) => a - b)
    .map(([index, m]) => ({
      index,
      name: m.name,
      noteCount: m.count,
      minNote: m.min,
      maxNote: m.max,
      defaultHand: m.hand,
    }));

  const duration = notes.reduce((max, n) => Math.max(max, n.startTime + n.duration), 0);

  return {
    id: `musicxml-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: workTitle,
    composer: creator,
    duration,
    bpm: initialBpm,
    ticksPerBeat: 480,
    timeSignature,
    tracks,
    notes,
    sustainEvents: [],
    isDemo: false,
  };
}
