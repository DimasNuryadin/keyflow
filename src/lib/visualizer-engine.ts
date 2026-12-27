import { findVisibleNoteRange } from '@/lib/midi-index';
import { buildPianoKeys, midiToNoteName } from '@/lib/music';
import type { ActiveNoteState, HandAssignment, MidiSong } from '@/types/midi';
import type { ColorModeId, VisualThemeId, VisualThemePreset } from '@/types/theme';

export interface VisualizerFrameState {
  song: MidiSong;
  currentTime: number;
  /** Optional mutable time ref for zero-re-render 60–120 FPS playhead reading. */
  currentTimeRef?: { current: number };
  isPlaying: boolean;
  startNote: number;
  endNote: number;
  mutedTracks: Set<number>;
  mutedHands: Set<HandAssignment>;
  /** Live user-pressed notes (MIDI / QWERTY / pointer). */
  userActiveNotes: Map<number, ActiveNoteState>;
  sustainActive: boolean;
  themeId: VisualThemeId;
  preset: VisualThemePreset;
  colorMode: ColorModeId;
  primaryColor: string;
  leftHandColor: string;
  rightHandColor: string;
  fxIntensity: number;
  lookaheadSeconds: number;
  showNoteLabelsOnBars: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  kind: 'spark' | 'ember' | 'shard' | 'dust';
}

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  grow: number;
  phase: number;
  color: string;
}

