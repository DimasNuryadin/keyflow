import {
  parseSoundFont2,
  type ParsedSoundFont,
  type Sf2PresetInfo,
  type Sf2Zone,
} from '@/lib/sf2-parser';

export interface CustomSf2Status {
  status: 'idle' | 'loading' | 'ready' | 'error';
  name: string | null;
  fileName: string | null;
  presetIndex: number;
  presets: Sf2PresetInfo[];
  error: string | null;
}

export interface PlayableSf2Layer {
  buffer: AudioBuffer;
  playbackRate: number;
  zone: Sf2Zone;
}

const EMPTY_STATUS: CustomSf2Status = {
  status: 'idle',
  name: null,
  fileName: null,
  presetIndex: 0,
  presets: [],
  error: null,
};

/**
 * Lazy Web Audio SoundFont 2 (`.sf2`) sampler.
 * Converts only the played sample slices into `AudioBuffer`s on demand and
 * caches them so even 100+ MB SoundFonts load rapidly with minimal RAM.
 */
export class CustomSf2Sampler {
  private soundFont: ParsedSoundFont | null = null;
  private presetIndex = 0;
  private bufferCache = new Map<string, AudioBuffer>();
  private status: CustomSf2Status = EMPTY_STATUS;
  private listeners = new Set<(status: CustomSf2Status) => void>();

  subscribe(listener: (status: CustomSf2Status) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot: CustomSf2Status = { ...this.status };
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  getStatus(): CustomSf2Status {
    return this.status;
  }

  isReady(): boolean {
    return this.status.status === 'ready' && this.soundFont !== null;
  }

  async loadFromFile(file: File): Promise<boolean> {
    this.status = {
      ...EMPTY_STATUS,
      status: 'loading',
      fileName: file.name,
    };
    this.emit();

    try {
      const arrayBuffer = await file.arrayBuffer();
      const parsed = parseSoundFont2(arrayBuffer, file.name);
      this.soundFont = parsed;
      this.presetIndex = parsed.defaultPresetIndex;
      this.bufferCache.clear();

      this.status = {
        status: 'ready',
        name: parsed.name,
        fileName: parsed.fileName,
        presetIndex: parsed.defaultPresetIndex,
        presets: parsed.presets.map(({ index, name, bank, program }) => ({
          index,
          name,
          bank,
          program,
        })),
        error: null,
      };
      this.emit();
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to parse SoundFont (.sf2) file.';
      this.soundFont = null;
      this.bufferCache.clear();
      this.status = {
        ...EMPTY_STATUS,
        status: 'error',
        fileName: file.name,
        error: message,
      };
      this.emit();
      return false;
    }
  }

  setPreset(index: number): void {
    if (!this.soundFont) return;
    if (index < 0 || index >= this.soundFont.presets.length) return;
    this.presetIndex = index;
    this.status = {
      ...this.status,
      presetIndex: index,
    };
    this.emit();
  }

  clear(): void {
    this.soundFont = null;
    this.presetIndex = 0;
    this.bufferCache.clear();
    this.status = EMPTY_STATUS;
    this.emit();
  }

  private getOrBuildBuffer(context: AudioContext, zone: Sf2Zone): AudioBuffer | null {
    const sf = this.soundFont;
    if (!sf) return null;

    const key = `${zone.sampleId}:${zone.start}:${zone.end}`;
    const existing = this.bufferCache.get(key);
    if (existing) return existing;

    const length = zone.end - zone.start;
    if (length <= 4) return null;

    const buffer = context.createBuffer(1, length, Math.max(8000, zone.sampleRate));
    const channel = buffer.getChannelData(0);
    const src = sf.samples;
    for (let i = 0; i < length; i += 1) {
      channel[i] = (src[zone.start + i] ?? 0) / 32768;
    }

    // Bound memory cache gracefully for huge multi-velocity SoundFonts
    if (this.bufferCache.size > 320) {
      const firstKey = this.bufferCache.keys().next().value;
      if (firstKey !== undefined) {
        this.bufferCache.delete(firstKey);
      }
    }

    this.bufferCache.set(key, buffer);
    return buffer;
  }

  /**
   * Matches active preset zones for a MIDI note + velocity (capped to 2 layers
   * for crisp stereo playback without choking dense Black MIDI passages).
   */
  getLayersForNote(
    context: AudioContext,
    midiNote: number,
    velocity: number,
  ): PlayableSf2Layer[] {
    const sf = this.soundFont;
    if (!sf) return [];
    const preset = sf.presets[this.presetIndex];
    if (!preset) return [];

    const midiVel = Math.max(1, Math.min(127, Math.round(velocity * 127)));
    const matching: Sf2Zone[] = [];

    for (const z of preset.zones) {
      if (
        midiNote >= z.loKey &&
        midiNote <= z.hiKey &&
        midiVel >= z.loVel &&
        midiVel <= z.hiVel
      ) {
        matching.push(z);
        if (matching.length >= 2) break;
      }
    }

    // Fallback to nearest key if the preset has gaps
    if (matching.length === 0) {
      let best: Sf2Zone | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const z of preset.zones) {
        const dist = Math.min(Math.abs(midiNote - z.loKey), Math.abs(midiNote - z.hiKey));
        if (dist < bestDist) {
          bestDist = dist;
          best = z;
        }
      }
      if (best) matching.push(best);
    }

    const layers: PlayableSf2Layer[] = [];
    for (const zone of matching) {
      const buffer = this.getOrBuildBuffer(context, zone);
      if (!buffer) continue;
      const semitones =
        midiNote -
        zone.rootKey +
        zone.coarseTune +
        (zone.fineTune + zone.pitchCorrectionCents) / 100;
      const playbackRate = Math.max(0.125, Math.min(8, Math.pow(2, semitones / 12)));
      layers.push({ buffer, playbackRate, zone });
    }
    return layers;
  }
}
