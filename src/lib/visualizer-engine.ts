import { findVisibleNoteRange } from '@/lib/midi-index';
import { buildPianoKeys, midiToNoteName } from '@/lib/music';
import type { ActiveNoteState, HandAssignment, MidiSong } from '@/types/midi';
import type { ColorModeId, VisualThemeId, VisualThemePreset } from '@/types/theme';

export interface VisualizerFrameState {
  song: MidiSong;
  currentTime: number;
  currentTimeRef?: { current: number };
  isPlaying: boolean;
  startNote: number;
  endNote: number;
  mutedTracks: Set<number>;
  mutedHands: Set<HandAssignment>;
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

/**
 * Flowing diagonal glowing wisp ribbon inspired by cinematic YouTube piano visualizers.
 * Drifts upward along a curl curve, tapers smoothly, sheds micro-embers along its
 * trail, and dissolves gracefully before re-forming on new musical accents.
 */
interface RibbonWisp {
  headX: number;
  headY: number;
  vx: number;
  vy: number;
  freq: number;
  amp: number;
  phase: number;
  trail: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
  width: number;
  color: string;
}

interface LightPillar {
  x: number;
  width: number;
  height: number;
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

const MAX_SPARKS = 540;
const MAX_SMOKE = 95;
const MAX_WISPS = 14;
const MAX_PILLARS = 24;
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
 * Cinematic HiDPI Canvas visualizer engine for Keyflow.
 * - O(log N + K) visible-window binary search (smooth on 46,000+ note Black MIDIs)
 * - Flowing YouTube-style glowing wisp ribbons that drift & shed micro-sparks
 * - Upward velocity light pillars & razor-sharp laser hit-line
 * - Smooth `fxPresence` envelope so FX fade out naturally when playback pauses
 */
export class KeyflowVisualizerEngine {
  private sparks: SparkParticle[] = [];
  private smoke: SmokeParticle[] = [];
  private wisps: RibbonWisp[] = [];
  private pillars: LightPillar[] = [];
  private prevActiveNotes = new Set<number>();
  private lastThemeId: VisualThemeId | null = null;
  private spriteCache = new Map<string, HTMLCanvasElement>();
  private cachedLayoutKey = '';
  private cachedKeyMap = new Map<number, KeyGeometry>();
  private cachedWhiteCount = 1;
  private elapsed = 0;
  private fxPresence = 0;
  private wispCooldown = 0;

  private clearEffects(): void {
    this.sparks.length = 0;
    this.smoke.length = 0;
    this.wisps.length = 0;
    this.pillars.length = 0;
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
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.16, rgba(rgb, 0.78));
      grad.addColorStop(0.45, rgba(rgb, 0.25));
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
      grad.addColorStop(0, rgba(rgb, 0.24));
      grad.addColorStop(0.5, rgba(rgb, 0.08));
      grad.addColorStop(1, rgba(rgb, 0));
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
    }

    this.spriteCache.set(key, offscreen);
    return offscreen;
  }

