import { midiToFrequency } from '@/lib/music';
import { SalamanderSampler, type SamplerProgress } from '@/lib/salamander-sampler';
import { CustomSf2Sampler, type CustomSf2Status } from '@/lib/sf2-sampler';

/**
 * Available piano instrument presets in Keyflow.
 * `salamander` uses real recorded Yamaha C5 Grand Piano MP3 samples;
 * `customSf2` plays any user-uploaded SoundFont 2 (`.sf2`) instrument;
 * all other voices are zero-download synthesized presets for instant playback.
 */
export type PianoVoiceId =
  | 'salamander'
  | 'customSf2'
  | 'concertGrand'
  | 'brightGrand'
  | 'warmGrand'
  | 'felt'
  | 'upright'
  | 'honkyTonk'
  | 'harpsichord'
  | 'rhodes'
  | 'wurlitzer'
  | 'celesta';

export interface PianoVoicePreset {
  id: PianoVoiceId;
  labelId: string;
  labelEn: string;
  descriptionId: string;
  descriptionEn: string;
  defaultReverb: number;
  isSampled?: boolean;
}

export const PIANO_VOICE_PRESETS: PianoVoicePreset[] = [
  {
    id: 'salamander',
    labelId: 'Real Grand (Yamaha C5)',
    labelEn: 'Real Grand (Yamaha C5)',
    descriptionId: 'Rekaman studio piano grand asli · Salamander (~1.5 MB)',
    descriptionEn: 'Real studio-sampled acoustic grand · Salamander (~1.5 MB)',
    defaultReverb: 0.24,
    isSampled: true,
  },
  {
    id: 'concertGrand',
    labelId: 'Concert Grand',
    labelEn: 'Concert Grand',
    descriptionId: 'Gaya Steinway hangat, dalam, dan kaya harmonik',
    descriptionEn: 'Steinway-style warm, deep grand with rich harmonics',
    defaultReverb: 0.28,
  },
  {
    id: 'brightGrand',
    labelId: 'Stage Grand',
    labelEn: 'Stage Grand',
    descriptionId: 'Gaya Yamaha cerah & tajam untuk lagu cepat',
    descriptionEn: 'Bright Yamaha-style punch ideal for virtuoso runs',
    defaultReverb: 0.22,
  },
  {
    id: 'warmGrand',
    labelId: 'Mellow Grand',
    labelEn: 'Mellow Grand',
    descriptionId: 'Gaya Bösendorfer bulat, gelap & resonansi panjang',
    descriptionEn: 'Bösendorfer-style dark, velvety tone with long sustain',
    defaultReverb: 0.34,
  },
  {
    id: 'felt',
    labelId: 'Felt Piano',
    labelEn: 'Felt Piano',
    descriptionId: 'Lembut, intim, sinematik (cocok untuk Yiruma)',
    descriptionEn: 'Soft, intimate muted felt ideal for emotional pieces',
    defaultReverb: 0.42,
  },
  {
    id: 'upright',
    labelId: 'Studio Upright',
    labelEn: 'Studio Upright',
    descriptionId: 'Hangat berkayu dengan resonansi ruang kecil',
    descriptionEn: 'Warm woody character with compact room resonance',
    defaultReverb: 0.16,
  },
  {
    id: 'honkyTonk',
    labelId: 'Honky-Tonk',
    labelEn: 'Honky-Tonk',
    descriptionId: 'Piano vintage detuned untuk ragtime, jazz & retro',
    descriptionEn: 'Classic detuned saloon upright for ragtime & vintage jazz',
    defaultReverb: 0.2,
  },
  {
    id: 'harpsichord',
    labelId: 'Harpsichord',
    labelEn: 'Harpsichord',
    descriptionId: 'Petikan senar Baroque cerah (cocok untuk Bach & klasik)',
    descriptionEn: 'Crisp plucked Baroque strings ideal for Bach & classics',
    defaultReverb: 0.26,
  },
  {
    id: 'rhodes',
    labelId: 'Electric Rhodes',
    labelEn: 'Electric Rhodes',
    descriptionId: 'Electric piano klasik dengan bell-tine & tremolo',
    descriptionEn: 'Classic electric piano with bell tine & subtle tremolo',
    defaultReverb: 0.3,
  },
  {
    id: 'wurlitzer',
    labelId: 'Wurlitzer EP',
    labelEn: 'Wurlitzer EP',
    descriptionId: 'Electric reed piano hangat & punchy gaya soul/pop',
    descriptionEn: 'Warm barky reed electric piano for soul, lo-fi & pop',
    defaultReverb: 0.26,
  },
  {
    id: 'celesta',
    labelId: 'Celesta',
    labelEn: 'Celesta',
    descriptionId: 'Kilau kristal jernih seperti kotak musik',
    descriptionEn: 'Sparkling crystalline bell chime like a music box',
    defaultReverb: 0.48,
  },
];

