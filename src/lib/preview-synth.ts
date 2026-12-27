import { midiToFrequency } from '@/lib/music';

interface ActiveVoice {
  stop: (releaseSeconds: number) => void;
}

/**
 * Lightweight zero-dependency Web Audio preview synth for Stage 2.
 * Gives immediate velocity-sensitive piano-like feedback before the full
 * Stage 3 SoundFont/sampled audio engine is added.
 */
export class PreviewSynth {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voices = new Map<number, ActiveVoice>();
  private enabled = true;

  private ensureContext(): { context: AudioContext; masterGain: GainNode } | null {
    if (typeof window === 'undefined') return null;

    if (!this.context) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      this.context = new AudioCtx();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = 0.24;
      this.masterGain.connect(this.context.destination);
    }

    if (this.context.state === 'suspended') {
      void this.context.resume();
    }

    return this.masterGain
      ? { context: this.context, masterGain: this.masterGain }
      : null;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    }
  }

  noteOn(midiNote: number, velocity: number): void {
    if (!this.enabled) return;
    const engine = this.ensureContext();
    if (!engine) return;

    // Retrigger cleanly if the same key is struck again.
    this.noteOff(midiNote, 0.04);

    const { context, masterGain } = engine;
    const now = context.currentTime;
    const freq = midiToFrequency(midiNote);
    const clampedVel = Math.max(0.08, Math.min(1, velocity));

    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(clampedVel * 0.55, now + 0.012);
    env.gain.exponentialRampToValueAtTime(clampedVel * 0.22, now + 0.35);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900 + clampedVel * 4200, now);
    filter.frequency.exponentialRampToValueAtTime(600 + clampedVel * 900, now + 0.8);

    // Subtle harmonic pair for a warm electric-piano-like tone.
    const fundamental = context.createOscillator();
    fundamental.type = 'triangle';
    fundamental.frequency.setValueAtTime(freq, now);

    const overtone = context.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = context.createGain();
    overtoneGain.gain.value = 0.22;

    fundamental.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    env.connect(masterGain);

    fundamental.start(now);
    overtone.start(now);

    let stopped = false;
    this.voices.set(midiNote, {
      stop: (releaseSeconds: number) => {
        if (stopped) return;
        stopped = true;
        const releaseAt = context.currentTime;
        env.gain.cancelScheduledValues(releaseAt);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), releaseAt);
        env.gain.exponentialRampToValueAtTime(0.0001, releaseAt + releaseSeconds);
        const endAt = releaseAt + releaseSeconds + 0.03;
        fundamental.stop(endAt);
        overtone.stop(endAt);
      },
    });
  }

  noteOff(midiNote: number, releaseSeconds = 0.28): void {
    const voice = this.voices.get(midiNote);
    if (!voice) return;
    voice.stop(releaseSeconds);
    this.voices.delete(midiNote);
  }

  stopAll(): void {
    for (const [note] of this.voices) {
      this.noteOff(note, 0.08);
    }
  }
}
