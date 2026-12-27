import { midiToFrequency } from '@/lib/music';

interface ActiveVoice {
  stop: (releaseSeconds?: number) => void;
}

/**
 * Generates a subtle procedural concert-hall impulse response buffer so Keyflow
 * has warm spatial reverb with zero external audio downloads.
 */
function createHallImpulse(
  context: AudioContext,
  seconds = 1.9,
  decay = 2.6,
): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const impulse = context.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      const envelope = Math.pow(1 - progress, decay);
      data[i] = (Math.random() * 2 - 1) * envelope * 0.35;
    }
  }
  return impulse;
}

/**
 * Polyphonic Web Audio piano engine with velocity-sensitive harmonics,
 * hammer transient, procedural hall reverb, and master limiter.
 * Designed so a SoundFont (`.sf2`) backend can be plugged in later.
 */
export class PianoAudioEngine {
  private context: AudioContext | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private hammerNoise: AudioBuffer | null = null;
  private liveVoices = new Map<number, ActiveVoice>();
  private enabled = true;
  private reverbMix = 0.24;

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
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      const master = ctx.createGain();
      master.gain.value = 0.42;

      dry.gain.value = 1 - this.reverbMix * 0.4;
      wet.gain.value = this.reverbMix;

      dry.connect(compressor);
      wet.connect(convolver);
      convolver.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      // Tiny filtered noise burst to imitate piano felt hammer attack.
      const noiseLen = Math.floor(ctx.sampleRate * 0.035);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const channel = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i += 1) {
        channel[i] = (Math.random() * 2 - 1) * (1 - i / noiseLen);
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

    // Scale decay slightly shorter on high notes like a real grand piano.
    const pitchNorm = Math.max(0, Math.min(1, (midiNote - 21) / 87));
    const decayTime = 2.4 - pitchNorm * 1.65;

    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.42, now + 0.008);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0008, vel * 0.14),
      now + decayTime * 0.35,
    );
    env.gain.exponentialRampToValueAtTime(0.0001, now + decayTime);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff = Math.min(12000, 700 + vel * 5800 + pitchNorm * 1800);
    filter.frequency.setValueAtTime(peakCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(320, 420 + pitchNorm * 900),
      now + Math.min(1.1, decayTime * 0.6),
    );

    const osc1 = context.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = context.createOscillator();
    osc2.type = 'sine';
    // Slight string-stretch detuning for acoustic piano warmth.
    osc2.frequency.setValueAtTime(freq * 2.001, now);

    const osc2Gain = context.createGain();
    osc2Gain.gain.value = 0.24 * vel;

    const osc3 = context.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3.004, now);

    const osc3Gain = context.createGain();
    osc3Gain.gain.value = 0.08 * vel;

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    osc3.connect(osc3Gain);
    osc3Gain.connect(filter);

    let hammerSource: AudioBufferSourceNode | null = null;
    if (this.hammerNoise) {
      hammerSource = context.createBufferSource();
      hammerSource.buffer = this.hammerNoise;
      const hammerGain = context.createGain();
      hammerGain.gain.value = vel * 0.09;
      hammerSource.connect(hammerGain);
      hammerGain.connect(filter);
      hammerSource.start(now);
    }

    filter.connect(env);
    env.connect(dryGain);
    env.connect(wetGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    const maxEnd = now + decayTime + 0.05;
    osc1.stop(maxEnd);
    osc2.stop(maxEnd);
    osc3.stop(maxEnd);

    let stopped = false;
    return {
      stop: (releaseSeconds = 0.22) => {
        if (stopped) return;
        stopped = true;
        const releaseAt = context.currentTime;
        env.gain.cancelScheduledValues(releaseAt);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), releaseAt);
        env.gain.exponentialRampToValueAtTime(0.0001, releaseAt + releaseSeconds);
        const endAt = releaseAt + releaseSeconds + 0.03;
        try {
          osc1.stop(endAt);
          osc2.stop(endAt);
          osc3.stop(endAt);
          hammerSource?.stop(endAt);
        } catch {
          // Oscillators already finished naturally.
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

  noteOff(midiNote: number, releaseSeconds = 0.24): void {
    const voice = this.liveVoices.get(midiNote);
    if (!voice) return;
    voice.stop(releaseSeconds);
    this.liveVoices.delete(midiNote);
  }

  /**
   * Plays a self-releasing note for MIDI file playback.
   */
  playNote(midiNote: number, velocity: number, durationSeconds: number): void {
    if (!this.enabled) return;
    const voice = this.spawnVoice(midiNote, velocity);
    if (!voice) return;

    const releaseMs = Math.max(40, Math.min(4000, durationSeconds * 1000));
    window.setTimeout(() => {
      voice.stop(0.26);
    }, releaseMs);
  }

  /**
   * Plays a crisp woodblock-style metronome click synchronized with playback beats.
   */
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