interface ActiveVoice {
  stop: (releaseSeconds?: number) => void;
  endAt: number;
}

const MAX_PLAYBACK_VOICES = 36;
const LIGHT_VOICE_THRESHOLD = 16;

function createHallImpulse(
  context: AudioContext,
  seconds = 2.0,
  decay = 2.5,
): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const impulse = context.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      const envelope = Math.pow(1 - progress, decay);
      data[i] = (Math.random() * 2 - 1) * envelope * 0.32;
    }
  }
  return impulse;
}

/**
 * Polyphonic Web Audio piano engine engineered to stay responsive even on
 * 40,000+ note Black MIDI files (`rush_e_real.mid`).
 * - Hardware-scheduled envelopes (zero JS `setTimeout` churn)
 * - Strict polyphony cap with oldest-voice stealing
 * - Automatic lightweight synthesis tier when voice count spikes
 */
export class PianoAudioEngine {
  private context: AudioContext | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private sampler = new SalamanderSampler();
  private customSf2 = new CustomSf2Sampler();
  private hammerNoise: AudioBuffer | null = null;
  private liveVoices = new Map<number, ActiveVoice>();
  private playbackVoices: ActiveVoice[] = [];
  private enabled = true;
  private reverbMix = 0.28;
  private voiceId: PianoVoiceId = 'salamander';

  private ensureContext(): {
    context: AudioContext;
    dryGain: GainNode;
    wetGain: GainNode;
  } | null {
    if (typeof window === 'undefined') return null;

    if (!this.context) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = createHallImpulse(ctx);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      const master = ctx.createGain();
      master.gain.value = 0.44;

      dry.gain.value = 1 - this.reverbMix * 0.35;
      wet.gain.value = this.reverbMix;

      dry.connect(compressor);
      wet.connect(convolver);
      convolver.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      if (typeof ctx.createMediaStreamDestination === 'function') {
        const dest = ctx.createMediaStreamDestination();
        master.connect(dest);
        this.streamDest = dest;
      }

      const noiseLen = Math.floor(ctx.sampleRate * 0.035);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const channel = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i += 1) {
        channel[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / noiseLen, 1.5);
      }

