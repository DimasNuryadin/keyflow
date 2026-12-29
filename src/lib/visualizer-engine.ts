import { FxTextureBank, hexToRgb, rgba } from '@/lib/fx-textures';
import { findVisibleNoteRange } from '@/lib/midi-index';
import { buildPianoKeys, midiToNoteName } from '@/lib/music';
import { deriveSecondaryColor } from '@/themes/presets';
import type { ActiveNoteState, HandAssignment, MidiSong } from '@/types/midi';
import type {
  ColorModeId,
  KeyStyleId,
  NoteStyleId,
  VisualThemeId,
  VisualThemePreset,
} from '@/types/theme';

export type BackdropMode = 'dark' | 'chroma' | 'gradient' | 'image';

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
  secondaryColor: string;
  leftHandColor: string;
  rightHandColor: string;
  keyStyle: KeyStyleId;
  noteStyle: NoteStyleId;
  fxIntensity: number;
  lookaheadSeconds: number;
  showNoteLabelsOnBars: boolean;
  backdropMode?: BackdropMode;
  backdropImage?: HTMLImageElement | null;
  backdropDim?: number;
  backdropBlur?: number;
  backdropGradTop?: string;
  backdropGradBottom?: string;
}

type ParticleKind = 'spark' | 'ember' | 'shard' | 'dust' | 'flame' | 'bokeh' | 'star';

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
  variant: number;
  color: string;
  kind: ParticleKind;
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
  rotation: number;
  vRot: number;
  variant: number;
  phase: number;
  color: string;
  dark: boolean;
}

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

interface LightningBolt {
  points: Array<{ x: number; y: number }>;
  branches: Array<Array<{ x: number; y: number }>>;
  life: number;
  maxLife: number;
  color: string;
}

interface LightBeam {
  x: number;
  width: number;
  height: number;
  tilt: number;
  life: number;
  maxLife: number;
  color: string;
}

interface KeyGeometry {
  centerX: number;
  width: number;
  isBlack: boolean;
}

const MAX_SPARKS = 820;
const MAX_SMOKE = 120;
const MAX_WISPS = 14;
const MAX_BOLTS = 22;
const MAX_BEAMS = 34;
const HIGH_DENSITY_THRESHOLD = 48;

/**
 * Cinema-grade HiDPI Canvas visualizer engine powered by procedural multi-octave
 * fBm textures (`FxTextureBank`). Renders 9 color-agnostic FX styles matching
 * top YouTube piano visualizers (Dreaming Piano, Rousseau, Atlantic Lights,
 * Pianella Piano, Kassia) at 60–120 FPS even on 46,000+ note Black MIDIs.
 */
export class KeyflowVisualizerEngine {
  private textures = new FxTextureBank();
  private sparks: SparkParticle[] = [];
  private smoke: SmokeParticle[] = [];
  private wisps: RibbonWisp[] = [];
  private bolts: LightningBolt[] = [];
  private beams: LightBeam[] = [];
  private prevActiveNotes = new Set<number>();
  private lastThemeId: VisualThemeId | null = null;
  private cachedLayoutKey = '';
  private cachedKeyMap = new Map<number, KeyGeometry>();
  private cachedWhiteCount = 1;
  private elapsed = 0;
  private fxPresence = 0;
  private wispCooldown = 0;
  private ambientTimer = 0;

  private clearEffects(): void {
    this.sparks.length = 0;
    this.smoke.length = 0;
    this.wisps.length = 0;
    this.bolts.length = 0;
    this.beams.length = 0;
    this.prevActiveNotes.clear();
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
      return velocity > 0.72 ? state.secondaryColor : state.primaryColor;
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
        ? 210 + velocity * 145
        : themeId === 'frost'
          ? 110 + velocity * 70
          : 155 + velocity * 120;

    this.wisps.push({
      headX: x + (Math.random() - 0.5) * 10,
      headY: y - 4,
      vx: driftDir * (34 + Math.random() * 58),
      vy: -speedY,
      freq: themeId === 'electric' ? 14 + Math.random() * 9 : 4.2 + Math.random() * 3.5,
      amp: themeId === 'electric' ? 56 + Math.random() * 44 : 42 + Math.random() * 38,
      phase: Math.random() * Math.PI * 2,
      trail: [{ x, y }],
      life: 0,
      maxLife:
        themeId === 'aurora' ? 1.65 + Math.random() * 0.6 : 1.05 + Math.random() * 0.55,
      width: 1.6 + velocity * 1.4,
      color,
    });
  }

