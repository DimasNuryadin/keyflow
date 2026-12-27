import { buildPianoKeys, isBlackKey, midiToNoteName } from '@/lib/music';
import type { ActiveNoteState, HandAssignment, MidiSong } from '@/types/midi';
import type { ColorModeId, VisualThemeId, VisualThemePreset } from '@/types/theme';

export interface VisualizerFrameState {
  song: MidiSong;
  currentTime: number;
  isPlaying: boolean;
  startNote: number;
  endNote: number;
  mutedTracks: Set<number>;
  mutedHands: Set<HandAssignment>;
  activeNotes: Map<number, ActiveNoteState>;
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

const MAX_SPARKS = 900;
const MAX_SMOKE = 180;
const MAX_BOLTS = 28;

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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * High-FPS HiDPI Canvas visualizer engine for Keyflow.
 * Uses additive blending, pre-rendered glow sprites, bounded particle pools,
 * and adaptive FX scaling so dense virtuoso MIDIs stay silky-smooth.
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

    const size = 128;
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
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(0.18, rgba(rgb, 0.72));
      grad.addColorStop(0.45, rgba(rgb, 0.28));
      grad.addColorStop(1, rgba(rgb, 0));
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
    }

    if (this.spriteCache.size > 24) {
      this.spriteCache.clear();
    }
    this.spriteCache.set(hexColor, offscreen);
    return offscreen;
  }

  private getSmokeSprite(hexColor: string): HTMLCanvasElement {
    const key = `smoke:${hexColor}`;
    const cached = this.spriteCache.get(key);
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
        2,
        size / 2,
        size / 2,
        size / 2,
      );
      grad.addColorStop(0, rgba(rgb, 0.28));
      grad.addColorStop(0.5, rgba(rgb, 0.11));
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
    const count = Math.max(2, Math.round((7 + velocity * 10) * scale));

    for (let i = 0; i < count; i += 1) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();

      const spread = themeId === 'electric' ? 210 : themeId === 'frost' ? 95 : 130;
      const vx = (Math.random() - 0.5) * spread;
      const speedY =
        themeId === 'fire'
          ? 70 + Math.random() * 170
          : themeId === 'electric'
            ? 80 + Math.random() * 210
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
        x: x + (Math.random() - 0.5) * 14,
        y: y - Math.random() * 4,
        vx,
        vy: -speedY * (0.65 + velocity * 0.55),
        life: 0,
        maxLife:
          themeId === 'frost' || themeId === 'nebula'
            ? 0.6 + Math.random() * 0.7
            : 0.35 + Math.random() * 0.45,
        size:
          kind === 'shard'
            ? 3 + Math.random() * 3.5
            : kind === 'dust'
              ? 2 + Math.random() * 3
              : 1.5 + Math.random() * 2.5,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7,
        color,
        kind,
      });
    }

    // Spawn curling smoke / aurora mist
    if (themeId !== 'electric' || Math.random() < 0.45) {
      const smokeCount = Math.max(1, Math.round((2 + velocity * 2) * scale));
      for (let i = 0; i < smokeCount; i += 1) {
        if (this.smoke.length >= MAX_SMOKE) this.smoke.shift();
        this.smoke.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y - 4,
          vx: (Math.random() - 0.5) * 28,
          vy: -(34 + Math.random() * 55),
          life: 0,
          maxLife: 0.75 + Math.random() * 0.75,
          size: 16 + Math.random() * 18,
          grow: 24 + Math.random() * 22,
          phase: Math.random() * Math.PI * 2,
          color,
        });
      }
    }

    // Electric branching arcs + crisp shockwave jumping upward on note attack
    if (themeId === 'electric') {
      if (this.shockwaves.length < 24) {
        this.shockwaves.push({
          x,
          y,
          radius: 4,
          maxRadius: 34 + velocity * 36,
          life: 0,
          maxLife: 0.24,
          color,
        });
      }
      if (this.bolts.length < MAX_BOLTS && Math.random() < Math.min(1, scale * 1.15)) {
        const segments = 7;
        const arcHeight = 64 + velocity * 110;
        const points: Array<{ x: number; y: number }> = [{ x, y }];
        const branches: Array<Array<{ x: number; y: number }>> = [];
        let cx = x;
        let cy = y;
        for (let s = 1; s <= segments; s += 1) {
          cx += (Math.random() - 0.5) * 34;
          cy -= arcHeight / segments;
          points.push({ x: cx, y: cy });

          if (s >= 2 && s <= segments - 2 && Math.random() < 0.48) {
            const branch: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
            let bx = cx;
            let by = cy;
            const dir = Math.random() < 0.5 ? -1 : 1;
            for (let b = 0; b < 3; b += 1) {
              bx += dir * (8 + Math.random() * 14);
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
          maxLife: 0.16 + Math.random() * 0.12,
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
        p.vx += Math.sin(this.elapsed * 9 + p.rotation) * 65 * dt;
        p.vy *= 0.985;
      } else if (p.kind === 'spark') {
        p.vx *= 0.95;
        p.vy += 120 * dt;
      } else if (p.kind === 'shard') {
        p.vx *= 0.98;
        p.vy *= 0.97;
      } else {
        p.vx += Math.cos(this.elapsed * 3 + p.rotation) * 20 * dt;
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
      const curl = Math.sin(this.elapsed * 2.6 + s.phase + s.y * 0.02);
      s.x += (s.vx + curl * (themeId === 'nebula' ? 28 : 22)) * dt;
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
        const progress = sw.life / sw.maxLife;
        sw.radius = 4 + progress * (sw.maxRadius - 4);
      }
    }
  }

  private renderHitLine(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: VisualizerFrameState,
  ): void {
    const primaryRgb = hexToRgb(state.primaryColor);
    const secondaryRgb = hexToRgb(state.preset.secondaryColor);
    const baseY = height - 2;

    if (state.themeId === 'clean') {
      ctx.fillStyle = rgba(primaryRgb, 0.75);
      ctx.fillRect(0, baseY - 1, width, 2);
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Base glow strip
    const grad = ctx.createLinearGradient(0, baseY - 26, 0, height);
    grad.addColorStop(0, rgba(primaryRgb, 0));
    grad.addColorStop(1, rgba(primaryRgb, 0.32 * state.fxIntensity));
    ctx.fillStyle = grad;
    ctx.fillRect(0, baseY - 26, width, 26);

    const segments = Math.max(48, Math.floor(width / 10));

    if (state.themeId === 'electric') {
      // Twin animated high-voltage plasma arcs
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.beginPath();
        for (let i = 0; i <= segments; i += 1) {
          const x = (i / segments) * width;
          const jitter =
            (Math.sin(i * 1.9 + this.elapsed * 38 + layer * 4) * 2.2 +
              Math.cos(i * 4.3 - this.elapsed * 52) * 1.8) *
            state.fxIntensity;
          const y = baseY - 1 + jitter;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          layer === 0 ? rgba(primaryRgb, 0.9) : 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = layer === 0 ? 3.2 : 1.2;
        ctx.stroke();
      }
    } else if (state.themeId === 'fire') {
      // Taller layered crimson-amber flame ridge inspired by the Rush E reference video
      const glowH = 48 * state.fxIntensity;
      const fireBed = ctx.createLinearGradient(0, baseY - glowH, 0, height);
      fireBed.addColorStop(0, rgba(primaryRgb, 0));
      fireBed.addColorStop(0.55, rgba(primaryRgb, 0.24 * state.fxIntensity));
      fireBed.addColorStop(1, rgba(secondaryRgb, 0.44 * state.fxIntensity));
      ctx.fillStyle = fireBed;
      ctx.fillRect(0, baseY - glowH, width, glowH);

      for (let layer = 0; layer < 3; layer += 1) {
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let i = 0; i <= segments; i += 1) {
          const x = (i / segments) * width;
          const tongue =
            Math.abs(Math.sin(x * 0.032 + this.elapsed * (9 + layer * 4) + layer * 1.9)) *
              (layer === 0 ? 12 : layer === 1 ? 7 : 3.5) +
            Math.abs(Math.sin(x * 0.095 - this.elapsed * (19 + layer * 5))) *
              (layer === 0 ? 8 : 4);
          const y = baseY - tongue * state.fxIntensity;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle =
          layer === 0
            ? rgba(primaryRgb, 0.44)
            : layer === 1
              ? rgba(secondaryRgb, 0.36)
              : 'rgba(255, 238, 210, 0.58)';
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 244, 224, 0.85)';
      ctx.fillRect(0, baseY - 1.5, width, 2);
    } else if (state.themeId === 'frost') {
      // Sharp crystalline shimmer edge
      const shimmer = ctx.createLinearGradient(0, 0, width, 0);
      shimmer.addColorStop(0, rgba(primaryRgb, 0.5));
      shimmer.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
      shimmer.addColorStop(1, rgba(secondaryRgb, 0.5));
      ctx.fillStyle = shimmer;
      ctx.fillRect(0, baseY - 1.5, width, 2.5);
    } else if (state.themeId === 'nebula') {
      // Layered cosmic aurora ribbon
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.beginPath();
        for (let i = 0; i <= segments; i += 1) {
          const x = (i / segments) * width;
          const y =
            baseY -
            3 +
            Math.sin(x * 0.015 + this.elapsed * 2.8 + layer * 2.4) *
              3.5 *
              state.fxIntensity;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = layer === 0 ? rgba(primaryRgb, 0.85) : rgba(secondaryRgb, 0.75);
        ctx.lineWidth = layer === 0 ? 3.2 : 1.6;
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

    // Immediately clear residual smoke/sparks/bolts on theme change so colors never bleed
    if (this.lastThemeId !== null && this.lastThemeId !== state.themeId) {
      this.clearEffects();
    }
    this.lastThemeId = state.themeId;

    const { keyMap, whiteCount } = this.ensureKeyLayout(
      width,
      state.startNote,
      state.endNote,
    );

    // 1. Deep obsidian studio background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#030406');
    bgGrad.addColorStop(0.75, '#050608');
    bgGrad.addColorStop(1, '#090b0f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle octave separator lines (C keys)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let note = state.startNote; note <= state.endNote; note += 1) {
      if (note % 12 === 0) {
        const geo = keyMap.get(note);
        if (!geo) continue;
        const x = Math.round(geo.centerX - geo.width * 0.56) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
    }

    // Optional sustain pedal aura
    if (state.sustainActive && state.themeId !== 'clean') {
      const rgb = hexToRgb(state.primaryColor);
      const aura = ctx.createLinearGradient(0, height - 48, 0, height);
      aura.addColorStop(0, rgba(rgb, 0));
      aura.addColorStop(1, rgba(rgb, 0.22 * state.fxIntensity));
      ctx.fillStyle = aura;
      ctx.fillRect(0, height - 48, width, 48);
    }

    // 3. Adaptive FX density scaling for ultra-dense MIDIs (Rush E / black MIDI protection)
    const activeCount = state.activeNotes.size;
    const densityScale =
      activeCount > 12 ? 0.35 : activeCount > 7 ? 0.55 : activeCount > 4 ? 0.8 : 1;
    const fxScale = state.fxIntensity * densityScale;
    const fxEnabled = state.themeId !== 'clean' && state.preset.hasParticles;

    // 4. Emit particles for newly pressed & held active notes
    if (fxEnabled) {
      const currentActiveSet = new Set<number>();

      for (const [note, active] of state.activeNotes) {
        currentActiveSet.add(note);
        const geo = keyMap.get(note);
        if (!geo) continue;

        const color = this.resolveNoteColor(state, note, active.velocity, active.hand);
        const isFreshHit = !this.prevActiveNotes.has(note);

        if (isFreshHit) {
          this.spawnImpactBurst(
            geo.centerX,
            height - 2,
            color,
            active.velocity,
            state.themeId,
            fxScale,
          );
        } else if (Math.random() < 0.32 * fxScale) {
          // Continuous trail while holding a key down
          this.spawnImpactBurst(
            geo.centerX,
            height - 2,
            color,
            active.velocity * 0.65,
            state.themeId,
            fxScale * 0.28,
          );
        }
      }

      this.prevActiveNotes = currentActiveSet;
      this.updateParticles(safeDt, state.themeId);
    } else {
      this.sparks.length = 0;
      this.smoke.length = 0;
      this.bolts.length = 0;
      this.prevActiveNotes.clear();
    }

    // 5. Render soft smoke/nebula plumes behind falling notes
    if (fxEnabled && this.smoke.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of this.smoke) {
        const lifePct = s.life / s.maxLife;
        const alpha = Math.sin(lifePct * Math.PI) * 0.6 * state.fxIntensity;
        if (alpha <= 0.01) continue;
        const sprite = this.getSmokeSprite(s.color);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, s.x - s.size, s.y - s.size, s.size * 2, s.size * 2);
      }
      ctx.restore();
    }

    // 6. Render glass-like falling MIDI note bars
    const windowStart = state.currentTime;
    const windowEnd = windowStart + state.lookaheadSeconds;
    const whiteBarQueue: Array<() => void> = [];
    const blackBarQueue: Array<() => void> = [];

    for (const n of state.song.notes) {
      if (n.startTime > windowEnd) break;
      if (n.startTime + n.duration < windowStart) continue;
      if (state.mutedTracks.has(n.trackIndex) || state.mutedHands.has(n.hand)) continue;

      const geo = keyMap.get(n.note);
      if (!geo) continue;

      const bottomY =
        height - ((n.startTime - windowStart) / state.lookaheadSeconds) * height;
      const topY =
        height -
        ((n.startTime + n.duration - windowStart) / state.lookaheadSeconds) * height;
      const clampedBottom = Math.min(height, bottomY);
      const clampedTop = Math.max(-8, topY);
      const barH = Math.max(6, clampedBottom - clampedTop);
      const barW = Math.max(4, geo.width);
      const barX = geo.centerX - barW / 2;
      const isContact =
        n.startTime <= windowStart && n.startTime + n.duration >= windowStart;
      const color = this.resolveNoteColor(state, n.note, n.velocity, n.hand);
      const rgb = hexToRgb(color);
      const radius = Math.min(5, barW * 0.3);

      const drawBar = () => {
        // Outer glow for active/contact notes
        if (fxEnabled && isContact) {
          const glowSprite = this.getGlowSprite(color);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.55 * state.fxIntensity;
          ctx.drawImage(
            glowSprite,
            geo.centerX - barW * 1.4,
            height - barW * 1.8,
            barW * 2.8,
            barW * 2.8,
          );
          ctx.restore();
        }

        // Translucent glossy body
        const grad = ctx.createLinearGradient(
          barX,
          clampedTop,
          barX + barW,
          clampedBottom,
        );
        if (state.themeId === 'clean') {
          grad.addColorStop(0, rgba(rgb, isContact ? 0.98 : 0.85));
          grad.addColorStop(1, rgba(rgb, isContact ? 0.92 : 0.72));
        } else {
          grad.addColorStop(0, rgba(rgb, isContact ? 0.95 : 0.72));
          grad.addColorStop(0.55, rgba(rgb, isContact ? 0.85 : 0.42));
          grad.addColorStop(1, isContact ? 'rgba(255, 255, 255, 0.9)' : rgba(rgb, 0.82));
        }

        drawRoundedRect(ctx, barX, clampedTop, barW, barH, radius);
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp neon/glass rim
        ctx.strokeStyle = isContact
          ? 'rgba(255, 255, 255, 0.9)'
          : rgba(rgb, state.themeId === 'clean' ? 0.5 : 0.95);
        ctx.lineWidth = isContact ? 1.4 : 1;
        ctx.stroke();

        // Subtle inner vertical specular sheen
        if (state.themeId !== 'clean' && barW >= 8) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(barX + 1.5, clampedTop + 2, Math.max(1.5, barW * 0.24), barH - 4);
        }

        // Optional note name inside falling bars
        if (state.showNoteLabelsOnBars && barH >= 16 && barW >= 14) {
          ctx.fillStyle = state.themeId === 'clean' ? '#090b0e' : '#ffffff';
          ctx.font = `600 ${Math.min(10, Math.floor(barW * 0.55))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(midiToNoteName(n.note), geo.centerX, clampedBottom - 3);
        }
      };

      if (isBlackKey(n.note)) {
        blackBarQueue.push(drawBar);
      } else {
        whiteBarQueue.push(drawBar);
      }
    }

    for (const fn of whiteBarQueue) fn();
    for (const fn of blackBarQueue) fn();

    // 7. Render glowing impact starburst flares & light spill at key contact
    if (fxEnabled) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const [note, active] of state.activeNotes) {
        const geo = keyMap.get(note);
        if (!geo) continue;

        const color = this.resolveNoteColor(state, note, active.velocity, active.hand);
        const sprite = this.getGlowSprite(color);
        const flareSize =
          (34 + active.velocity * 48) * (whiteCount > 36 ? 0.85 : 1) * fxScale;

        ctx.globalAlpha = Math.min(
          1,
          (0.55 + active.velocity * 0.45) * state.fxIntensity,
        );
        ctx.drawImage(
          sprite,
          geo.centerX - flareSize / 2,
          height - flareSize / 2,
          flareSize,
          flareSize,
        );

        // Starburst cross glints
        const rayLen = flareSize * 0.42;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(geo.centerX - rayLen, height - 2);
        ctx.lineTo(geo.centerX + rayLen, height - 2);
        ctx.moveTo(geo.centerX, height - 2 - rayLen * 0.75);
        ctx.lineTo(geo.centerX, height - 2);
        ctx.stroke();
      }

      // Render crackling electric shockwave rings & forked arcs
      for (const sw of this.shockwaves) {
        const alpha = (1 - sw.life / sw.maxLife) * 0.65 * state.fxIntensity;
        const rgb = hexToRgb(sw.color);
        ctx.strokeStyle = rgba(rgb, alpha);
        ctx.lineWidth = 1.6;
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
        ctx.strokeStyle = rgba(rgb, alpha * 0.92);
        ctx.lineWidth = 2.8;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        for (const branch of bolt.branches) {
          ctx.beginPath();
          branch.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = rgba(rgb, alpha * 0.75);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // Render sparks / embers / crystal shards / stardust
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

    // 8. Elemental hit-line right along the top edge of the piano keys
    this.renderHitLine(ctx, width, height, state);
  }
}
