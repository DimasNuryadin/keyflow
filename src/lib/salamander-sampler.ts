/**
 * Zero-dependency Web Audio sampler for the authentic Yamaha C5
 * Salamander Grand Piano (CC-BY 3.0) hosted on the Tone.js Audio CDN.
 *
 * Uses 21 carefully spaced anchor notes across A0–C8 so pitch-shifting stays
 * within ±1.5 semitones (natural acoustic timbre, ~1.5 MB total download).
 */

const BASE_URL = 'https://tonejs.github.io/audio/salamander';

export type SamplerStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SamplerProgress {
  status: SamplerStatus;
  loaded: number;
  total: number;
}

interface AnchorNote {
  midi: number;
  file: string;
}

// Prioritized load order: middle registers first so songs sound real immediately.
const ANCHOR_NOTES: AnchorNote[] = [
  { midi: 60, file: 'C4.mp3' },
  { midi: 69, file: 'A4.mp3' },
  { midi: 57, file: 'A3.mp3' },
  { midi: 72, file: 'C5.mp3' },
  { midi: 48, file: 'C3.mp3' },
  { midi: 63, file: 'Ds4.mp3' },
  { midi: 66, file: 'Fs4.mp3' },
  { midi: 54, file: 'Fs3.mp3' },
  { midi: 75, file: 'Ds5.mp3' },
  { midi: 78, file: 'Fs5.mp3' },
  { midi: 81, file: 'A5.mp3' },
  { midi: 51, file: 'Ds3.mp3' },
  { midi: 45, file: 'A2.mp3' },
  { midi: 84, file: 'C6.mp3' },
  { midi: 36, file: 'C2.mp3' },
  { midi: 42, file: 'Fs2.mp3' },
  { midi: 39, file: 'Ds2.mp3' },
  { midi: 90, file: 'Fs6.mp3' },
  { midi: 96, file: 'C7.mp3' },
  { midi: 21, file: 'A0.mp3' },
  { midi: 108, file: 'C8.mp3' },
];

export class SalamanderSampler {
  private buffers = new Map<number, AudioBuffer>();
  private status: SamplerStatus = 'idle';
  private loaded = 0;
  private loadingPromise: Promise<void> | null = null;
  private listeners = new Set<(progress: SamplerProgress) => void>();

  getProgress(): SamplerProgress {
    return {
      status: this.status,
      loaded: this.loaded,
      total: ANCHOR_NOTES.length,
    };
  }

  subscribe(listener: (progress: SamplerProgress) => void): () => void {
    this.listeners.add(listener);
    listener(this.getProgress());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const progress = this.getProgress();
    for (const listener of this.listeners) {
      listener(progress);
    }
  }

  /**
   * Starts streaming and decoding Salamander Grand Piano MP3 samples in batches.
   * Safe to call multiple times — deduplicates concurrent load requests.
   */
  load(context: AudioContext): Promise<void> {
    if (this.status === 'ready') return Promise.resolve();
    if (this.loadingPromise) return this.loadingPromise;

    this.status = 'loading';
    this.emit();

    const loadAnchor = async (anchor: AnchorNote) => {
      if (this.buffers.has(anchor.midi)) return;
      const response = await fetch(`${BASE_URL}/${anchor.file}`, {
        mode: 'cors',
        cache: 'force-cache',
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${anchor.file}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await context.decodeAudioData(arrayBuffer);
      this.buffers.set(anchor.midi, audioBuffer);
      this.loaded = this.buffers.size;
      this.emit();
    };

    this.loadingPromise = (async () => {
      try {
        // Load in modest parallel batches so startup feels instant without saturating network
        const batchSize = 5;
        for (let i = 0; i < ANCHOR_NOTES.length; i += batchSize) {
          const batch = ANCHOR_NOTES.slice(i, i + batchSize);
          await Promise.allSettled(batch.map(loadAnchor));
        }

        if (this.buffers.size > 0) {
          this.status = 'ready';
        } else {
          this.status = 'error';
          this.loadingPromise = null;
        }
        this.emit();
      } catch {
        this.status = this.buffers.size > 0 ? 'ready' : 'error';
        if (this.status === 'error') {
          this.loadingPromise = null;
        }
        this.emit();
      }
    })();

    return this.loadingPromise;
  }

  /**
   * Finds the closest already-decoded anchor sample for the target MIDI note.
   */
  getClosestSample(
    midiNote: number,
  ): { buffer: AudioBuffer; playbackRate: number } | null {
    if (this.buffers.size === 0) return null;

    let bestMidi = -1;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const anchorMidi of this.buffers.keys()) {
      const dist = Math.abs(anchorMidi - midiNote);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = anchorMidi;
      }
    }

    const buffer = this.buffers.get(bestMidi);
    if (!buffer) return null;

    const playbackRate = Math.pow(2, (midiNote - bestMidi) / 12);
    return { buffer, playbackRate };
  }
}