  private spawnElectricBolt(x: number, y: number, color: string, velocity: number): void {
    if (this.bolts.length >= MAX_BOLTS) this.bolts.shift();
    const segments = 8;
    const arcHeight = 76 + velocity * 135;
    const points: Array<{ x: number; y: number }> = [{ x, y }];
    const branches: Array<Array<{ x: number; y: number }>> = [];
    let cx = x;
    let cy = y;
    for (let s = 1; s <= segments; s += 1) {
      cx += (Math.random() - 0.5) * 38;
      cy -= arcHeight / segments;
      points.push({ x: cx, y: cy });
      if (s >= 2 && s <= segments - 2 && Math.random() < 0.52) {
        const branch: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
        let bx = cx;
        let by = cy;
        const dir = Math.random() < 0.5 ? -1 : 1;
        for (let b = 0; b < 3; b += 1) {
          bx += dir * (9 + Math.random() * 16);
          by -= 10 + Math.random() * 16;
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
    const pushSpark = (p: SparkParticle) => {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
      this.sparks.push(p);
    };
    const pushSmoke = (s: SmokeParticle) => {
      if (this.smoke.length >= MAX_SMOKE) this.smoke.shift();
      this.smoke.push(s);
    };

    if (themeId === 'fire') {
      // 1. Organic turbulent fBm flame tongues rising smoothly from the key
      const flameCount = Math.max(2, Math.round((3 + velocity * 3.5) * scale));
      for (let i = 0; i < flameCount; i += 1) {
        pushSpark({
          x: x + (Math.random() - 0.5) * Math.max(10, barWidth * 0.9),
          y: y + 4,
          vx: (Math.random() - 0.5) * 32,
          vy: -(75 + Math.random() * 125) * (0.65 + velocity * 0.48),
          life: 0,
          maxLife: 0.34 + Math.random() * 0.32,
          size: 16 + Math.random() * 20 * (0.65 + velocity * 0.55),
          rotation: (Math.random() - 0.5) * 0.25,
          vRot: (Math.random() - 0.5) * 0.6,
          variant: Math.floor(Math.random() * 4),
          color,
          kind: 'flame',
        });
      }

      // 2. Dense pinpoint micro-ember stardust cloud (Dreaming Piano Rush E look!)
      const emberCount = Math.max(4, Math.round((12 + velocity * 14) * scale));
      for (let i = 0; i < emberCount; i += 1) {
        const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.15;
        const speed = (65 + Math.random() * 205) * (0.55 + velocity * 0.55);
        pushSpark({
          x: x + (Math.random() - 0.5) * Math.max(12, barWidth * 1.25),
          y: y - Math.random() * 10,
          vx: Math.cos(spreadAngle) * speed * 0.72,
          vy: Math.sin(spreadAngle) * speed,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.78,
          size: 0.8 + Math.random() * 1.55,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          variant: 0,
          color,
          kind: 'ember',
        });
      }

      // 3. Wispy curling fBm heat-smoke plume rising behind the embers
      if (scale > 0.2) {
        const smokeCount = velocity > 0.65 ? 2 : 1;
        for (let i = 0; i < smokeCount; i += 1) {
          pushSmoke({
            x: x + (Math.random() - 0.5) * 18,
            y: y - 14 - Math.random() * 12,
            vx: (Math.random() - 0.5) * 28,
            vy: -(48 + Math.random() * 68),
            life: 0,
            maxLife: 0.95 + Math.random() * 0.8,
            size: 24 + Math.random() * 20,
            grow: 32 + Math.random() * 24,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.75,
            variant: Math.floor(Math.random() * 4),
            phase: Math.random() * Math.PI * 2,
            color,
            dark: false,
          });
        }
      }

      if (this.wispCooldown <= 0 && velocity > 0.45 && Math.random() < 0.7) {
        this.spawnWispRibbon(x, y, color, velocity, themeId);
        this.wispCooldown = 0.22;
      }
      return;
    }

    if (themeId === 'smoke') {
      // Genuine billowing fBm theater vapor lit softly from below (NO circles!)
      const count = Math.max(2, Math.round((3 + velocity * 3) * scale));
      for (let i = 0; i < count; i += 1) {
        pushSmoke({
          x: x + (Math.random() - 0.5) * Math.max(22, barWidth * 1.4),
          y: y - 8 - Math.random() * 12,
          vx: (Math.random() - 0.5) * 44,
          vy: -(44 + Math.random() * 78),
          life: 0,
          maxLife: 1.35 + Math.random() * 1.15,
          size: 28 + Math.random() * 26,
          grow: 40 + Math.random() * 34,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.55,
          variant: Math.floor(Math.random() * 4),
          phase: Math.random() * Math.PI * 2,
          color,
          dark: false,
        });
      }
      // Fine illuminated dust motes drifting through the smoke
      const dustCount = Math.max(3, Math.round((6 + velocity * 6) * scale));
      for (let i = 0; i < dustCount; i += 1) {
        pushSpark({
          x: x + (Math.random() - 0.5) * 28,
          y: y - Math.random() * 14,
          vx: (Math.random() - 0.5) * 48,
          vy: -(38 + Math.random() * 90),
          life: 0,
          maxLife: 0.9 + Math.random() * 0.85,
          size: 0.85 + Math.random() * 1.4,
          rotation: Math.random() * Math.PI * 2,
          vRot: 0,
          variant: 0,
          color,
          kind: 'dust',
        });
      }
      return;
    }

    if (themeId === 'shadow') {
      // Dark velvety obsidian fBm ink clouds rimmed from below by user color
      const count = Math.max(2, Math.round((3 + velocity * 3) * scale));
      for (let i = 0; i < count; i += 1) {
        pushSmoke({
          x: x + (Math.random() - 0.5) * 22,
          y: y - 10,
          vx: (Math.random() - 0.5) * 38,
          vy: -(48 + Math.random() * 72),
          life: 0,
          maxLife: 1.25 + Math.random() * 0.95,
          size: 26 + Math.random() * 24,
          grow: 34 + Math.random() * 26,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.65,
          variant: Math.floor(Math.random() * 4),
          phase: Math.random() * Math.PI * 2,
          color,
          dark: true,
        });
      }
      // Subtle rimmed shadow embers
      const emberCount = Math.max(3, Math.round((6 + velocity * 7) * scale));
      for (let i = 0; i < emberCount; i += 1) {
        pushSpark({
          x: x + (Math.random() - 0.5) * 22,
          y: y - 4,
          vx: (Math.random() - 0.5) * 76,
          vy: -(55 + Math.random() * 125),
          life: 0,
          maxLife: 0.65 + Math.random() * 0.7,
          size: 0.9 + Math.random() * 1.4,
          rotation: Math.random() * Math.PI * 2,
          vRot: 0,
          variant: 0,
          color,
          kind: 'ember',
        });
      }
      if (this.wispCooldown <= 0 && velocity > 0.42) {
        this.spawnWispRibbon(x, y, color, velocity, themeId);
        this.wispCooldown = 0.24;
      }
      return;
    }

    if (themeId === 'light') {
      // Dramatic volumetric god-ray shafts fanning gently upward (Pianella Piano style!)
      if (this.beams.length < MAX_BEAMS && scale > 0.18) {
        const rays = velocity > 0.72 ? 2 : 1;
        for (let r = 0; r < rays; r += 1) {
          this.beams.push({
            x,
            width: Math.max(48, barWidth * (4.4 + Math.random() * 2.8)),
            height: Math.min(
              stageHeight * 0.96,
              (240 + velocity * 280) * Math.max(0.65, scale),
            ),
            tilt: (Math.random() - 0.5) * 0.16,
            life: 0,
            maxLife: 0.62 + velocity * 0.34,
            color,
          });
        }
      }

      // Luminous golden dust + crisp twinkling star motes
      const moteCount = Math.max(5, Math.round((9 + velocity * 10) * scale));
      for (let i = 0; i < moteCount; i += 1) {
        const isBokeh = Math.random() < 0.35;
        pushSpark({
          x: x + (Math.random() - 0.5) * 42,
          y: y - 4 - Math.random() * 24,
          vx: (Math.random() - 0.5) * 64,
          vy: -(48 + Math.random() * 125),
          life: 0,
          maxLife: 0.95 + Math.random() * 1.1,
          size: isBokeh ? 5 + Math.random() * 8 : 1.1 + Math.random() * 2.2,
          rotation: Math.random() * Math.PI * 2,
          vRot: 0,
          variant: 0,
          color,
          kind: isBokeh ? 'bokeh' : 'star',
        });
      }

      // Soft warm horizon mist
      if (scale > 0.25 && Math.random() < 0.6) {
        pushSmoke({
          x: x + (Math.random() - 0.5) * 26,
          y: y - 6,
          vx: (Math.random() - 0.5) * 24,
          vy: -(24 + Math.random() * 34),
          life: 0,
          maxLife: 1.0 + Math.random() * 0.7,
          size: 28 + Math.random() * 22,
          grow: 24 + Math.random() * 22,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.25,
          variant: Math.floor(Math.random() * 4),
          phase: Math.random() * Math.PI * 2,
          color,
          dark: false,
        });
      }
      return;
    }

    if (themeId === 'electric') {
      if (Math.random() < Math.min(1, scale * 1.2)) {
        this.spawnElectricBolt(x, y, color, velocity);
      }
      const sparkCount = Math.max(5, Math.round((11 + velocity * 14) * scale));
      for (let i = 0; i < sparkCount; i += 1) {
        pushSpark({
          x: x + (Math.random() - 0.5) * 14,
          y: y - 2,
          vx: (Math.random() - 0.5) * 260,
          vy: -(95 + Math.random() * 225),
          life: 0,
          maxLife: 0.28 + Math.random() * 0.36,
          size: 1.2 + Math.random() * 1.9,
          rotation: 0,
          vRot: 0,
          variant: 0,
          color,
          kind: 'spark',
        });
      }
      if (scale > 0.28 && Math.random() < 0.45) {
        pushSmoke({
          x: x + (Math.random() - 0.5) * 16,
          y: y - 10,
          vx: (Math.random() - 0.5) * 28,
          vy: -(38 + Math.random() * 48),
          life: 0,
          maxLife: 0.75 + Math.random() * 0.55,
          size: 20 + Math.random() * 16,
          grow: 24 + Math.random() * 18,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.6,
          variant: Math.floor(Math.random() * 4),
          phase: Math.random() * Math.PI * 2,
          color,
          dark: false,
        });
      }
      if (this.wispCooldown <= 0 && velocity > 0.52) {
        this.spawnWispRibbon(x, y, color, velocity, themeId);
        this.wispCooldown = 0.2;
      }
      return;
    }

    if (themeId === 'aurora' || themeId === 'sky') {
      if (this.beams.length < MAX_BEAMS && scale > 0.2) {
        this.beams.push({
          x,
          width: Math.max(52, barWidth * 5.6),
          height: Math.min(stageHeight * 0.85, 190 + velocity * 220),
          tilt: (Math.random() - 0.5) * 0.08,
          life: 0,
          maxLife: 0.8 + velocity * 0.35,
          color,
        });
      }
      const count = Math.max(4, Math.round((7 + velocity * 7) * scale));
      for (let i = 0; i < count; i += 1) {
        pushSpark({
          x: x + (Math.random() - 0.5) * 32,
          y: y - 6,
          vx: (Math.random() - 0.5) * 52,
          vy: -(42 + Math.random() * 98),
          life: 0,
          maxLife: 1.05 + Math.random() * 1.0,
          size: themeId === 'sky' ? 1.8 + Math.random() * 3.0 : 1.4 + Math.random() * 2.4,
          rotation: Math.random() * Math.PI * 2,
          vRot: 0,
          variant: 0,
          color,
          kind: 'star',
        });
      }
      if (this.wispCooldown <= 0 && velocity > 0.45 && Math.random() < 0.6) {
        this.spawnWispRibbon(x, y, color, velocity, themeId);
        this.wispCooldown = 0.28;
      }
      return;
    }

    // Frost: crystalline shards + sub-zero fBm vapor
    const count = Math.max(4, Math.round((7 + velocity * 7) * scale));
    for (let i = 0; i < count; i += 1) {
      pushSpark({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 4,
        vx: (Math.random() - 0.5) * 110,
        vy: -(45 + Math.random() * 125),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.72,
        size: 2.6 + Math.random() * 3.4,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 6,
        variant: 0,
        color,
        kind: 'shard',
      });
    }
    pushSmoke({
      x: x + (Math.random() - 0.5) * 20,
      y: y - 8,
      vx: (Math.random() - 0.5) * 32,
      vy: -(30 + Math.random() * 48),
      life: 0,
      maxLife: 0.95 + Math.random() * 0.75,
      size: 22 + Math.random() * 20,
      grow: 26 + Math.random() * 22,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.5,
      variant: Math.floor(Math.random() * 4),
      phase: Math.random() * Math.PI * 2,
      color,
      dark: false,
    });
  }

  private updateParticles(dt: number, themeId: VisualThemeId): void {
    this.wispCooldown = Math.max(0, this.wispCooldown - dt);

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
      if (w.trail.length > 28) w.trail.shift();

      // Trailing pinpoint stardust along comet tail (like climax_01!)
      if (this.sparks.length < MAX_SPARKS && Math.random() < 0.88) {
        const lifeRatio = 1 - w.life / w.maxLife;
        this.sparks.push({
          x: w.headX + (Math.random() - 0.5) * 11,
          y: w.headY + (Math.random() - 0.5) * 11,
          vx: (Math.random() - 0.5) * 44,
          vy: (Math.random() - 0.5) * 32,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.55,
          size: (0.75 + Math.random() * 1.4) * (0.45 + lifeRatio * 0.55),
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          variant: 0,
          color: w.color,
          kind: themeId === 'frost' ? 'shard' : 'ember',
        });
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i -= 1) {
      const b = this.beams[i]!;
      b.life += dt;
      if (b.life >= b.maxLife) this.beams.splice(i, 1);
    }

    for (let i = this.bolts.length - 1; i >= 0; i -= 1) {
      const bolt = this.bolts[i]!;
      bolt.life += dt;
      if (bolt.life >= bolt.maxLife) this.bolts.splice(i, 1);
    }

    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const p = this.sparks[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }

      if (p.kind === 'flame') {
        p.vx += Math.sin(this.elapsed * 11 + p.rotation * 5) * 58 * dt;
        p.vy *= 0.968;
        p.size *= 0.985;
      } else if (p.kind === 'ember') {
        p.vx += Math.sin(this.elapsed * 8.5 + p.rotation) * 66 * dt;
        p.vy *= 0.982;
      } else if (p.kind === 'spark') {
        p.vx *= 0.94;
        p.vy += 130 * dt;
      } else if (p.kind === 'bokeh' || p.kind === 'star') {
        p.vx += Math.sin(this.elapsed * 2 + p.rotation) * 18 * dt;
        p.vy *= 0.99;
      } else {
        p.vx *= 0.982;
        p.vy *= 0.972;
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
      const curl = Math.sin(this.elapsed * 1.9 + s.phase + s.y * 0.016);
      s.x += (s.vx + curl * (themeId === 'smoke' ? 34 : 22)) * dt;
      s.y += s.vy * dt;
      s.size += s.grow * dt;
      s.rotation += s.vRot * dt;
      s.vy *= 0.988;
    }
  }

  private renderAtmosphereBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: VisualizerFrameState,
    presence: number,
  ): void {
    const primaryRgb = hexToRgb(state.primaryColor);
    const secondaryRgb = hexToRgb(state.secondaryColor);

    if (state.themeId === 'light' && presence > 0.02) {
      // Warm horizon ambient glow bathing the lower sky (golden hour feel!)
      const g = ctx.createLinearGradient(0, height * 0.25, 0, height);
      g.addColorStop(0, rgba(primaryRgb, 0));
      g.addColorStop(0.7, rgba(primaryRgb, 0.08 * state.fxIntensity * presence));
      g.addColorStop(1, rgba(secondaryRgb, 0.2 * state.fxIntensity * presence));
      ctx.fillStyle = g;
      ctx.fillRect(0, height * 0.25, width, height * 0.75);
      return;
    }

    if (state.themeId === 'sky') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#02040b');
      grad.addColorStop(0.5, rgba(primaryRgb, 0.1 * Math.max(0.28, presence)));
      grad.addColorStop(1, rgba(secondaryRgb, 0.22 * Math.max(0.22, presence)));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      return;
    }

    if (state.themeId === 'aurora' && presence > 0.02) {
      // Curved undulating northern-lights silk ribbons (NOT flat rectangles!)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bands = 4;
      for (let b = 0; b < bands; b += 1) {
        const col = b % 2 === 0 ? primaryRgb : secondaryRgb;
        const baseY = height * (0.28 + b * 0.11);
        const thickness = height * (0.26 + (b % 2) * 0.1);
        ctx.beginPath();
        const steps = 18;
        for (let i = 0; i <= steps; i += 1) {
          const x = (i / steps) * width;
          const wave =
            Math.sin(i * 0.55 + this.elapsed * (0.45 + b * 0.08) + b * 1.9) *
              (height * 0.07) +
            Math.cos(i * 0.9 - this.elapsed * 0.35 + b) * (height * 0.03);
          const y = baseY + wave;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = steps; i >= 0; i -= 1) {
          const x = (i / steps) * width;
          const wave =
            Math.sin(i * 0.55 + this.elapsed * (0.45 + b * 0.08) + b * 1.9) *
              (height * 0.07) +
            Math.cos(i * 0.9 - this.elapsed * 0.35 + b) * (height * 0.03);
          ctx.lineTo(x, baseY + wave + thickness);
        }
        ctx.closePath();

        const g = ctx.createLinearGradient(0, baseY - 20, 0, baseY + thickness);
        g.addColorStop(0, rgba(col, 0));
        g.addColorStop(0.35, rgba(col, 0.11 * state.fxIntensity * presence));
        g.addColorStop(0.75, rgba(col, 0.04 * state.fxIntensity * presence));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Renders the full-width keybed laser/plasma/neon/flame beam.
   * For `laser` & `flame`, includes authentic flickering micro-lightning
   * corona filaments across the entire beam width (just like Dreaming Piano).
   */
  private renderHitLine(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: VisualizerFrameState,
    presence: number,
  ): void {
    const baseY = height - 1.5;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, baseY, width, 1.5);

    if (presence <= 0.01) return;

    const primaryRgb = hexToRgb(state.primaryColor);
    const secondaryRgb = hexToRgb(state.secondaryColor);
    const intensity = state.fxIntensity * presence;
    const style = state.keyStyle;

    if (style === 'minimal') {
      ctx.fillStyle = rgba(primaryRgb, 0.85 * presence);
      ctx.fillRect(0, baseY - 1, width, 2);
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (style === 'neon') {
      const bloomH = 44 * intensity;
      const bloom = ctx.createLinearGradient(0, baseY - bloomH, 0, height);
      bloom.addColorStop(0, rgba(primaryRgb, 0));
      bloom.addColorStop(0.5, rgba(primaryRgb, 0.36 * intensity));
      bloom.addColorStop(1, rgba(secondaryRgb, 0.68 * intensity));
      ctx.fillStyle = bloom;
      ctx.fillRect(0, baseY - bloomH, width, bloomH + 2);

      ctx.fillStyle = rgba(primaryRgb, 0.96 * presence);
      ctx.fillRect(0, baseY - 3.5, width, 5);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * presence})`;
      ctx.fillRect(0, baseY - 1.5, width, 2);
      ctx.restore();
      return;
    }

    if (style === 'flame') {
      const glowH = 44 * intensity;
      const bed = ctx.createLinearGradient(0, baseY - glowH, 0, height);
      bed.addColorStop(0, rgba(primaryRgb, 0));
      bed.addColorStop(0.55, rgba(primaryRgb, 0.28 * intensity));
      bed.addColorStop(1, rgba(secondaryRgb, 0.52 * intensity));
      ctx.fillStyle = bed;
      ctx.fillRect(0, baseY - glowH, width, glowH + 2);

      const segments = Math.max(48, Math.min(120, Math.floor(width / 10)));
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let i = 0; i <= segments; i += 1) {
          const x = (i / segments) * width;
          const tongue =
            Math.abs(
              Math.sin(x * 0.036 + this.elapsed * (11 + layer * 5) + layer * 1.8),
            ) *
              (layer === 0 ? 12 : 6) +
            Math.abs(Math.sin(x * 0.11 - this.elapsed * (22 + layer * 6))) *
              (layer === 0 ? 7 : 3.5);
          ctx.lineTo(x, baseY - tongue * intensity);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle =
          layer === 0
            ? rgba(primaryRgb, 0.45 * presence)
            : rgba(secondaryRgb, 0.42 * presence);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(255, 250, 244, ${0.9 * presence})`;
      ctx.fillRect(0, baseY - 1, width, 1.8);
      ctx.restore();
      return;
    }

    // Default `laser` style: Dreaming Piano-style crackling plasma beam across keybed!
    const bloomH = 34 * intensity;
    const bloom = ctx.createLinearGradient(0, baseY - bloomH, 0, height);
    bloom.addColorStop(0, rgba(primaryRgb, 0));
    bloom.addColorStop(0.62, rgba(primaryRgb, 0.28 * intensity));
    bloom.addColorStop(1, rgba(secondaryRgb, 0.58 * intensity));
    ctx.fillStyle = bloom;
    ctx.fillRect(0, baseY - bloomH, width, bloomH + 2);

    // Animated organic plasma corona hugging the laser beam (Dreaming Piano look —
    // fine midpoint-jittered horizontal strands, NOT a coarse sawtooth wave, and
    // reserved for energetic themes so Smoke/Light/Aurora/Sky stay serene!)
    if (
      state.themeId === 'fire' ||
      state.themeId === 'electric' ||
      state.themeId === 'shadow'
    ) {
      const segs = Math.max(120, Math.min(280, Math.floor(width / 4.5)));
      const tick = Math.floor(this.elapsed * 26);
      const strands = state.themeId === 'electric' ? 3 : 2;
      for (let strand = 0; strand < strands; strand += 1) {
        ctx.beginPath();
        let prevY = 0;
        for (let i = 0; i <= segs; i += 1) {
          const x = (i / segs) * width;
          const h1 = Math.sin(i * 19.31 + tick * (71.7 + strand * 29.3)) * 43758.5453;
          const n1 = h1 - Math.floor(h1);
          const h2 = Math.sin(x * 0.045 + this.elapsed * (12 + strand * 4)) * 0.5 + 0.5;
          const spike =
            n1 > 0.84
              ? (n1 - 0.55) * (state.themeId === 'electric' ? 18 : 13)
              : (n1 - 0.5) * 4.2;
          const smooth = prevY * 0.42 + Math.abs(spike) * (0.45 + h2 * 0.55) * 0.58;
          prevY = smooth;
          const y = baseY - smooth * intensity * (strand === 0 ? 1 : 0.62);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          strand === 0
            ? rgba(primaryRgb, 0.72 * presence)
            : rgba(secondaryRgb, 0.55 * presence);
        ctx.lineWidth = strand === 0 ? 1.5 : 0.85;
        ctx.stroke();
      }
    }

    // Crisp incandescent white-hot horizontal beam core
    ctx.fillStyle = rgba(primaryRgb, 0.94 * presence);
    ctx.fillRect(0, baseY - 2, width, 3);
    ctx.fillStyle = `rgba(255, 252, 248, ${0.98 * presence})`;
    ctx.fillRect(0, baseY - 0.85, width, 1.7);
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
      const envelope =
        lifePct < 0.14 ? lifePct / 0.14 : Math.pow(1 - (lifePct - 0.14) / 0.86, 1.45);
      const alphaBase = envelope * Math.min(1, fxIntensity);
      if (alphaBase <= 0.02) continue;

      const rgb = hexToRgb(w.color);
      for (let i = 1; i < len; i += 1) {
        const a = w.trail[i - 1]!;
        const b = w.trail[i]!;
        const t = i / len;

        ctx.strokeStyle = rgba(rgb, alphaBase * t * 0.42);
        ctx.lineWidth = w.width * (2.5 * t + 0.5);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 250, 244, ${alphaBase * t * 0.9})`;
        ctx.lineWidth = Math.max(0.65, w.width * 0.55 * t);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Bright diffraction star glint on comet head (climax_01 style!)
      const head = w.trail[len - 1]!;
      const star = this.textures.getStarGlint(w.color);
      const starSize = 18 + envelope * 18;
      ctx.globalAlpha = Math.min(1, alphaBase * 0.92);
      ctx.drawImage(
        star,
        head.x - starSize / 2,
        head.y - starSize / 2,
        starSize,
        starSize,
      );
      ctx.globalAlpha = 1;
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

    // 1. Stage backdrop (dark void, chroma green screen, custom gradient, or cover image)
    if (state.backdropMode === 'chroma') {
      ctx.fillStyle = '#00ff00';
      ctx.fillRect(0, 0, width, height);
    } else if (state.backdropMode === 'gradient') {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, state.backdropGradTop || '#090d1a');
      bgGrad.addColorStop(1, state.backdropGradBottom || '#1e1b4b');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);
    } else if (
      state.backdropMode === 'image' &&
      state.backdropImage &&
      state.backdropImage.complete &&
      state.backdropImage.naturalWidth > 0
    ) {
      const img = state.backdropImage;
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const canvasRatio = width / Math.max(1, height);
      let drawW = width;
      let drawH = height;
      let drawX = 0;
      let drawY = 0;
      if (imgRatio > canvasRatio) {
        drawW = height * imgRatio;
        drawX = (width - drawW) / 2;
      } else {
        drawH = width / imgRatio;
        drawY = (height - drawH) / 2;
      }
      const blurPx = Math.max(0, Math.min(20, state.backdropBlur ?? 0));
      const pad = blurPx * 1.5;
      if (blurPx > 0.25) {
        ctx.save();
        ctx.filter = `blur(${blurPx}px)`;
        ctx.drawImage(img, drawX - pad, drawY - pad, drawW + pad * 2, drawH + pad * 2);
        ctx.restore();
      } else {
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }
      const dim = Math.max(0, Math.min(0.92, state.backdropDim ?? 0.62));
      ctx.fillStyle = `rgba(4, 4, 6, ${dim})`;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#030305';
      ctx.fillRect(0, 0, width, height);
    }

    // 2. O(log N + K) visible window lookup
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

    // 3. Smooth FX presence envelope (fades cleanly to rest on pause)
    const hasLiveFxDemand =
      (state.isPlaying && time >= -0.25) || state.userActiveNotes.size > 0;
    const targetPresence = hasLiveFxDemand ? 1 : 0;
    const lerpSpeed = targetPresence > this.fxPresence ? 9 : 2.6;
    this.fxPresence +=
      (targetPresence - this.fxPresence) * Math.min(1, safeDt * lerpSpeed);
    if (this.fxPresence < 0.005) this.fxPresence = 0;

    // 4. Atmospheric sky / aurora / golden-hour horizon backdrop (skip on chroma key)
    if (state.backdropMode !== 'chroma') {
      this.renderAtmosphereBackdrop(ctx, width, height, state, this.fxPresence);
    }

    // 5. Crisp octave guide lines + Middle C dashed hand split line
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

    const fxEnabled = state.themeId !== 'clean' && state.preset.hasParticles;
    const activeCount = activeAtContact.size;
    const isHighDensity = visibleNotes.length > HIGH_DENSITY_THRESHOLD;
    const densityScale =
      activeCount > 14 ? 0.28 : activeCount > 8 ? 0.48 : activeCount > 4 ? 0.74 : 1;
    const fxScale = state.fxIntensity * densityScale;

    // Ambient twinkling dust / stars for `sky`, `aurora`, and `light`
    if (
      fxEnabled &&
      (state.themeId === 'sky' ||
        state.themeId === 'aurora' ||
        state.themeId === 'light') &&
      this.fxPresence > 0.15
    ) {
      this.ambientTimer -= safeDt;
      if (this.ambientTimer <= 0 && this.sparks.length < MAX_SPARKS) {
        this.ambientTimer = state.themeId === 'light' ? 0.14 : 0.16;
        this.sparks.push({
          x: Math.random() * width,
          y: height - Math.random() * height * 0.75,
          vx: (Math.random() - 0.5) * 18,
          vy: -(10 + Math.random() * 24),
          life: 0,
          maxLife: 1.9 + Math.random() * 1.4,
          size: 1.4 + Math.random() * 2.2,
          rotation: Math.random() * Math.PI * 2,
          vRot: 0,
          variant: 0,
          color: Math.random() < 0.5 ? state.primaryColor : state.secondaryColor,
          kind: 'star',
        });
      }
    }

    // 6. Emit particles strictly during active playback / live keypress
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
          } else if (emittedThisFrame < 5 && Math.random() < 0.24 * fxScale) {
            this.spawnImpactBurst(
              geo.centerX,
              height - 2,
              color,
              active.velocity * 0.55,
              state.themeId,
              fxScale * 0.28,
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

    // 7. Organic domain-warped fBm smoke clouds behind falling notes (NO circles!)
    if (fxEnabled && this.smoke.length > 0) {
      for (const s of this.smoke) {
        const lifePct = s.life / s.maxLife;
        const envelope =
          lifePct < 0.16 ? lifePct / 0.16 : Math.pow(1 - (lifePct - 0.16) / 0.84, 1.3);
        const alpha =
          envelope *
          (s.dark ? 0.78 : state.themeId === 'smoke' ? 0.34 : 0.28) *
          state.fxIntensity;
        if (alpha <= 0.01) continue;

        const sprite = this.textures.getSmokeSprite(s.color, s.variant, s.dark);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rotation);
        // Use `screen` (never blown-out `lighter`!) for photographic smoky depth
        ctx.globalCompositeOperation = s.dark ? 'source-over' : 'screen';
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, -s.size, -s.size, s.size * 2, s.size * 2);
        ctx.restore();
      }
    }

    // 8. Volumetric diagonal/vertical god-ray beams (Light, Aurora, Sky)
    if (fxEnabled && this.beams.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const b of this.beams) {
        const lifeRatio = 1 - b.life / b.maxLife;
        const alpha = lifeRatio * lifeRatio * 0.52 * state.fxIntensity;
        if (alpha <= 0.01) continue;
        const sprite = this.textures.getGodRaySprite(b.color);
        ctx.save();
        ctx.translate(b.x, height);
        ctx.rotate(b.tilt);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, -b.width / 2, -b.height, b.width, b.height);
        ctx.restore();
      }
      ctx.restore();
    }

    // 9. Sustain aura
    if (state.sustainActive && fxEnabled && this.fxPresence > 0.02) {
      const rgb = hexToRgb(state.primaryColor);
      const aura = ctx.createLinearGradient(0, height - 56, 0, height);
      aura.addColorStop(0, rgba(rgb, 0));
      aura.addColorStop(1, rgba(rgb, 0.16 * state.fxIntensity * this.fxPresence));
      ctx.fillStyle = aura;
      ctx.fillRect(0, height - 56, width, 56);
    }

    // 10. Falling MIDI note bars — deep jewel glass with crisp neon outer bloom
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
      const r = Math.min(4.5, barW * 0.28, barH * 0.4);

      if (isHighDensity || state.noteStyle === 'solid') {
        ctx.fillStyle = isLit ? rgba(rgb, 0.98) : rgba(rgb, n.geo.isBlack ? 0.78 : 0.92);
        ctx.fillRect(barX, clampedTop, barW, barH);
        if (barH >= 5) {
          ctx.fillStyle = isLit ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.24)';
          ctx.fillRect(barX, clampedBottom - 2, barW, 2);
        }
        return;
      }

      if (state.noteStyle === 'neon') {
        ctx.beginPath();
        ctx.roundRect(barX, clampedTop, barW, barH, r);
        ctx.fillStyle = isLit ? rgba(rgb, 0.48) : rgba(rgb, 0.14);
        ctx.fill();
        ctx.strokeStyle = rgba(rgb, isLit ? 0.55 : 0.3);
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = isLit ? '#ffffff' : rgba(rgb, 0.98);
        ctx.lineWidth = isLit ? 1.8 : 1.35;
        ctx.stroke();
      } else if (state.noteStyle === 'plasma') {
        const core = hexToRgb(deriveSecondaryColor(color));
        const grad = ctx.createLinearGradient(
          barX,
          clampedTop,
          barX + barW,
          clampedBottom,
        );
        grad.addColorStop(0, rgba(rgb, 0.96));
        grad.addColorStop(0.5, rgba(core, isLit ? 1 : 0.9));
        grad.addColorStop(1, isLit ? '#ffffff' : rgba(rgb, 0.96));
        ctx.beginPath();
        ctx.roundRect(barX, clampedTop, barW, barH, r);
        ctx.fillStyle = grad;
        ctx.fill();
      } else {
        // Dreaming Piano-style deep translucent glass bar with glowing outer rim
        if (state.themeId !== 'clean') {
          ctx.beginPath();
          ctx.roundRect(barX, clampedTop, barW, barH, r);
          ctx.strokeStyle = rgba(rgb, isLit ? 0.45 : 0.22);
          ctx.lineWidth = isLit ? 4.5 : 3;
          ctx.stroke();
        }

        const grad = ctx.createLinearGradient(
          barX,
          clampedTop,
          barX + barW,
          clampedBottom,
        );
        grad.addColorStop(0, rgba(rgb, isLit ? 0.85 : 0.56));
        grad.addColorStop(0.5, rgba(rgb, isLit ? 0.72 : 0.34));
        grad.addColorStop(1, isLit ? 'rgba(255, 250, 245, 0.95)' : rgba(rgb, 0.82));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(barX, clampedTop, barW, barH, r);
        ctx.fill();

        ctx.strokeStyle = isLit ? 'rgba(255, 255, 255, 0.95)' : rgba(rgb, 0.92);
        ctx.lineWidth = isLit ? 1.4 : 1;
        ctx.stroke();

        // Crisp internal vertical glass sheen
        if (barW >= 8 && state.themeId !== 'clean') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.fillRect(barX + 1.5, clampedTop + 2, Math.max(1.5, barW * 0.2), barH - 4);
        }
      }

      if (state.showNoteLabelsOnBars && barH >= 16 && barW >= 14) {
        ctx.fillStyle =
          state.themeId === 'clean' || state.noteStyle === 'plasma'
            ? '#090b0e'
            : '#ffffff';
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

    // 11. Flowing glowing comet wisps with diffraction star-glint heads
    if (fxEnabled) {
      this.renderWisps(ctx, state.fxIntensity);
    }

    // 12. Foreground fBm flames, lightning bolts, embers, bokeh, diffraction flares
    if (
      fxEnabled &&
      (this.fxPresence > 0.01 || this.sparks.length > 0 || this.bolts.length > 0)
    ) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Anamorphic horizontal contact flares (crisp streak, NOT clipped round white egg!)
      if (this.fxPresence > 0.01 && activeCount <= 22) {
        for (const [note, active] of activeAtContact) {
          const geo = keyMap.get(note);
          if (!geo) continue;
          const color = this.resolveNoteColor(state, note, active.velocity, active.hand);
          const flare = this.textures.getAnamorphicFlare(color);
          const scaleMul = (0.7 + active.velocity * 0.65) * (whiteCount > 36 ? 0.85 : 1);
          const fw = 128 * scaleMul * Math.max(0.65, fxScale);
          const fh = 42 * scaleMul * Math.max(0.65, fxScale);
          ctx.globalAlpha = Math.min(
            1,
            (0.6 + active.velocity * 0.4) * state.fxIntensity * this.fxPresence,
          );
          ctx.drawImage(flare, geo.centerX - fw / 2, height - fh * 0.56, fw, fh);

          // For `light` and `frost`, add a crisp 4-point diffraction star right at contact
          if (state.themeId === 'light' || state.themeId === 'frost') {
            const star = this.textures.getStarGlint(color);
            const sz = (36 + active.velocity * 32) * Math.max(0.65, fxScale);
            ctx.globalAlpha = Math.min(1, 0.85 * state.fxIntensity * this.fxPresence);
            ctx.drawImage(star, geo.centerX - sz / 2, height - sz * 0.55, sz, sz);
          }
        }
        ctx.globalAlpha = 1;
      }

      // Forked lightning bolts
      for (const bolt of this.bolts) {
        const alpha = 1 - bolt.life / bolt.maxLife;
        const rgb = hexToRgb(bolt.color);
        ctx.beginPath();
        bolt.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = rgba(rgb, alpha * 0.94);
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
        ctx.lineWidth = 1.15;
        ctx.stroke();

        for (const branch of bolt.branches) {
          ctx.beginPath();
          branch.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = rgba(rgb, alpha * 0.78);
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }

      for (const p of this.sparks) {
        const lifeRatio = 1 - p.life / p.maxLife;
        const rgb = hexToRgb(p.color);
        const alpha = lifeRatio * Math.min(1, state.fxIntensity);

        if (p.kind === 'flame') {
          const secondary = deriveSecondaryColor(p.color);
          const sprite = this.textures.getFlameSprite(p.color, secondary, p.variant);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = Math.min(1, alpha * 0.62);
          ctx.drawImage(
            sprite,
            -p.size * 0.85,
            -p.size * 2.1,
            p.size * 1.7,
            p.size * 2.25,
          );
          ctx.restore();
        } else if (p.kind === 'bokeh') {
          const flare = this.textures.getStarGlint(p.color);
          ctx.globalAlpha = Math.min(1, alpha * 0.45);
          ctx.drawImage(flare, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
          ctx.globalAlpha = 1;
        } else if (p.kind === 'star') {
          const twinkle = 0.7 + 0.3 * Math.sin(this.elapsed * 9 + p.rotation * 4);
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.92 * twinkle})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = rgba(rgb, alpha * 0.55 * twinkle);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.15, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'shard') {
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
          ctx.lineTo(p.x - p.vx * 0.036, p.y - p.vy * 0.036);
          ctx.stroke();
        } else {
          // Crisp pinpoint glowing ember/dust speck (NO big blurry dots!)
          ctx.fillStyle =
            p.kind === 'ember' && lifeRatio > 0.55
              ? `rgba(255, 250, 240, ${alpha})`
              : rgba(rgb, alpha * 0.95);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.45 + lifeRatio * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    // 13. Full-width crackling plasma/laser/neon/flame hit-line
    this.renderHitLine(ctx, width, height, state, this.fxPresence);
  }
}