interface LightningBolt {
  points: Array<{ x: number; y: number }>;
  branches: Array<Array<{ x: number; y: number }>>;
  life: number;
  maxLife: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface KeyGeometry {
  centerX: number;
  width: number;
  isBlack: boolean;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const MAX_SPARKS = 520;
const MAX_SMOKE = 110;
const MAX_BOLTS = 22;
const HIGH_DENSITY_THRESHOLD = 48;

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 239, g: 68, b: 68 };
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 239, g: 68, b: 68 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgba(rgb: RgbColor, alpha: number): string {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.max(0, Math.min(1, alpha))})`;
}

/**
 * High-FPS HiDPI Canvas visualizer engine engineered for both expressive solo
 * pieces AND 45,000+ note Black MIDI files (`rush_e_real.mid`).
 * - O(log N + K) visible window lookup via `prefixMaxEnd` binary search
 * - Automatic fast-path bar rendering on dense passages
 * - Smooth `fxPresence` fade-out envelope when playback pauses (no glitch/pop)
 */
export class KeyflowVisualizerEngine {
  private sparks: SparkParticle[] = [];
  private smoke: SmokeParticle[] = [];
  private bolts: LightningBolt[] = [];
  private shockwaves: Shockwave[] = [];
  private prevActiveNotes = new Set<number>();
  private lastThemeId: VisualThemeId | null = null;
  private spriteCache = new Map<string, HTMLCanvasElement>();
  private cachedLayoutKey = '';
  private cachedKeyMap = new Map<number, KeyGeometry>();
  private cachedWhiteCount = 1;
  private elapsed = 0;
  /** Smooth 0..1 envelope driving hit-line & glow fade-in/fade-out on play/pause. */
  private fxPresence = 0;

  private clearEffects(): void {
    this.sparks.length = 0;
    this.smoke.length = 0;
    this.bolts.length = 0;
    this.shockwaves.length = 0;
    this.prevActiveNotes.clear();
  }

  private getGlowSprite(hexColor: string): HTMLCanvasElement {
    const cached = this.spriteCache.get(hexColor);
    if (cached) return cached;

    const size = 96;
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const octx = offscreen.getContext('2d');

    if (octx) {
      const rgb = hexToRgb(hexColor);
      const grad = octx.createRadialGradient(
        size / 2,
        size / 2,
        0,
        size / 2,
        size / 2,
        size / 2,
      );
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      grad.addColorStop(0.2, rgba(rgb, 0.68));
      grad.addColorStop(0.48, rgba(rgb, 0.24));
      grad.addColorStop(1, rgba(rgb, 0));
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
    }

    if (this.spriteCache.size > 20) {
      this.spriteCache.clear();
    }
    this.spriteCache.set(hexColor, offscreen);
    return offscreen;
  }

  private getSmokeSprite(hexColor: string): HTMLCanvasElement {
    const key = `smoke:${hexColor}`;
    const cached = this.spriteCache.get(key);
    if (cached) return cached;

    const size = 72;
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const octx = offscreen.getContext('2d');

    if (octx) {
      const rgb = hexToRgb(hexColor);
      const grad = octx.createRadialGradient(
        size / 2,
        size / 2,
        2,
        size / 2,
        size / 2,
        size / 2,
      );
      grad.addColorStop(0, rgba(rgb, 0.26));
      grad.addColorStop(0.5, rgba(rgb, 0.09));
      grad.addColorStop(1, rgba(rgb, 0));
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
    }

    this.spriteCache.set(key, offscreen);
    return offscreen;
  }

  private ensureKeyLayout(
    width: number,
    startNote: number,
    endNote: number,
  ): { keyMap: Map<number, KeyGeometry>; whiteCount: number } {
    const layoutKey = `${Math.round(width)}:${startNote}:${endNote}`;
    if (layoutKey === this.cachedLayoutKey) {
      return { keyMap: this.cachedKeyMap, whiteCount: this.cachedWhiteCount };
    }

    const { keys, whiteKeyCount } = buildPianoKeys(startNote, endNote);
    const whiteW = width / Math.max(1, whiteKeyCount);
    const map = new Map<number, KeyGeometry>();

    for (const k of keys) {
      if (k.isBlack) {
        map.set(k.note, {
          centerX: (k.whiteIndex + 1) * whiteW,
          width: whiteW * 0.58,
          isBlack: true,
        });
      } else {
        map.set(k.note, {
          centerX: (k.whiteIndex + 0.5) * whiteW,
          width: whiteW * 0.86,
          isBlack: false,
        });
      }
    }

    this.cachedLayoutKey = layoutKey;
    this.cachedKeyMap = map;
    this.cachedWhiteCount = whiteKeyCount;
    return { keyMap: map, whiteCount: whiteKeyCount };
  }

  private resolveNoteColor(
    state: VisualizerFrameState,
    note: number,
    velocity: number,
    hand?: HandAssignment,
  ): string {
    if (state.colorMode === 'handSplit') {
      const isLeft = hand === 'left' || (!hand && note < 60);
      return isLeft ? state.leftHandColor : state.rightHandColor;
    }
    if (state.colorMode === 'velocity') {
      return velocity > 0.72 ? state.preset.secondaryColor : state.primaryColor;
    }
    return state.primaryColor;
  }

  private spawnImpactBurst(
    x: number,
    y: number,
    color: string,
    velocity: number,
    themeId: VisualThemeId,
    scale: number,
  ): void {
    const count = Math.max(1, Math.round((5 + velocity * 7) * scale));

    for (let i = 0; i < count; i += 1) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();

      const spread = themeId === 'electric' ? 200 : themeId === 'frost' ? 95 : 130;
      const vx = (Math.random() - 0.5) * spread;
      const speedY =
        themeId === 'fire'
          ? 70 + Math.random() * 165
          : themeId === 'electric'
            ? 80 + Math.random() * 200
            : themeId === 'frost'
              ? 35 + Math.random() * 95
              : 45 + Math.random() * 110;

      const kind =
        themeId === 'fire'
          ? 'ember'
          : themeId === 'frost'
            ? 'shard'
            : themeId === 'nebula'
              ? 'dust'
              : 'spark';

      this.sparks.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y - Math.random() * 4,
        vx,
        vy: -speedY * (0.65 + velocity * 0.5),
        life: 0,
        maxLife:
          themeId === 'frost' || themeId === 'nebula'
            ? 0.55 + Math.random() * 0.65
            : 0.3 + Math.random() * 0.42,
        size:
          kind === 'shard'
            ? 2.8 + Math.random() * 3.2
            : kind === 'dust'
              ? 1.8 + Math.random() * 2.6
              : 1.4 + Math.random() * 2.2,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7,
        color,
        kind,
      });
    }

    if ((themeId !== 'electric' || Math.random() < 0.35) && scale > 0.25) {
      const smokeCount = Math.max(1, Math.round((1 + velocity * 1.5) * scale));
      for (let i = 0; i < smokeCount; i += 1) {
        if (this.smoke.length >= MAX_SMOKE) this.smoke.shift();
        this.smoke.push({
          x: x + (Math.random() - 0.5) * 16,
          y: y - 4,
          vx: (Math.random() - 0.5) * 26,
          vy: -(34 + Math.random() * 52),
          life: 0,
          maxLife: 0.65 + Math.random() * 0.65,
          size: 14 + Math.random() * 16,
          grow: 20 + Math.random() * 18,
          phase: Math.random() * Math.PI * 2,
          color,
        });
      }
    }

    if (themeId === 'electric' && scale > 0.3) {
      if (this.shockwaves.length < 16) {
        this.shockwaves.push({
          x,
          y,
          radius: 4,
          maxRadius: 30 + velocity * 30,
          life: 0,
          maxLife: 0.22,
          color,
        });
      }
      if (this.bolts.length < MAX_BOLTS && Math.random() < scale) {
        const segments = 6;
        const arcHeight = 58 + velocity * 92;
        const points: Array<{ x: number; y: number }> = [{ x, y }];
        const branches: Array<Array<{ x: number; y: number }>> = [];
        let cx = x;
        let cy = y;
        for (let s = 1; s <= segments; s += 1) {
          cx += (Math.random() - 0.5) * 32;
          cy -= arcHeight / segments;
          points.push({ x: cx, y: cy });

          if (s >= 2 && s <= segments - 2 && Math.random() < 0.42) {
            const branch: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
            let bx = cx;
            let by = cy;
            const dir = Math.random() < 0.5 ? -1 : 1;
            for (let b = 0; b < 2; b += 1) {
              bx += dir * (9 + Math.random() * 14);
              by -= 10 + Math.random() * 14;
              branch.push({ x: bx, y: by });
            }
            branches.push(branch);
          }
        }
        this.bolts.push({
          points,
          branches,
          life: 0,
          maxLife: 0.16 + Math.random() * 0.1,
          color,
        });
      }
    }
  }

  private updateParticles(dt: number, themeId: VisualThemeId): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const p = this.sparks[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }

      if (p.kind === 'ember') {
        p.vx += Math.sin(this.elapsed * 9 + p.rotation) * 60 * dt;
        p.vy *= 0.985;
      } else if (p.kind === 'spark') {
        p.vx *= 0.94;
        p.vy += 125 * dt;
      } else if (p.kind === 'shard') {
        p.vx *= 0.98;
        p.vy *= 0.97;
      } else {
        p.vx += Math.cos(this.elapsed * 3 + p.rotation) * 18 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }

    for (let i = this.smoke.length - 1; i >= 0; i -= 1) {
      const s = this.smoke[i]!;
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.smoke.splice(i, 1);
        continue;
      }
      const curl = Math.sin(this.elapsed * 2.5 + s.phase + s.y * 0.02);
      s.x += (s.vx + curl * (themeId === 'nebula' ? 24 : 18)) * dt;
      s.y += s.vy * dt;
      s.size += s.grow * dt;
      s.vy *= 0.99;
    }

    for (let i = this.bolts.length - 1; i >= 0; i -= 1) {
      const bolt = this.bolts[i]!;
      bolt.life += dt;
      if (bolt.life >= bolt.maxLife) {
        this.bolts.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = this.shockwaves[i]!;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
      } else {
        sw.radius = 4 + (sw.life / sw.maxLife) * (sw.maxRadius - 4);
      }
    }
  }

  private renderHitLine(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: VisualizerFrameState,
    presence: number,
  ): void {
    const baseY = height - 2;

    // Quiet resting hairline always visible so stage edge remains crisp when paused
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, baseY, width, 1.5);

    if (presence <= 0.01) return;

    const primaryRgb = hexToRgb(state.primaryColor);
    const secondaryRgb = hexToRgb(state.preset.secondaryColor);
    const intensity = state.fxIntensity * presence;

    if (state.themeId === 'clean') {
      ctx.fillStyle = rgba(primaryRgb, 0.8 * presence);
      ctx.fillRect(0, baseY - 1, width, 2);
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const grad = ctx.createLinearGradient(0, baseY - 26, 0, height);
    grad.addColorStop(0, rgba(primaryRgb, 0));
    grad.addColorStop(1, rgba(primaryRgb, 0.3 * intensity));
    ctx.fillStyle = grad;
    ctx.fillRect(0, baseY - 26, width, 26);

    const segments = Math.max(40, Math.min(110, Math.floor(width / 12)));

    if (state.themeId === 'electric') {
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.beginPath();
        for (let i = 0; i <= segments; i += 1) {
          const x = (i / segments) * width;
          const jitter =
            (Math.sin(i * 1.9 + this.elapsed * 38 + layer * 4) * 2.2 +
              Math.cos(i * 4.3 - this.elapsed * 52) * 1.8) *
            intensity;
          const y = baseY - 1 + jitter;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          layer === 0
            ? rgba(primaryRgb, 0.9 * presence)
            : `rgba(255, 255, 255, ${0.85 * presence})`;
        ctx.lineWidth = layer === 0 ? 3 : 1.2;
        ctx.stroke();
      }
    } else if (state.themeId === 'fire') {
      const glowH = 44 * intensity;
      const fireBed = ctx.createLinearGradient(0, baseY - glowH, 0, height);
      fireBed.addColorStop(0, rgba(primaryRgb, 0));
      fireBed.addColorStop(0.55, rgba(primaryRgb, 0.22 * intensity));
      fireBed.addColorStop(1, rgba(secondaryRgb, 0.42 * intensity));
      ctx.fillStyle = fireBed;
      ctx.fillRect(0, baseY - glowH, width, glowH);

      for (let layer = 0; layer < 3; layer += 1) {
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let i = 0; i <= segments; i += 1) {
          const x = (i / segments) * width;
          const tongue =
            Math.abs(Math.sin(x * 0.032 + this.elapsed * (9 + layer * 4) + layer * 1.9)) *
              (layer === 0 ? 11 : layer === 1 ? 6.5 : 3.5) +
            Math.abs(Math.sin(x * 0.095 - this.elapsed * (19 + layer * 5))) *
              (layer === 0 ? 7.5 : 3.5);
          ctx.lineTo(x, baseY - tongue * intensity);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle =
          layer === 0
            ? rgba(primaryRgb, 0.42 * presence)
            : layer === 1
              ? rgba(secondaryRgb, 0.34 * presence)
              : `rgba(255, 238, 210, ${0.55 * presence})`;
        ctx.fill();
      }
      ctx.fillStyle = `rgba(255, 244, 224, ${0.85 * presence})`;
      ctx.fillRect(0, baseY - 1.5, width, 2);
    } else if (state.themeId === 'frost') {
      const shimmer = ctx.createLinearGradient(0, 0, width, 0);
      shimmer.addColorStop(0, rgba(primaryRgb, 0.5 * presence));
      shimmer.addColorStop(0.5, `rgba(255, 255, 255, ${0.95 * presence})`);
      shimmer.addColorStop(1, rgba(secondaryRgb, 0.5 * presence));
      ctx.fillStyle = shimmer;
      ctx.fillRect(0, baseY - 1.5, width, 2.5);
    } else if (state.themeId === 'nebula') {
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.beginPath();
        for (let i = 0; i <= segments; i += 1) {
          const x = (i / segments) * width;
          const y =
            baseY -
            3 +
            Math.sin(x * 0.015 + this.elapsed * 2.8 + layer * 2.4) * 3.5 * intensity;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          layer === 0
            ? rgba(primaryRgb, 0.85 * presence)
            : rgba(secondaryRgb, 0.72 * presence);
        ctx.lineWidth = layer === 0 ? 3 : 1.5;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Advances simulation and draws one complete frame of the Keyflow visualizer.
   */
  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dt: number,
    state: VisualizerFrameState,
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += safeDt;

    if (this.lastThemeId !== null && this.lastThemeId !== state.themeId) {
      this.clearEffects();
    }
    this.lastThemeId = state.themeId;

    const time = state.currentTimeRef?.current ?? state.currentTime;
    const { keyMap, whiteCount } = this.ensureKeyLayout(
      width,
      state.startNote,
      state.endNote,
    );

    // 1. Deep obsidian background
    ctx.fillStyle = '#040406';
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle octave separator lines (C keys) + Middle C hand split guide
    ctx.lineWidth = 1;
    for (let note = state.startNote; note <= state.endNote; note += 1) {
      if (note % 12 === 0) {
        const geo = keyMap.get(note);
        if (!geo) continue;
        const x = Math.round(geo.centerX - geo.width * 0.56) + 0.5;
        if (state.colorMode === 'handSplit' && note === 60) {
          ctx.save();
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = 'rgba(232, 228, 220, 0.2)';
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
      }
    }

    // 3. O(log N + K) visible window lookup — handles 46,000+ notes effortlessly
    const windowStart = time;
    const windowEnd = time + state.lookaheadSeconds;
    const [rangeStart, rangeEnd] = findVisibleNoteRange(
      state.song.notes,
      windowStart,
      windowEnd,
    );

    const visibleNotes: Array<{
      note: number;
      startTime: number;
      duration: number;
      velocity: number;
      hand: HandAssignment;
      geo: KeyGeometry;
      isContact: boolean;
    }> = [];

    const activeAtContact = new Map<
      number,
      { note: number; velocity: number; hand?: HandAssignment }
    >();

    for (const [note, entry] of state.userActiveNotes) {
      activeAtContact.set(note, {
        note,
        velocity: entry.velocity,
        hand: entry.hand,
      });
    }

    for (let i = rangeStart; i < rangeEnd; i += 1) {
      const n = state.song.notes[i];
      if (!n) continue;
      if (state.mutedTracks.has(n.trackIndex) || state.mutedHands.has(n.hand)) continue;

      const geo = keyMap.get(n.note);
      if (!geo) continue;

      const isContact =
        n.startTime <= windowStart && n.startTime + n.duration >= windowStart;
      if (isContact && state.isPlaying) {
        activeAtContact.set(n.note, {
          note: n.note,
          velocity: n.velocity,
          hand: n.hand,
        });
      }

      visibleNotes.push({
        note: n.note,
        startTime: n.startTime,
        duration: n.duration,
        velocity: n.velocity,
        hand: n.hand,
        geo,
        isContact,
      });
    }

    // 4. Smooth FX presence envelope (fades cleanly to 0 when paused!)
    const hasLiveFxDemand =
      (state.isPlaying && time >= -0.25) || state.userActiveNotes.size > 0;
    const targetPresence = hasLiveFxDemand ? 1 : 0;
    const lerpSpeed = targetPresence > this.fxPresence ? 9 : 2.8;
    this.fxPresence +=
      (targetPresence - this.fxPresence) * Math.min(1, safeDt * lerpSpeed);
    if (this.fxPresence < 0.005) this.fxPresence = 0;

    const fxEnabled = state.themeId !== 'clean' && state.preset.hasParticles;
    const activeCount = activeAtContact.size;
    const isHighDensity = visibleNotes.length > HIGH_DENSITY_THRESHOLD;
    const densityScale =
      activeCount > 14 ? 0.25 : activeCount > 8 ? 0.45 : activeCount > 4 ? 0.72 : 1;
    const fxScale = state.fxIntensity * densityScale;

    // 5. Sustain aura (scales smoothly with fxPresence)
    if (state.sustainActive && fxEnabled && this.fxPresence > 0.02) {
      const rgb = hexToRgb(state.primaryColor);
      const aura = ctx.createLinearGradient(0, height - 48, 0, height);
      aura.addColorStop(0, rgba(rgb, 0));
      aura.addColorStop(1, rgba(rgb, 0.2 * state.fxIntensity * this.fxPresence));
      ctx.fillStyle = aura;
      ctx.fillRect(0, height - 48, width, 48);
    }

    // 6. Emit new particles ONLY when actively playing or user pressing a key
    if (fxEnabled) {
      if (hasLiveFxDemand) {
        const currentActiveSet = new Set<number>();
        let emittedThisFrame = 0;

        for (const [note, active] of activeAtContact) {
          currentActiveSet.add(note);
          const geo = keyMap.get(note);
          if (!geo) continue;

          const color = this.resolveNoteColor(state, note, active.velocity, active.hand);
          const isFreshHit = !this.prevActiveNotes.has(note);

          if (isFreshHit && emittedThisFrame < 12) {
            this.spawnImpactBurst(
              geo.centerX,
              height - 2,
              color,
              active.velocity,
              state.themeId,
              fxScale,
            );
            emittedThisFrame += 1;
          } else if (emittedThisFrame < 6 && Math.random() < 0.2 * fxScale) {
            this.spawnImpactBurst(
              geo.centerX,
              height - 2,
              color,
              active.velocity * 0.6,
              state.themeId,
              fxScale * 0.26,
            );
            emittedThisFrame += 1;
          }
        }
        this.prevActiveNotes = currentActiveSet;
      } else {
        this.prevActiveNotes.clear();
      }

      this.updateParticles(safeDt, state.themeId);
    } else {
      this.clearEffects();
    }

    // 7. Render smoke / aurora plumes behind falling notes
    if (fxEnabled && this.smoke.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of this.smoke) {
        const lifePct = s.life / s.maxLife;
        const alpha = Math.sin(lifePct * Math.PI) * 0.52 * state.fxIntensity;
        if (alpha <= 0.01) continue;
        const sprite = this.getSmokeSprite(s.color);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, s.x - s.size, s.y - s.size, s.size * 2, s.size * 2);
      }
      ctx.restore();
    }

    // 8. Render falling MIDI note bars (fast path on dense Black MIDI!)
    const drawSingleBar = (n: (typeof visibleNotes)[number]) => {
      const bottomY =
        height - ((n.startTime - windowStart) / state.lookaheadSeconds) * height;
      const topY =
        height -
        ((n.startTime + n.duration - windowStart) / state.lookaheadSeconds) * height;
      const clampedBottom = Math.min(height, bottomY);
      const clampedTop = Math.max(-6, topY);
      const barH = Math.max(4, clampedBottom - clampedTop);
      const barW = Math.max(3, n.geo.width);
      const barX = n.geo.centerX - barW / 2;
      const isLit = n.isContact && state.isPlaying;
      const color = this.resolveNoteColor(state, n.note, n.velocity, n.hand);
      const rgb = hexToRgb(color);

      if (isHighDensity) {
        ctx.fillStyle = isLit ? rgba(rgb, 0.96) : rgba(rgb, n.geo.isBlack ? 0.72 : 0.82);
        ctx.fillRect(barX, clampedTop, barW, barH);
        if (barH >= 5) {
          ctx.fillStyle = isLit ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.22)';
          ctx.fillRect(barX, clampedBottom - 2, barW, 2);
        }
        return;
      }

      const grad = ctx.createLinearGradient(barX, clampedTop, barX + barW, clampedBottom);
      grad.addColorStop(0, rgba(rgb, isLit ? 0.96 : 0.76));
      grad.addColorStop(0.55, rgba(rgb, isLit ? 0.86 : 0.48));
      grad.addColorStop(1, isLit ? 'rgba(255, 255, 255, 0.9)' : rgba(rgb, 0.86));

      ctx.fillStyle = grad;
      ctx.beginPath();
      const r = Math.min(4.5, barW * 0.28, barH * 0.4);
      ctx.roundRect(barX, clampedTop, barW, barH, r);
      ctx.fill();

      ctx.strokeStyle = isLit ? 'rgba(255, 255, 255, 0.9)' : rgba(rgb, 0.92);
      ctx.lineWidth = isLit ? 1.3 : 0.9;
      ctx.stroke();

      if (barW >= 8 && state.themeId !== 'clean') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(barX + 1.5, clampedTop + 2, Math.max(1.5, barW * 0.22), barH - 4);
      }

      if (state.showNoteLabelsOnBars && barH >= 16 && barW >= 14) {
        ctx.fillStyle = state.themeId === 'clean' ? '#090b0e' : '#ffffff';
        ctx.font = `600 ${Math.min(10, Math.floor(barW * 0.55))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(midiToNoteName(n.note), n.geo.centerX, clampedBottom - 3);
      }
    };

    for (const n of visibleNotes) {
      if (!n.geo.isBlack) drawSingleBar(n);
    }
    for (const n of visibleNotes) {
      if (n.geo.isBlack) drawSingleBar(n);
    }

    // 9. Contact flares & particles (fades cleanly via fxPresence!)
    if (
      fxEnabled &&
      (this.fxPresence > 0.01 || this.sparks.length > 0 || this.bolts.length > 0)
    ) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (this.fxPresence > 0.01 && activeCount <= 22) {
        for (const [note, active] of activeAtContact) {
          const geo = keyMap.get(note);
          if (!geo) continue;

          const color = this.resolveNoteColor(state, note, active.velocity, active.hand);
          const sprite = this.getGlowSprite(color);
          const flareSize =
            (30 + active.velocity * 40) * (whiteCount > 36 ? 0.85 : 1) * fxScale;

          ctx.globalAlpha = Math.min(
            1,
            (0.45 + active.velocity * 0.45) * state.fxIntensity * this.fxPresence,
          );
          ctx.drawImage(
            sprite,
            geo.centerX - flareSize / 2,
            height - flareSize / 2,
            flareSize,
            flareSize,
          );
        }
        ctx.globalAlpha = 1;
      }

      for (const sw of this.shockwaves) {
        const alpha = (1 - sw.life / sw.maxLife) * 0.6 * state.fxIntensity;
        ctx.strokeStyle = rgba(hexToRgb(sw.color), alpha);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, Math.PI, 0, false);
        ctx.stroke();
      }

      for (const bolt of this.bolts) {
        const alpha = 1 - bolt.life / bolt.maxLife;
        const rgb = hexToRgb(bolt.color);
        ctx.beginPath();
        bolt.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = rgba(rgb, alpha * 0.9);
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.88})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        for (const branch of bolt.branches) {
          ctx.beginPath();
          branch.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = rgba(rgb, alpha * 0.72);
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }

      for (const p of this.sparks) {
        const lifeRatio = 1 - p.life / p.maxLife;
        const rgb = hexToRgb(p.color);
        const alpha = lifeRatio * Math.min(1, state.fxIntensity);

        if (p.kind === 'shard') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = rgba(rgb, alpha);
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.65, 0);
          ctx.lineTo(0, p.size);
          ctx.lineTo(-p.size * 0.65, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'spark') {
          ctx.strokeStyle = rgba(rgb, alpha);
          ctx.lineWidth = Math.max(1, p.size * 0.65);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
          ctx.stroke();
        } else {
          ctx.fillStyle =
            p.kind === 'ember' && lifeRatio > 0.55
              ? `rgba(255, 240, 200, ${alpha})`
              : rgba(rgb, alpha);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.4 + lifeRatio * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    // 10. Elemental hit-line smoothly fading via fxPresence when paused
    this.renderHitLine(ctx, width, height, state, this.fxPresence);
  }
}