      this.context = ctx;
      this.dryGain = dry;
      this.wetGain = wet;
      this.masterGain = master;
      this.hammerNoise = noiseBuf;
    }

    if (this.context.state === 'suspended') {
      void this.context.resume();
    }

    if (this.voiceId === 'salamander') {
      void this.sampler.load(this.context);
    }

    return this.dryGain && this.wetGain
      ? { context: this.context, dryGain: this.dryGain, wetGain: this.wetGain }
      : null;
  }

  private prunePlaybackVoices(now: number): void {
    while (
      this.playbackVoices.length > 0 &&
      (this.playbackVoices[0]?.endAt ?? 0) <= now
    ) {
      this.playbackVoices.shift();
    }
    while (this.playbackVoices.length >= MAX_PLAYBACK_VOICES) {
      const oldest = this.playbackVoices.shift();
      oldest?.stop(0.035);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    }
  }

  setVoice(voiceId: PianoVoiceId): void {
    this.voiceId = voiceId;
    if (voiceId === 'salamander') {
      const engine = this.ensureContext();
      if (engine) {
        void this.sampler.load(engine.context);
      }
    }
  }

  subscribeSampler(listener: (progress: SamplerProgress) => void): () => void {
    return this.sampler.subscribe(listener);
  }

  subscribeCustomSf2(listener: (status: CustomSf2Status) => void): () => void {
    return this.customSf2.subscribe(listener);
  }

  async loadCustomSoundFont(file: File): Promise<boolean> {
    this.ensureContext();
    const ok = await this.customSf2.loadFromFile(file);
    if (ok) {
      this.voiceId = 'customSf2';
    }
    return ok;
  }

  setCustomSf2Preset(index: number): void {
    this.customSf2.setPreset(index);
  }

  clearCustomSoundFont(): void {
    this.customSf2.clear();
    if (this.voiceId === 'customSf2') {
      this.voiceId = 'salamander';
    }
  }

  loadRealGrandSamples(): Promise<void> {
    const engine = this.ensureContext();
    if (!engine) return Promise.resolve();
    return this.sampler.load(engine.context);
  }

  getVoice(): PianoVoiceId {
    return this.voiceId;
  }

  /**
   * Returns a live stereo MediaStream containing all audio played by Keyflow
   * (MIDI playback, QWERTY, Web MIDI, and metronome) for WebM video recording.
   */
  getAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.streamDest?.stream ?? null;
  }

  setReverbMix(mix: number): void {
    this.reverbMix = Math.max(0, Math.min(0.8, mix));
    if (this.dryGain && this.wetGain && this.context) {
      const now = this.context.currentTime;
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.35, now, 0.03);
      this.wetGain.gain.setTargetAtTime(this.reverbMix, now, 0.03);
    }
  }

  private spawnVoice(
    midiNote: number,
    velocity: number,
    autoDurationSeconds?: number,
  ): ActiveVoice | null {
    const engine = this.ensureContext();
    if (!engine) return null;

    const { context, dryGain, wetGain } = engine;
    const now = context.currentTime;
    const isDensePlayback =
      autoDurationSeconds !== undefined &&
      this.playbackVoices.length >= LIGHT_VOICE_THRESHOLD;

    const freq = midiToFrequency(midiNote);
    const vel = Math.max(0.06, Math.min(1, velocity));
    const pitchNorm = Math.max(0, Math.min(1, (midiNote - 21) / 87));
    const voice = this.voiceId;

    // Route through user-uploaded SoundFont 2 (`.sf2`) instrument when ready
    if (voice === 'customSf2' && this.customSf2.isReady()) {
      const layers = this.customSf2.getLayersForNote(context, midiNote, vel);
      if (layers.length > 0) {
        const sources: AudioBufferSourceNode[] = [];
        const envs: GainNode[] = [];
        let maxEnd = now + 0.5;
        let maxRelease = 0.25;
        const layerScale = layers.length > 1 ? 0.68 : 1;

        for (const layer of layers) {
          const { buffer, playbackRate, zone } = layer;
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.setValueAtTime(playbackRate, now);

          const hasLoop =
            (zone.sampleMode === 1 || zone.sampleMode === 3) &&
            zone.loopEnd > zone.loopStart + 16;
          if (hasLoop) {
            source.loop = true;
            source.loopStart = (zone.loopStart - zone.start) / zone.sampleRate;
            source.loopEnd = (zone.loopEnd - zone.start) / zone.sampleRate;
          }

          const env = context.createGain();
          const peakGain = Math.min(0.95, (0.28 + vel * 0.68) * layerScale);
          const naturalDur = hasLoop
            ? (autoDurationSeconds ?? 6) + zone.releaseSec
            : Math.min(buffer.duration / Math.max(0.25, playbackRate), 8);
          const endAt =
            autoDurationSeconds !== undefined
              ? now +
                Math.min(
                  naturalDur,
                  Math.max(0.08, autoDurationSeconds) + zone.releaseSec,
                )
              : now + naturalDur;

          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(
            peakGain,
            now + Math.max(0.003, Math.min(0.15, zone.attackSec)),
          );
          if (zone.sustainLevel < 0.99) {
            env.gain.exponentialRampToValueAtTime(
              Math.max(0.0001, peakGain * zone.sustainLevel),
              now + Math.min(1.8, zone.attackSec + zone.decaySec),
            );
          }

          if (autoDurationSeconds !== undefined) {
            const holdUntil = now + Math.max(0.05, autoDurationSeconds);
            env.gain.setValueAtTime(
              Math.max(0.0001, peakGain * Math.max(0.25, zone.sustainLevel)),
              holdUntil,
            );
            env.gain.exponentialRampToValueAtTime(0.0001, endAt);
          } else if (!hasLoop) {
            env.gain.exponentialRampToValueAtTime(0.0001, endAt);
          }

          if (typeof context.createStereoPanner === 'function' && zone.pan !== 0) {
            const panner = context.createStereoPanner();
            panner.pan.setValueAtTime(zone.pan, now);
            source.connect(env);
            env.connect(panner);
            panner.connect(dryGain);
            if (!isDensePlayback || Math.random() < 0.55) {
              panner.connect(wetGain);
            }
          } else {
            source.connect(env);
            env.connect(dryGain);
            if (!isDensePlayback || Math.random() < 0.55) {
              env.connect(wetGain);
            }
          }

          source.start(now);
          source.stop(endAt + 0.04);
          sources.push(source);
          envs.push(env);
          if (endAt + 0.04 > maxEnd) maxEnd = endAt + 0.04;
          if (zone.releaseSec > maxRelease) maxRelease = zone.releaseSec;
        }

        let stopped = false;
        return {
          endAt: maxEnd,
          stop: (releaseSeconds = maxRelease) => {
            if (stopped) return;
            stopped = true;
            const releaseAt = context.currentTime;
            const rel = Math.max(0.04, Math.min(1.5, releaseSeconds));
            for (let i = 0; i < envs.length; i += 1) {
              const e = envs[i]!;
              const s = sources[i]!;
              e.gain.cancelScheduledValues(releaseAt);
              e.gain.setValueAtTime(Math.max(0.0001, e.gain.value), releaseAt);
              e.gain.exponentialRampToValueAtTime(0.0001, releaseAt + rel);
              try {
                s.stop(releaseAt + rel + 0.03);
              } catch {
                // Already stopped.
              }
            }
          },
        };
      }
    }

    // Route through real sampled Yamaha C5 Salamander Grand Piano when ready
    if (voice === 'salamander') {
      const sample = this.sampler.getClosestSample(midiNote);
      if (sample) {
        const source = context.createBufferSource();
        source.buffer = sample.buffer;
        source.playbackRate.setValueAtTime(sample.playbackRate, now);

        const env = context.createGain();
        const peakGain = Math.min(0.95, 0.25 + vel * 0.72);
        const maxSampleDur = Math.min(
          sample.buffer.duration / Math.max(0.25, sample.playbackRate),
          autoDurationSeconds !== undefined ? autoDurationSeconds + 0.45 : 6.5,
        );

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peakGain, now + 0.006);
        if (autoDurationSeconds !== undefined) {
          const holdUntil = now + Math.max(0.06, autoDurationSeconds);
          env.gain.setValueAtTime(peakGain * 0.88, holdUntil);
          env.gain.exponentialRampToValueAtTime(0.0001, now + maxSampleDur);
        }

        source.connect(env);
        env.connect(dryGain);
        if (!isDensePlayback || Math.random() < 0.55) {
          env.connect(wetGain);
        }

        source.start(now);
        const maxEnd = now + maxSampleDur + 0.04;
        source.stop(maxEnd);

        let stopped = false;
        return {
          endAt: maxEnd,
          stop: (releaseSeconds = 0.28) => {
            if (stopped) return;
            stopped = true;
            const releaseAt = context.currentTime;
            env.gain.cancelScheduledValues(releaseAt);
            env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), releaseAt);
            env.gain.exponentialRampToValueAtTime(0.0001, releaseAt + releaseSeconds);
            try {
              source.stop(releaseAt + releaseSeconds + 0.03);
            } catch {
              // Sample finished naturally.
            }
          },
        };
      }
      void this.sampler.load(context);
    }

    let baseDecay = 2.6 - pitchNorm * 1.6;
    let attackTime = 0.008;
    let cutoffBase = 680 + vel * 6200 + pitchNorm * 1900;
    let cutoffTail = 380 + pitchNorm * 950;
    let unisonDetune = 1.6;
    let osc1Type: OscillatorType = 'triangle';
    let osc2Mult = 2.001;
    let osc2Level = 0.26 * vel;
    let osc3Mult = 3.004;
    let osc3Level = 0.09 * vel;
    let hammerLevel = 0.1 * vel;
    let tremoloDepth = 0;

    if (voice === 'brightGrand') {
      baseDecay = 2.3 - pitchNorm * 1.35;
      attackTime = 0.004;
      cutoffBase = 1200 + vel * 8200 + pitchNorm * 2200;
      cutoffTail = 640 + pitchNorm * 1300;
      unisonDetune = 2.1;
      osc1Type = 'sawtooth';
      osc2Level = 0.32 * vel;
      osc3Level = 0.14 * vel;
      hammerLevel = 0.13 * vel;
    } else if (voice === 'felt') {
      baseDecay = 3.1 - pitchNorm * 1.65;
      attackTime = 0.022;
      cutoffBase = 420 + vel * 1450 + pitchNorm * 650;
      cutoffTail = 240 + pitchNorm * 380;
      unisonDetune = 0.9;
      osc1Type = 'sine';
      osc2Level = 0.14 * vel;
      osc3Level = 0.03 * vel;
      hammerLevel = 0.12 * vel;
    } else if (voice === 'upright') {
      baseDecay = 2.0 - pitchNorm * 1.15;
      attackTime = 0.011;
      cutoffBase = 620 + vel * 3800 + pitchNorm * 1100;
      cutoffTail = 340 + pitchNorm * 680;
      unisonDetune = 3.2;
      osc1Type = 'triangle';
      osc2Level = 0.24 * vel;
      osc3Level = 0.1 * vel;
      hammerLevel = 0.1 * vel;
    } else if (voice === 'rhodes') {
      baseDecay = 3.1 - pitchNorm * 1.4;
      attackTime = 0.009;
      cutoffBase = 550 + vel * 2600 + pitchNorm * 1200;
      cutoffTail = 420 + pitchNorm * 700;
      unisonDetune = 0.8;
      osc1Type = 'sine';
      osc2Mult = 4.0;
      osc2Level = 0.14 * vel;
      osc3Mult = 2.0;
      osc3Level = 0.18 * vel;
      hammerLevel = 0.04 * vel;
      tremoloDepth = isDensePlayback ? 0 : 0.22;
    } else if (voice === 'warmGrand') {
      baseDecay = 3.4 - pitchNorm * 1.65;
      attackTime = 0.014;
      cutoffBase = 520 + vel * 2400 + pitchNorm * 950;
      cutoffTail = 280 + pitchNorm * 520;
      unisonDetune = 1.4;
      osc1Type = 'triangle';
      osc2Mult = 2.0005;
      osc2Level = 0.18 * vel;
      osc3Mult = 3.001;
      osc3Level = 0.04 * vel;
      hammerLevel = 0.06 * vel;
    } else if (voice === 'honkyTonk') {
      baseDecay = 2.1 - pitchNorm * 1.1;
      attackTime = 0.006;
      cutoffBase = 1100 + vel * 5800 + pitchNorm * 1800;
      cutoffTail = 520 + pitchNorm * 900;
      unisonDetune = 14.5;
      osc1Type = 'sawtooth';
      osc2Mult = 2.007;
      osc2Level = 0.28 * vel;
      osc3Mult = 3.011;
      osc3Level = 0.12 * vel;
      hammerLevel = 0.14 * vel;
    } else if (voice === 'harpsichord') {
      baseDecay = 1.5 - pitchNorm * 0.75;
      attackTime = 0.002;
      cutoffBase = 3600 + vel * 7200 + pitchNorm * 2200;
      cutoffTail = 1400 + pitchNorm * 1100;
      unisonDetune = 2.4;
      osc1Type = 'sawtooth';
      osc2Mult = 2.0;
      osc2Level = 0.36 * vel;
      osc3Mult = 4.0;
      osc3Level = 0.16 * vel;
      hammerLevel = 0.18 * vel;
    } else if (voice === 'wurlitzer') {
      baseDecay = 2.7 - pitchNorm * 1.25;
      attackTime = 0.005;
      cutoffBase = 780 + vel * 3400 + pitchNorm * 1300;
      cutoffTail = 420 + pitchNorm * 720;
      unisonDetune = 1.8;
      osc1Type = 'square';
      osc2Mult = 2.0;
      osc2Level = 0.14 * vel;
      osc3Mult = 3.0;
      osc3Level = 0.08 * vel;
      hammerLevel = 0.07 * vel;
      tremoloDepth = isDensePlayback ? 0 : 0.34;
    } else if (voice === 'celesta') {
      baseDecay = 2.4 - pitchNorm * 1.0;
      attackTime = 0.003;
      cutoffBase = 4800 + vel * 5500;
      cutoffTail = 2800;
      unisonDetune = 1.1;
      osc1Type = 'sine';
      osc2Mult = 3.0;
      osc2Level = 0.22 * vel;
      osc3Mult = 5.0;
      osc3Level = 0.07 * vel;
      hammerLevel = 0.05 * vel;
    }

    const totalDuration =
      autoDurationSeconds !== undefined
        ? Math.min(baseDecay, Math.max(0.08, autoDurationSeconds + 0.26))
        : baseDecay;
    const peakGain =
      (voice === 'brightGrand' || voice === 'harpsichord' || voice === 'honkyTonk'
        ? vel * 0.22
        : voice === 'wurlitzer'
          ? vel * 0.24
          : vel * 0.4) * (isDensePlayback ? 0.72 : 1);

    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + attackTime);
    if (autoDurationSeconds !== undefined) {
      const holdUntil = now + Math.max(attackTime + 0.02, autoDurationSeconds);
      const decayTarget = Math.max(0.0008, peakGain * 0.36);
      env.gain.exponentialRampToValueAtTime(decayTarget, holdUntil);
      env.gain.exponentialRampToValueAtTime(0.0001, now + totalDuration);
    } else {
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0008, peakGain * 0.34),
        now + baseDecay * 0.35,
      );
      env.gain.exponentialRampToValueAtTime(0.0001, now + baseDecay);
    }

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(14000, cutoffBase), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(220, cutoffTail),
      now + Math.min(1.1, totalDuration * 0.65),
    );

    const nodesToStop: AudioScheduledSourceNode[] = [];

    const oscA = context.createOscillator();
    oscA.type = osc1Type;
    oscA.frequency.setValueAtTime(freq, now);
    oscA.detune.value = -unisonDetune;
    oscA.connect(filter);
    nodesToStop.push(oscA);

    if (!isDensePlayback) {
      const oscB = context.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(freq, now);
      oscB.detune.value = unisonDetune;
      const oscBGain = context.createGain();
      oscBGain.gain.value = 0.45;
      oscB.connect(oscBGain);
      oscBGain.connect(filter);
      nodesToStop.push(oscB);

      const osc3 = context.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * osc3Mult, now);
      const osc3Gain = context.createGain();
      osc3Gain.gain.value = osc3Level;
      osc3.connect(osc3Gain);
      osc3Gain.connect(filter);
      nodesToStop.push(osc3);
    }

    const osc2 = context.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * osc2Mult, now);
    const osc2Gain = context.createGain();
    osc2Gain.gain.value = osc2Level;
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    nodesToStop.push(osc2);

    if (!isDensePlayback && this.hammerNoise && hammerLevel > 0) {
      const hammerSource = context.createBufferSource();
      hammerSource.buffer = this.hammerNoise;
      const hammerFilter = context.createBiquadFilter();
      hammerFilter.type = 'bandpass';
      hammerFilter.frequency.value = voice === 'felt' ? 580 : 1900;
      const hammerGain = context.createGain();
      hammerGain.gain.value = hammerLevel;
      hammerSource.connect(hammerFilter);
      hammerFilter.connect(hammerGain);
      hammerGain.connect(env);
      nodesToStop.push(hammerSource);
    }

    if (tremoloDepth > 0) {
      const tremGain = context.createGain();
      tremGain.gain.value = 1 - tremoloDepth * 0.5;
      const lfo = context.createOscillator();
      lfo.frequency.value = 4.6;
      const lfoDepth = context.createGain();
      lfoDepth.gain.value = tremoloDepth * 0.5;
      lfo.connect(lfoDepth);
      lfoDepth.connect(tremGain.gain);
      filter.connect(tremGain);
      tremGain.connect(env);
      nodesToStop.push(lfo);
    } else {
      filter.connect(env);
    }

    env.connect(dryGain);
    // Reduce expensive convolution wet send slightly on Black MIDI bursts
    if (!isDensePlayback || Math.random() < 0.5) {
      env.connect(wetGain);
    }

    const maxEnd = now + totalDuration + 0.04;
    for (const node of nodesToStop) {
      node.start(now);
      node.stop(maxEnd);
    }

    let stopped = false;
    return {
      endAt: maxEnd,
      stop: (releaseSeconds = 0.24) => {
        if (stopped) return;
        stopped = true;
        const releaseAt = context.currentTime;
        env.gain.cancelScheduledValues(releaseAt);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), releaseAt);
        env.gain.exponentialRampToValueAtTime(0.0001, releaseAt + releaseSeconds);
        const endAt = releaseAt + releaseSeconds + 0.03;
        for (const node of nodesToStop) {
          try {
            node.stop(endAt);
          } catch {
            // Node already finished naturally.
          }
        }
      },
    };
  }

  noteOn(midiNote: number, velocity: number): void {
    if (!this.enabled) return;
    this.noteOff(midiNote, 0.04);
    const voice = this.spawnVoice(midiNote, velocity);
    if (voice) {
      this.liveVoices.set(midiNote, voice);
    }
  }

  noteOff(midiNote: number, releaseSeconds = 0.26): void {
    const voice = this.liveVoices.get(midiNote);
    if (!voice) return;
    voice.stop(releaseSeconds);
    this.liveVoices.delete(midiNote);
  }

  playNote(midiNote: number, velocity: number, durationSeconds: number): void {
    if (!this.enabled) return;
    const ctx = this.context;
    if (ctx) {
      this.prunePlaybackVoices(ctx.currentTime);
    }

    const voice = this.spawnVoice(
      midiNote,
      velocity,
      Math.max(0.06, Math.min(3.5, durationSeconds)),
    );
    if (voice) {
      this.playbackVoices.push(voice);
    }
  }

  playMetronomeClick(accent: boolean): void {
    const engine = this.ensureContext();
    if (!engine) return;

    const { context, dryGain } = engine;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const env = context.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 660 : 440, now + 0.035);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(accent ? 0.28 : 0.16, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(env);
    env.connect(dryGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  stopAll(): void {
    for (const [note] of this.liveVoices) {
      this.noteOff(note, 0.06);
    }
    for (const voice of this.playbackVoices) {
      voice.stop(0.08);
    }
    this.playbackVoices.length = 0;
  }
}

let sharedEngine: PianoAudioEngine | null = null;

export function getPianoAudioEngine(): PianoAudioEngine {
  if (!sharedEngine) {
    sharedEngine = new PianoAudioEngine();
  }
  return sharedEngine;
}
