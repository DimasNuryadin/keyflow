import { midiToFrequency } from '@/lib/music';

/**
 * Available synthesized piano instrument presets in Keyflow.
 * Clean interface allows swapping in recorded `.sf2` / Salamander sample banks later.
 */
export type PianoVoiceId =
  'concertGrand' | 'brightGrand' | 'felt' | 'upright' | 'rhodes' | 'celesta';

export interface PianoVoicePreset {
  id: PianoVoiceId;
  labelId: string;
  labelEn: string;
  descriptionId: string;
  descriptionEn: string;
  defaultReverb: number;
}

export const PIANO_VOICE_PRESETS: PianoVoicePreset[] = [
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
    id: 'rhodes',
    labelId: 'Electric Rhodes',
    labelEn: 'Electric Rhodes',
    descriptionId: 'Electric piano klasik dengan bell-tine & tremolo',
    descriptionEn: 'Classic electric piano with bell tine & subtle tremolo',
    defaultReverb: 0.3,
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
}

function createHallImpulse(
  context: AudioContext,
  seconds = 2.1,
  decay = 2.4,
): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const impulse = context.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      const envelope = Math.pow(1 - progress, decay);
      data[i] = (Math.random() * 2 - 1) * envelope * 0.34;
    }
  }
  return impulse;
}

/**
 * Polyphonic Web Audio piano engine featuring 6 distinct studio voice presets,
 * stereo unison detuning, hammer strike transient, hall reverb, and master limiter.
 */
export class PianoAudioEngine {
  private context: AudioContext | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private hammerNoise: AudioBuffer | null = null;
  private liveVoices = new Map<number, ActiveVoice>();
  private enabled = true;
  private reverbMix = 0.28;
  private voiceId: PianoVoiceId = 'concertGrand';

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

      const noiseLen = Math.floor(ctx.sampleRate * 0.04);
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

