/**
 * Procedural multi-octave fBm (Fractal Brownian Motion) texture bank for
 * Keyflow's cinematic FX engine.
 *
 * Pre-baked once onto tiny offscreen canvases so smoke, fire, light shafts,
 * and optical lens flares look photographic (zero blurry circles or oval blobs)
 * while maintaining 60–120 FPS even on dense Black MIDI tracks.
 */

interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 239, g: 68, b: 68 };
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 239, g: 68, b: 68 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function rgba(rgb: Rgb, alpha: number): string {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.max(0, Math.min(1, alpha))})`;
}

// Fast deterministic hash for smooth 2D value noise
function hash2(ix: number, iy: number, seed: number): number {
  let n =
    Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    value += valueNoise2D(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return value / norm;
}

/**
 * Generates an organic multi-octave wispy smoke/cloud alpha mask (white RGB,
 * irregular turbulent alpha with curling holes & soft feathered edges).
 */
function buildSmokeMask(variant: number): HTMLCanvasElement {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const seed = 101 + variant * 97;

  for (let y = 0; y < size; y += 1) {
    const ny = (y / size) * 2 - 1;
    for (let x = 0; x < size; x += 1) {
      const nx = (x / size) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      if (dist >= 1) continue;

      // Domain-warped fBm for genuine curling vapor wisps (no circular blobs!)
      const warpX = fbm(nx * 2.2 + 4.1, ny * 2.2 - 1.7, seed, 3) - 0.5;
      const warpY = fbm(nx * 2.2 - 3.3, ny * 2.2 + 2.5, seed + 17, 3) - 0.5;
      const n = fbm(nx * 2.7 + warpX * 1.65, ny * 2.7 + warpY * 1.65, seed + 53, 4);

      const radial = Math.pow(Math.max(0, 1 - dist), 1.65);
      // Carve organic crevices & wispy filaments
      const density = Math.max(0, Math.min(1, (n - 0.28) * 1.95 * radial));

      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(density * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Generates an organic tapered turbulent flame tongue alpha mask (wide roaring
 * base narrowing into twisting flickering wisps at top).
 */
function buildFlameMask(variant: number): HTMLCanvasElement {
  const w = 72;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const seed = 313 + variant * 131;

  for (let y = 0; y < h; y += 1) {
    // v = 0 at top tip, 1 at hot base
    const v = y / (h - 1);
    const widthEnvelope =
      Math.pow(Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5), 0.72) * 0.85;
    const taperTop = Math.pow(v, 0.85);
    const verticalFade = Math.min(1, v * 2.8) * Math.min(1, (1 - v) * 4.5 + 0.12);

    for (let x = 0; x < w; x += 1) {
      const nx = (x / (w - 1)) * 2 - 1;
      const sway = (fbm(0.5, v * 3.1, seed, 3) - 0.5) * 0.55 * (1 - v);
      const distortedX = (nx - sway) / Math.max(0.08, widthEnvelope * taperTop + 0.08);
      const xDist = Math.abs(distortedX);
      if (xDist >= 1.25) continue;

      const turb = fbm(nx * 2.8, v * 4.2, seed + 29, 4);
      const shape = Math.max(0, 1 - Math.pow(xDist, 1.35));
      const flame = Math.max(
        0,
        Math.min(1, (shape * 0.92 + (turb - 0.42) * 0.88) * verticalFade),
      );

      // Encode heat intensity inside brightness so tinting preserves bright core
      const alpha = Math.pow(flame, 1.25);
      const idx = (y * w + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export class FxTextureBank {
  private smokeMasks: HTMLCanvasElement[] | null = null;
  private flameMasks: HTMLCanvasElement[] | null = null;
  private tintedCache = new Map<string, HTMLCanvasElement>();

  private ensureMasks(): void {
    if (!this.smokeMasks) {
      this.smokeMasks = [0, 1, 2, 3].map((v) => buildSmokeMask(v));
    }
    if (!this.flameMasks) {
      this.flameMasks = [0, 1, 2, 3].map((v) => buildFlameMask(v));
    }
  }

  private cached(key: string, builder: () => HTMLCanvasElement): HTMLCanvasElement {
    const hit = this.tintedCache.get(key);
    if (hit) return hit;
    if (this.tintedCache.size > 96) {
      this.tintedCache.clear();
    }
    const created = builder();
    this.tintedCache.set(key, created);
    return created;
  }

  /**
   * Returns a color-tinted organic fBm smoke cloud sprite.
   * When `dark` is true (Shadow theme), core is deep obsidian charcoal with a
   * subtle rim tint from the user's chosen color.
   */
  getSmokeSprite(hexColor: string, variant: number, dark: boolean): HTMLCanvasElement {
    this.ensureMasks();
    const v = Math.abs(variant) % 4;
    return this.cached(`sm:${dark ? 'd' : 'l'}:${v}:${hexColor}`, () => {
      const mask = this.smokeMasks![v]!;
      const c = document.createElement('canvas');
      c.width = mask.width;
      c.height = mask.height;
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      const rgb = hexToRgb(hexColor);
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = 'source-in';

      if (dark) {
        const g = ctx.createRadialGradient(
          c.width / 2,
          c.height / 2,
          c.width * 0.08,
          c.width / 2,
          c.height / 2,
          c.width * 0.5,
        );
        g.addColorStop(0, 'rgba(6, 5, 10, 0.96)');
        g.addColorStop(0.65, 'rgba(12, 10, 18, 0.85)');
        g.addColorStop(1, rgba(rgb, 0.55));
        ctx.fillStyle = g;
      } else {
        // Real atmospheric vapor mixes neutral grey-white with subtle user hue
        const r = Math.round(rgb.r * 0.72 + 52);
        const gVal = Math.round(rgb.g * 0.72 + 54);
        const b = Math.round(rgb.b * 0.72 + 58);
        const grad = ctx.createLinearGradient(0, 0, 0, c.height);
        grad.addColorStop(
          0,
          `rgba(${Math.round(r * 0.58)}, ${Math.round(gVal * 0.58)}, ${Math.round(b * 0.62)}, 0.55)`,
        );
        grad.addColorStop(0.65, `rgba(${r}, ${gVal}, ${b}, 0.82)`);
        grad.addColorStop(1, rgba(rgb, 0.95));
        ctx.fillStyle = grad;
      }
      ctx.fillRect(0, 0, c.width, c.height);
      return c;
    });
  }

  /**
   * Returns a roaring fBm flame tongue sprite tinted smoothly from incandescent
   * white-hot base -> secondary highlight -> deep user primary color tip.
   */
  getFlameSprite(
    primaryHex: string,
    secondaryHex: string,
    variant: number,
  ): HTMLCanvasElement {
    this.ensureMasks();
    const v = Math.abs(variant) % 4;
    return this.cached(`fl:${v}:${primaryHex}:${secondaryHex}`, () => {
      const mask = this.flameMasks![v]!;
      const c = document.createElement('canvas');
      c.width = mask.width;
      c.height = mask.height;
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      const p = hexToRgb(primaryHex);
      const s = hexToRgb(secondaryHex);

      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = 'source-in';

      const grad = ctx.createLinearGradient(0, 0, 0, c.height);
      grad.addColorStop(0, rgba(p, 0.08));
      grad.addColorStop(0.32, rgba(p, 0.86));
      grad.addColorStop(0.66, rgba(s, 0.95));
      grad.addColorStop(0.92, 'rgba(255, 252, 245, 0.98)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, c.width, c.height);
      return c;
    });
  }

  /**
   * Anamorphic horizontal contact flare (sharp horizontal beam + hot pinpoint
   * core + subtle vertical falloff) matching Dreaming Piano & Rousseau visuals.
   */
  getAnamorphicFlare(hexColor: string): HTMLCanvasElement {
    return this.cached(`ana:${hexColor}`, () => {
      const w = 160;
      const h = 64;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      const rgb = hexToRgb(hexColor);
      ctx.globalCompositeOperation = 'lighter';

      // Soft outer halo
      const halo = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, 32);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      halo.addColorStop(0.18, rgba(rgb, 0.72));
      halo.addColorStop(0.55, rgba(rgb, 0.16));
      halo.addColorStop(1, rgba(rgb, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      // Wide razor-soft horizontal anamorphic streak
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(1, 0.09);
      const streak = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.48);
      streak.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      streak.addColorStop(0.28, rgba(rgb, 0.68));
      streak.addColorStop(1, rgba(rgb, 0));
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      return c;
    });
  }

  /**
   * 4-point optical diffraction star glint (used for Light, Sky, Frost, and
   * bright comet spark heads like Dreaming Piano's Rush E climax).
   */
  getStarGlint(hexColor: string): HTMLCanvasElement {
    return this.cached(`star:${hexColor}`, () => {
      const size = 64;
      const half = size / 2;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      const rgb = hexToRgb(hexColor);
      ctx.globalCompositeOperation = 'lighter';

      const core = ctx.createRadialGradient(half, half, 0, half, half, 14);
      core.addColorStop(0, 'rgba(255, 255, 255, 1)');
      core.addColorStop(0.3, rgba(rgb, 0.72));
      core.addColorStop(1, rgba(rgb, 0));
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, size, size);

      // Horizontal + vertical diffraction spikes
      for (const vertical of [false, true]) {
        ctx.save();
        ctx.translate(half, half);
        if (vertical) ctx.rotate(Math.PI / 2);
        ctx.scale(1, 0.08);
        const ray = ctx.createRadialGradient(0, 0, 0, 0, 0, half * 0.94);
        ray.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        ray.addColorStop(0.32, rgba(rgb, 0.55));
        ray.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.arc(0, 0, half * 0.94, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return c;
    });
  }

  /**
   * Volumetric feathered god-ray beam sprite (diagonal-ready light shaft with
   * smooth horizontal feathering and crisp bottom base).
   */
  getGodRaySprite(hexColor: string): HTMLCanvasElement {
    return this.cached(`ray:${hexColor}`, () => {
      const w = 96;
      const h = 220;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      const rgb = hexToRgb(hexColor);
      const vGrad = ctx.createLinearGradient(0, 0, 0, h);
      vGrad.addColorStop(0, rgba(rgb, 0));
      vGrad.addColorStop(0.28, rgba(rgb, 0.14));
      vGrad.addColorStop(0.75, rgba(rgb, 0.45));
      vGrad.addColorStop(0.95, rgba(rgb, 0.85));
      vGrad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, w, h);

      // Soft horizontal feathering with a brighter crisp center core
      ctx.globalCompositeOperation = 'destination-in';
      const hGrad = ctx.createLinearGradient(0, 0, w, 0);
      hGrad.addColorStop(0, 'rgba(255,255,255,0)');
      hGrad.addColorStop(0.22, 'rgba(255,255,255,0.28)');
      hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
      hGrad.addColorStop(0.78, 'rgba(255,255,255,0.28)');
      hGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, w, h);

      return c;
    });
  }
}