  private getPillarSprite(hexColor: string): HTMLCanvasElement {
    const key = `pillar:${hexColor}`;
    const cached = this.spriteCache.get(key);
    if (cached) return cached;

    const w = 64;
    const h = 128;
    const offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    const octx = offscreen.getContext('2d');

    if (octx) {
      const rgb = hexToRgb(hexColor);
      // Soft vertical fade (top transparent -> bottom soft ambient glow)
      const vGrad = octx.createLinearGradient(0, 0, 0, h);
      vGrad.addColorStop(0, rgba(rgb, 0));
      vGrad.addColorStop(0.35, rgba(rgb, 0.08));
      vGrad.addColorStop(0.78, rgba(rgb, 0.34));
      vGrad.addColorStop(1, rgba(rgb, 0.52));
      octx.fillStyle = vGrad;
      octx.fillRect(0, 0, w, h);

      // Horizontal mask so left & right borders dissolve completely to zero
      octx.globalCompositeOperation = 'destination-in';
      const hGrad = octx.createLinearGradient(0, 0, w, 0);
      hGrad.addColorStop(0, 'rgba(255,255,255,0)');
      hGrad.addColorStop(0.28, 'rgba(255,255,255,0.52)');
      hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
      hGrad.addColorStop(0.72, 'rgba(255,255,255,0.52)');
      hGrad.addColorStop(1, 'rgba(255,255,255,0)');
      octx.fillStyle = hGrad;
      octx.fillRect(0, 0, w, h);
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

  private spawnWispRibbon(
    x: number,
    y: number,
    color: string,
    velocity: number,
    themeId: VisualThemeId,
  ): void {
    if (this.wisps.length >= MAX_WISPS) this.wisps.shift();
    const driftDir = Math.random() < 0.5 ? -1 : 1;
    const speedY =
      themeId === 'electric'
        ? 195 + velocity * 145
        : themeId === 'frost'
          ? 110 + velocity * 70
          : 155 + velocity * 115;

    this.wisps.push({
      headX: x + (Math.random() - 0.5) * 10,
      headY: y - 4,
      vx: driftDir * (35 + Math.random() * 55),
      vy: -speedY,
      freq: themeId === 'electric' ? 14 + Math.random() * 10 : 4.2 + Math.random() * 3.5,
      amp: themeId === 'electric' ? 58 + Math.random() * 44 : 42 + Math.random() * 38,
      phase: Math.random() * Math.PI * 2,
      trail: [{ x, y }],
      life: 0,
      maxLife:
        themeId === 'nebula' ? 1.7 + Math.random() * 0.6 : 1.15 + Math.random() * 0.55,
      width: 2.2 + velocity * 2.2,
      color,
    });
  }

  private spawnImpactBurst(
    x: number,
    y: number,
    color: string,
    velocity: number,
    themeId: VisualThemeId,
    scale: number,
    barWidth: number,
    stageHeight: number,
  ): void {
    // Subtle feathered volumetric light beam rising gently behind struck keys
    if (this.pillars.length < MAX_PILLARS && scale > 0.3) {
      this.pillars.push({
        x,
        width: Math.max(28, barWidth * 3.8),
        height: Math.min(
          stageHeight * 0.42,
          (78 + velocity * 105) * Math.max(0.5, scale),
        ),
        life: 0,
        maxLife: 0.3 + velocity * 0.14,
        color,
      });
    }

    // Spawn luminous drifting wisp ribbon periodically on accented hits (matches user's reference!)
    if (this.wispCooldown <= 0 && velocity > 0.48 && Math.random() < 0.68) {
      this.spawnWispRibbon(x, y, color, velocity, themeId);
      this.wispCooldown = themeId === 'electric' ? 0.14 : 0.22;
    }

    const count = Math.max(1, Math.round((5 + velocity * 8) * scale));
    for (let i = 0; i < count; i += 1) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();

      const spread = themeId === 'electric' ? 210 : themeId === 'frost' ? 95 : 135;
      const vx = (Math.random() - 0.5) * spread;
      const speedY =
        themeId === 'fire'
          ? 70 + Math.random() * 175
          : themeId === 'electric'
            ? 85 + Math.random() * 210
            : themeId === 'frost'
              ? 38 + Math.random() * 98
              : 48 + Math.random() * 115;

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
        vy: -speedY * (0.65 + velocity * 0.52),
        life: 0,
        maxLife:
          themeId === 'frost' || themeId === 'nebula'
            ? 0.6 + Math.random() * 0.7
            : 0.34 + Math.random() * 0.46,
        size:
          kind === 'shard'
            ? 2.8 + Math.random() * 3.2
            : kind === 'dust'
              ? 1.8 + Math.random() * 2.6
              : 1.3 + Math.random() * 2.1,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7,
        color,
        kind,
      });
    }