    return this.dryGain && this.wetGain
      ? { context: this.context, dryGain: this.dryGain, wetGain: this.wetGain }
      : null;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    }
  }

  setVoice(voiceId: PianoVoiceId): void {
    this.voiceId = voiceId;
  }

  getVoice(): PianoVoiceId {
    return this.voiceId;
  }

  setReverbMix(mix: number): void {
    this.reverbMix = Math.max(0, Math.min(0.8, mix));
    if (this.dryGain && this.wetGain && this.context) {
      const now = this.context.currentTime;
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.35, now, 0.03);
      this.wetGain.gain.setTargetAtTime(this.reverbMix, now, 0.03);
    }
  }

  private spawnVoice(midiNote: number, velocity: number): ActiveVoice | null {
    const engine = this.ensureContext();
    if (!engine) return null;

    const { context, dryGain, wetGain } = engine;
    const now = context.currentTime;
    const freq = midiToFrequency(midiNote);
    const vel = Math.max(0.06, Math.min(1, velocity));
    const pitchNorm = Math.max(0, Math.min(1, (midiNote - 21) / 87));
    const voice = this.voiceId;

    // Shape acoustic parameters per piano character
    let baseDecay = 2.8 - pitchNorm * 1.7;
    let attackTime = 0.008;
    let cutoffBase = 680 + vel * 6200 + pitchNorm * 1900;
    let cutoffTail = 380 + pitchNorm * 950;
    let unisonDetune = 1.6;
    let osc1Type: OscillatorType = 'triangle';
    let osc2Mult = 2.001;
    let osc2Level = 0.28 * vel;
    let osc3Mult = 3.004;
    let osc3Level = 0.1 * vel;
    let hammerLevel = 0.11 * vel;
    let tremoloDepth = 0;

    if (voice === 'brightGrand') {
      baseDecay = 2.5 - pitchNorm * 1.45;
      attackTime = 0.004;
      cutoffBase = 1200 + vel * 8800 + pitchNorm * 2200;
      cutoffTail = 640 + pitchNorm * 1400;
      unisonDetune = 2.2;
      osc1Type = 'sawtooth';
      osc2Level = 0.34 * vel;
      osc3Level = 0.16 * vel;
      hammerLevel = 0.15 * vel;
    } else if (voice === 'felt') {
      baseDecay = 3.3 - pitchNorm * 1.8;
      attackTime = 0.024;
      cutoffBase = 420 + vel * 1450 + pitchNorm * 650;
      cutoffTail = 240 + pitchNorm * 380;
      unisonDetune = 0.9;
      osc1Type = 'sine';
      osc2Level = 0.14 * vel;
      osc3Level = 0.03 * vel;
      hammerLevel = 0.14 * vel;
    } else if (voice === 'upright') {
      baseDecay = 2.1 - pitchNorm * 1.2;
      attackTime = 0.011;
      cutoffBase = 620 + vel * 3800 + pitchNorm * 1100;
      cutoffTail = 340 + pitchNorm * 680;
      unisonDetune = 3.4;
      osc1Type = 'triangle';
      osc2Level = 0.25 * vel;
      osc3Level = 0.12 * vel;
      hammerLevel = 0.12 * vel;
    } else if (voice === 'rhodes') {
      baseDecay = 3.4 - pitchNorm * 1.5;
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
      tremoloDepth = 0.22;
    } else if (voice === 'celesta') {
      baseDecay = 2.6 - pitchNorm * 1.1;
      attackTime = 0.003;
      cutoffBase = 4800 + vel * 5500;
      cutoffTail = 2800;
      unisonDetune = 1.1;
      osc1Type = 'sine';
      osc2Mult = 3.0;
      osc2Level = 0.24 * vel;
      osc3Mult = 5.0;
      osc3Level = 0.08 * vel;
      hammerLevel = 0.06 * vel;
    }

    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, now);
    const peakGain = voice === 'brightGrand' ? vel * 0.24 : vel * 0.44;
    env.gain.linearRampToValueAtTime(peakGain, now + attackTime);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0008, peakGain * 0.34),
      now + baseDecay * 0.35,
    );
    env.gain.exponentialRampToValueAtTime(0.0001, now + baseDecay);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(14000, cutoffBase), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(220, cutoffTail),
      now + Math.min(1.25, baseDecay * 0.62),
    );

    // Subtle stereo unison pair (like dual/triple piano strings)
    const oscA = context.createOscillator();
    oscA.type = osc1Type;
    oscA.frequency.setValueAtTime(freq, now);
    oscA.detune.value = -unisonDetune;

    const oscB = context.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freq, now);
    oscB.detune.value = unisonDetune;

    const oscBGain = context.createGain();
    oscBGain.gain.value = 0.48;

    const osc2 = context.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * osc2Mult, now);
    const osc2Gain = context.createGain();
    osc2Gain.gain.value = osc2Level;

    const osc3 = context.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * osc3Mult, now);
    const osc3Gain = context.createGain();
    osc3Gain.gain.value = osc3Level;

    oscA.connect(filter);
    oscB.connect(oscBGain);
    oscBGain.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    osc3.connect(osc3Gain);
    osc3Gain.connect(filter);

    let hammerSource: AudioBufferSourceNode | null = null;
    if (this.hammerNoise && hammerLevel > 0) {
      hammerSource = context.createBufferSource();
      hammerSource.buffer = this.hammerNoise;
      const hammerFilter = context.createBiquadFilter();
      hammerFilter.type = 'bandpass';
      hammerFilter.frequency.value = voice === 'felt' ? 580 : 1900;
      const hammerGain = context.createGain();
      hammerGain.gain.value = hammerLevel;
      hammerSource.connect(hammerFilter);
      hammerFilter.connect(hammerGain);
      hammerGain.connect(env);
      hammerSource.start(now);
    }

    // Optional gentle tremolo for Electric Rhodes
    let lfo: OscillatorNode | null = null;
    if (tremoloDepth > 0) {
      const tremGain = context.createGain();
      tremGain.gain.value = 1 - tremoloDepth * 0.5;
      lfo = context.createOscillator();
      lfo.frequency.value = 4.6;
      const lfoDepth = context.createGain();
      lfoDepth.gain.value = tremoloDepth * 0.5;
      lfo.connect(lfoDepth);
      lfoDepth.connect(tremGain.gain);
      filter.connect(tremGain);
      tremGain.connect(env);
      lfo.start(now);
    } else {
      filter.connect(env);
    }

    env.connect(dryGain);
    env.connect(wetGain);

    oscA.start(now);
    oscB.start(now);
    osc2.start(now);
    osc3.start(now);

    const maxEnd = now + baseDecay + 0.05;
    oscA.stop(maxEnd);
    oscB.stop(maxEnd);
    osc2.stop(maxEnd);
    osc3.stop(maxEnd);
    lfo?.stop(maxEnd);

    let stopped = false;
    return {
      stop: (releaseSeconds = 0.25) => {
        if (stopped) return;
        stopped = true;
        const releaseAt = context.currentTime;
        env.gain.cancelScheduledValues(releaseAt);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), releaseAt);
        env.gain.exponentialRampToValueAtTime(0.0001, releaseAt + releaseSeconds);
        const endAt = releaseAt + releaseSeconds + 0.04;
        try {
          oscA.stop(endAt);
          oscB.stop(endAt);
          osc2.stop(endAt);
          osc3.stop(endAt);
          lfo?.stop(endAt);
          hammerSource?.stop(endAt);
        } catch {
          // Oscillators already stopped naturally.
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
    const voice = this.spawnVoice(midiNote, velocity);
    if (!voice) return;

    const releaseMs = Math.max(45, Math.min(4500, durationSeconds * 1000));
    window.setTimeout(() => {
      voice.stop(this.voiceId === 'felt' ? 0.45 : 0.28);
    }, releaseMs);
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
      this.noteOff(note, 0.08);
    }
  }
}

let sharedEngine: PianoAudioEngine | null = null;

export function getPianoAudioEngine(): PianoAudioEngine {
  if (!sharedEngine) {
    sharedEngine = new PianoAudioEngine();
  }
  return sharedEngine;
}
