import { findVisibleNoteRange } from '@/lib/midi-index';
import { buildPianoKeys } from '@/lib/music';
import type { VisualizerFrameState } from '@/lib/visualizer-engine';
import type { HandAssignment } from '@/types/midi';

interface ActiveColor {
  color: string;
  velocity: number;
}

function resolveColor(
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

/**
 * Draws a crisp grand-piano keybed (with crimson felt rail, warm ivory keys,
 * beveled ebony keys, and elemental contact light spill) directly onto a
 * `<canvas>`. Used by Keyflow's WebM video exporter so recorded videos include
 * the full animated piano keyboard beneath the falling notes.
 */
export function renderCanvasPiano(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  state: VisualizerFrameState,
): void {
  const { keys, whiteKeyCount } = buildPianoKeys(state.startNote, state.endNote);
  if (whiteKeyCount === 0) return;

  const whiteW = width / whiteKeyCount;
  const blackW = whiteW * 0.6;
  const blackH = height * 0.62;
  // Top rail styled to match the active keyStyle (laser/neon/flame/minimal)
  const isNeonRail = state.keyStyle === 'neon';
  const railH = Math.max(
    isNeonRail ? 5 : 3,
    Math.round(height * (isNeonRail ? 0.032 : 0.025)),
  );
  const keyTop = y + railH;
  const keyH = height - railH;

  const time = state.currentTimeRef?.current ?? state.currentTime;
  const activeMap = new Map<number, ActiveColor>();

  for (const [note, entry] of state.userActiveNotes) {
    activeMap.set(note, {
      color: resolveColor(state, note, entry.velocity, entry.hand),
      velocity: entry.velocity,
    });
  }

  if (state.isPlaying && time >= 0) {
    const [startIdx, endIdx] = findVisibleNoteRange(state.song.notes, time, time);
    for (let i = startIdx; i < endIdx; i += 1) {
      const n = state.song.notes[i];
      if (!n) continue;
      if (state.mutedTracks.has(n.trackIndex) || state.mutedHands.has(n.hand)) continue;
      if (n.startTime <= time && n.startTime + n.duration >= time) {
        activeMap.set(n.note, {
          color: resolveColor(state, n.note, n.velocity, n.hand),
          velocity: n.velocity,
        });
      }
    }
  }

  // Dark bed behind gaps
  ctx.fillStyle = '#070709';
  ctx.fillRect(x, y, width, height);

  // Felt / laser / neon rail
  if (state.keyStyle === 'neon') {
    const railGrad = ctx.createLinearGradient(0, y, 0, keyTop);
    railGrad.addColorStop(0, state.primaryColor);
    railGrad.addColorStop(0.5, state.secondaryColor);
    railGrad.addColorStop(1, '#121218');
    ctx.fillStyle = railGrad;
    ctx.fillRect(x, y, width, railH);
  } else if (state.keyStyle === 'laser') {
    const railGrad = ctx.createLinearGradient(0, y, 0, keyTop);
    railGrad.addColorStop(0, state.primaryColor);
    railGrad.addColorStop(0.45, '#ffffff');
    railGrad.addColorStop(1, '#141418');
    ctx.fillStyle = railGrad;
    ctx.fillRect(x, y, width, railH);
  } else if (state.keyStyle === 'flame') {
    const railGrad = ctx.createLinearGradient(0, y, 0, keyTop);
    railGrad.addColorStop(0, '#1e0d08');
    railGrad.addColorStop(0.5, state.primaryColor);
    railGrad.addColorStop(1, '#120806');
    ctx.fillStyle = railGrad;
    ctx.fillRect(x, y, width, railH);
  } else {
    // Classic crimson felt rail
    const railGrad = ctx.createLinearGradient(0, y, 0, keyTop);
    railGrad.addColorStop(0, '#3d0a12');
    railGrad.addColorStop(0.5, '#7f1d28');
    railGrad.addColorStop(1, '#26060b');
    ctx.fillStyle = railGrad;
    ctx.fillRect(x, y, width, railH);
  }

  // White ivory keys with incandescent contact gradient matching live UI
  for (const key of keys) {
    if (key.isBlack) continue;
    const kx = x + key.whiteIndex * whiteW;
    const active = activeMap.get(key.note);
    const pressOffset = active ? 2 : 0;

    const grad = ctx.createLinearGradient(0, keyTop, 0, keyTop + keyH);
    if (active && state.keyStyle !== 'minimal') {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.14, state.secondaryColor);
      grad.addColorStop(0.52, active.color);
      grad.addColorStop(0.84, '#ebe6dd');
      grad.addColorStop(1, '#d8d3c9');
    } else if (active) {
      grad.addColorStop(0, active.color);
      grad.addColorStop(0.45, '#f2eee6');
      grad.addColorStop(1, '#d2ccc2');
    } else {
      grad.addColorStop(0, '#d8d4cc');
      grad.addColorStop(0.14, '#f0ede6');
      grad.addColorStop(1, '#dad5cb');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(
      kx + 0.5,
      keyTop + pressOffset,
      Math.max(1, whiteW - 1),
      keyH - pressOffset,
    );

    // Bottom ivory front lip
    ctx.fillStyle = 'rgba(90, 84, 76, 0.35)';
    ctx.fillRect(kx + 0.5, keyTop + keyH - 4, Math.max(1, whiteW - 1), 4);

    if (!active) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
      ctx.fillRect(kx + 0.5, keyTop, Math.max(1, whiteW - 1), 5);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(kx + 0.5, keyTop + pressOffset, Math.max(1, whiteW - 1), 3.5);
    }
  }

  // Black ebony keys
  for (const key of keys) {
    if (!key.isBlack) continue;
    const cx = x + (key.whiteIndex + 1) * whiteW;
    const bx = cx - blackW / 2;
    const active = activeMap.get(key.note);
    const pressOffset = active ? 2 : 0;

    // Grounded drop shadow onto white keys
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.fillRect(bx + 2, keyTop, blackW, blackH + 3);

    const bGrad = ctx.createLinearGradient(0, keyTop, 0, keyTop + blackH);
    if (active) {
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.28, active.color);
      bGrad.addColorStop(0.76, '#16181e');
      bGrad.addColorStop(1, '#08090b');
    } else {
      bGrad.addColorStop(0, '#2c2f36');
      bGrad.addColorStop(0.65, '#13151a');
      bGrad.addColorStop(1, '#050608');
    }

    ctx.fillStyle = bGrad;
    ctx.fillRect(bx, keyTop + pressOffset, blackW, blackH - pressOffset);

    // Specular ebony bevel highlight
    ctx.fillStyle = active ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.12)';
    ctx.fillRect(bx + 1, keyTop + pressOffset + 1, Math.max(1, blackW - 2), 2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(bx + 1, keyTop + blackH - 5, Math.max(1, blackW - 2), 4);
  }

  // Seamless cross-seam light spill washing over neighboring white & black keys
  if (state.themeId !== 'clean' && state.keyStyle !== 'minimal' && activeMap.size > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const key of keys) {
      const active = activeMap.get(key.note);
      if (!active) continue;
      const cx = key.isBlack
        ? x + (key.whiteIndex + 1) * whiteW
        : x + (key.whiteIndex + 0.5) * whiteW;
      const radius = whiteW * (1.8 + active.velocity * 1.15);
      const spill = ctx.createRadialGradient(cx, y + railH, 0, cx, y + railH, radius);
      spill.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      spill.addColorStop(0.24, active.color);
      spill.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = Math.min(0.85, 0.52 * state.fxIntensity);
      ctx.fillStyle = spill;
      ctx.fillRect(cx - radius, y, radius * 2, Math.min(height, radius + railH));
    }
    ctx.restore();
  }
}