    if (themeId !== 'electric' && scale > 0.25) {
      const smokeCount = Math.max(1, Math.round((1 + velocity * 1.3) * scale));
      for (let i = 0; i < smokeCount; i += 1) {
        if (this.smoke.length >= MAX_SMOKE) this.smoke.shift();
        this.smoke.push({
          x: x + (Math.random() - 0.5) * 16,
          y: y - 4,
          vx: (Math.random() - 0.5) * 26,
          vy: -(38 + Math.random() * 54),
          life: 0,
          maxLife: 0.7 + Math.random() * 0.7,
          size: 16 + Math.random() * 18,
          grow: 22 + Math.random() * 18,
          phase: Math.random() * Math.PI * 2,
          color,
        });
      }
    }
  }

  private updateParticles(dt: number, themeId: VisualThemeId): void {
    this.wispCooldown = Math.max(0, this.wispCooldown - dt);

    // Advance luminous wisp ribbons & shed micro-ember specks along the curve
    for (let i = this.wisps.length - 1; i >= 0; i -= 1) {
      const w = this.wisps[i]!;
      w.life += dt;
      if (w.life >= w.maxLife) {
        this.wisps.splice(i, 1);
        continue;
      }

      const curlX = Math.sin(w.life * w.freq + w.phase) * w.amp;
      w.headX += (w.vx + curlX) * dt;
      w.headY += w.vy * dt;
      w.vy *= 0.985;
      w.trail.push({ x: w.headX, y: w.headY });
      if (w.trail.length > 26) {
        w.trail.shift();
      }

      // Shed sparkling micro-embers peeling off the curved ribbon
      if (this.sparks.length < MAX_SPARKS && Math.random() < 0.75) {
        const lifeRatio = 1 - w.life / w.maxLife;
        this.sparks.push({
          x: w.headX + (Math.random() - 0.5) * 8,
          y: w.headY + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 44,
          vy: (Math.random() - 0.6) * 32,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.45,
          size: (0.9 + Math.random() * 1.9) * (0.4 + lifeRatio * 0.6),
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          color: w.color,
          kind: themeId === 'frost' ? 'shard' : 'ember',
        });
      }
    }

    for (let i = this.pillars.length - 1; i >= 0; i -= 1) {
      const p = this.pillars[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.pillars.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const p = this.sparks[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }

      if (p.kind === 'ember') {
        p.vx += Math.sin(this.elapsed * 9 + p.rotation) * 58 * dt;
        p.vy *= 0.985;
      } else if (p.kind === 'spark') {
        p.vx *= 0.94;
        p.vy += 120 * dt;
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
  }

  private renderHitLine(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: VisualizerFrameState,
    presence: number,
  ): void {
    const baseY = height - 1.5;

    // Quiet hairline rail always visible at rest
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, baseY, width, 1.5);

    if (presence <= 0.01) return;

    const primaryRgb = hexToRgb(state.primaryColor);
    const secondaryRgb = hexToRgb(state.preset.secondaryColor);
    const intensity = state.fxIntensity * presence;

    if (state.themeId === 'clean') {
      ctx.fillStyle = rgba(primaryRgb, 0.85 * presence);
      ctx.fillRect(0, baseY - 1, width, 2);
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Volumetric glow bed radiating softly upward from the laser rail
    const bloomH = 34 * intensity;
    const bloom = ctx.createLinearGradient(0, baseY - bloomH, 0, height);
    bloom.addColorStop(0, rgba(primaryRgb, 0));
    bloom.addColorStop(0.65, rgba(primaryRgb, 0.24 * intensity));
    bloom.addColorStop(1, rgba(secondaryRgb, 0.45 * intensity));
    ctx.fillStyle = bloom;
    ctx.fillRect(0, baseY - bloomH, width, bloomH + 2);

    // Subtle animated energy corona hugging the razor rail
    const segments = Math.max(48, Math.min(120, Math.floor(width / 10)));
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let i = 0; i <= segments; i += 1) {
      const x = (i / segments) * width;
      const flicker =
        state.themeId === 'electric'
          ? (Math.sin(i * 2.1 + this.elapsed * 42) +
              Math.cos(i * 4.7 - this.elapsed * 58)) *
            1.9
          : state.themeId === 'fire'
            ? Math.abs(Math.sin(x * 0.045 + this.elapsed * 16)) * 5.2 +
              Math.abs(Math.sin(x * 0.14 - this.elapsed * 28)) * 3.4
            : Math.sin(x * 0.02 + this.elapsed * 3.2) * 2.2;
      ctx.lineTo(x, baseY - Math.abs(flicker) * intensity);
    }
    ctx.strokeStyle =
      state.themeId === 'fire'
        ? rgba(secondaryRgb, 0.72 * presence)
        : rgba(primaryRgb, 0.8 * presence);
    ctx.lineWidth = state.themeId === 'fire' ? 2.4 : 1.6;
    ctx.stroke();

    // Razor-sharp glowing laser line + white-hot filament center
    ctx.fillStyle = rgba(primaryRgb, 0.9 * presence);
    ctx.fillRect(0, baseY - 2, width, 3);
    ctx.fillStyle = `rgba(255, 250, 244, ${0.92 * presence})`;
    ctx.fillRect(0, baseY - 0.75, width, 1.5);

    ctx.restore();
  }

  private renderWisps(ctx: CanvasRenderingContext2D, fxIntensity: number): void {
    if (this.wisps.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const w of this.wisps) {
      const len = w.trail.length;
      if (len < 3) continue;

      const lifePct = w.life / w.maxLife;
      // Organic fade-in, peak glow, long graceful fade-out
      const envelope =
        lifePct < 0.15 ? lifePct / 0.15 : Math.pow(1 - (lifePct - 0.15) / 0.85, 1.55);
      const alphaBase = envelope * Math.min(1, fxIntensity);
      if (alphaBase <= 0.02) continue;

      const rgb = hexToRgb(w.color);

      // Soft wide glowing aura ribbon
      for (let i = 1; i < len; i += 1) {
        const a = w.trail[i - 1]!;
        const b = w.trail[i]!;
        const t = i / len;

        ctx.strokeStyle = rgba(rgb, alphaBase * t * 0.42);
        ctx.lineWidth = w.width * (2.6 * t + 0.6);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Crisp white-hot inner filament core
        ctx.strokeStyle = `rgba(255, 244, 232, ${alphaBase * t * 0.92})`;
        ctx.lineWidth = Math.max(0.7, w.width * 0.62 * t);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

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

    // 1. Deep pitch-black void background for maximum neon contrast
    ctx.fillStyle = '#030305';
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle octave guide lines + Middle C dashed hand split line
    ctx.lineWidth = 1;
    for (let note = state.startNote; note <= state.endNote; note += 1) {
      if (note % 12 === 0) {
        const geo = keyMap.get(note);
        if (!geo) continue;
        const x = Math.round(geo.centerX - geo.width * 0.56) + 0.5;
        if (state.colorMode === 'handSplit' && note === 60) {
          ctx.save();
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = 'rgba(232, 228, 220, 0.18)';
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
      }
    }

    // 3. O(log N + K) visible window lookup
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

    // 4. Smooth FX presence envelope (fades cleanly to rest when paused)
    const hasLiveFxDemand =
      (state.isPlaying && time >= -0.25) || state.userActiveNotes.size > 0;
    const targetPresence = hasLiveFxDemand ? 1 : 0;
    const lerpSpeed = targetPresence > this.fxPresence ? 9 : 2.6;
    this.fxPresence +=
      (targetPresence - this.fxPresence) * Math.min(1, safeDt * lerpSpeed);
    if (this.fxPresence < 0.005) this.fxPresence = 0;

    const fxEnabled = state.themeId !== 'clean' && state.preset.hasParticles;
    const activeCount = activeAtContact.size;
    const isHighDensity = visibleNotes.length > HIGH_DENSITY_THRESHOLD;
    const densityScale =
      activeCount > 14 ? 0.25 : activeCount > 8 ? 0.45 : activeCount > 4 ? 0.72 : 1;
    const fxScale = state.fxIntensity * densityScale;

    // 5. Sustain aura
    if (state.sustainActive && fxEnabled && this.fxPresence > 0.02) {
      const rgb = hexToRgb(state.primaryColor);
      const aura = ctx.createLinearGradient(0, height - 52, 0, height);
      aura.addColorStop(0, rgba(rgb, 0));
      aura.addColorStop(1, rgba(rgb, 0.18 * state.fxIntensity * this.fxPresence));
      ctx.fillStyle = aura;
      ctx.fillRect(0, height - 52, width, 52);
    }

    // 6. Emit particles & glowing wisp ribbons ONLY during active playback/keypress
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
              geo.width,
              height,
            );
            emittedThisFrame += 1;
          } else if (emittedThisFrame < 5 && Math.random() < 0.18 * fxScale) {
            this.spawnImpactBurst(
              geo.centerX,
              height - 2,
              color,
              active.velocity * 0.5,
              state.themeId,
              fxScale * 0.24,
              geo.width,
              height,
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

    // 7. Upward volumetric light pillars & soft smoke plumes behind note bars
    if (fxEnabled && (this.pillars.length > 0 || this.smoke.length > 0)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const p of this.pillars) {
        const lifeRatio = 1 - p.life / p.maxLife;
        const alpha = lifeRatio * lifeRatio * 0.3 * state.fxIntensity;
        if (alpha <= 0.01) continue;
        const sprite = this.getPillarSprite(p.color);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, p.x - p.width / 2, height - p.height, p.width, p.height);
      }
      ctx.globalAlpha = 1;

      for (const s of this.smoke) {
        const lifePct = s.life / s.maxLife;
        const alpha = Math.sin(lifePct * Math.PI) * 0.45 * state.fxIntensity;
        if (alpha <= 0.01) continue;
        const sprite = this.getSmokeSprite(s.color);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, s.x - s.size, s.y - s.size, s.size * 2, s.size * 2);
      }
      ctx.restore();
    }

    // 8. Falling translucent glass MIDI note bars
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
        ctx.fillStyle = isLit ? rgba(rgb, 0.96) : rgba(rgb, n.geo.isBlack ? 0.72 : 0.84);
        ctx.fillRect(barX, clampedTop, barW, barH);
        if (barH >= 5) {
          ctx.fillStyle = isLit ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.22)';
          ctx.fillRect(barX, clampedBottom - 2, barW, 2);
        }
        return;
      }

      const grad = ctx.createLinearGradient(barX, clampedTop, barX + barW, clampedBottom);
      grad.addColorStop(0, rgba(rgb, isLit ? 0.96 : 0.72));
      grad.addColorStop(0.55, rgba(rgb, isLit ? 0.88 : 0.44));
      grad.addColorStop(1, isLit ? 'rgba(255, 255, 255, 0.92)' : rgba(rgb, 0.88));

      ctx.fillStyle = grad;
      ctx.beginPath();
      const r = Math.min(4.5, barW * 0.28, barH * 0.4);
      ctx.roundRect(barX, clampedTop, barW, barH, r);
      ctx.fill();

      ctx.strokeStyle = isLit ? 'rgba(255, 255, 255, 0.92)' : rgba(rgb, 0.9);
      ctx.lineWidth = isLit ? 1.3 : 0.85;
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

    // 9. Luminous flowing wisp ribbons (exact cinematic YouTube effect!)
    if (fxEnabled) {
      this.renderWisps(ctx, state.fxIntensity);
    }

    // 10. Bright contact starburst flares & ember specks
    if (fxEnabled && (this.fxPresence > 0.01 || this.sparks.length > 0)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (this.fxPresence > 0.01 && activeCount <= 22) {
        for (const [note, active] of activeAtContact) {
          const geo = keyMap.get(note);
          if (!geo) continue;

          const color = this.resolveNoteColor(state, note, active.velocity, active.hand);
          const sprite = this.getGlowSprite(color);
          const flareSize =
            (32 + active.velocity * 44) * (whiteCount > 36 ? 0.85 : 1) * fxScale;

          ctx.globalAlpha = Math.min(
            1,
            (0.55 + active.velocity * 0.45) * state.fxIntensity * this.fxPresence,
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
            p.kind === 'ember' && lifeRatio > 0.5
              ? `rgba(255, 244, 214, ${alpha})`
              : rgba(rgb, alpha);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.45 + lifeRatio * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    // 11. Razor-sharp laser hit-line with smooth pause fade
    this.renderHitLine(ctx, width, height, state, this.fxPresence);
  }
}
