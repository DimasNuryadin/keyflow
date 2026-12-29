'use client';

import { useMemo, useRef } from 'react';
import { cn } from '@/lib/cn';
import { buildPianoKeys } from '@/lib/music';
import { buildNoteToQwertyLabelMap } from '@/lib/qwerty-map';
import type { ActiveNoteState, InputSource, KeyLabelMode } from '@/types/midi';
import type { KeyStyleId } from '@/types/theme';

interface PianoKeyboardProps {
  startNote: number;
  endNote: number;
  activeNotes: Map<number, ActiveNoteState>;
  targetNotes?: Set<number>;
  labelMode: KeyLabelMode;
  baseOctave: number;
  accentColor: string;
  secondaryColor: string;
  leftHandColor: string;
  rightHandColor: string;
  colorMode: 'mono' | 'handSplit' | 'velocity';
  keyStyle?: KeyStyleId;
  hasGlow: boolean;
  onPressNote: (note: number, velocity: number, source: InputSource) => void;
  onReleaseNote: (note: number, source: InputSource) => void;
}

/**
 * Full-bleed concert-grade interactive piano keyboard (25 / 49 / 61 / 88 keys).
 * Features a classic crimson felt rail, beveled ivory & ebony shading,
 * elemental contact light spill, and pointer glissando.
 */
export function PianoKeyboard({
  startNote,
  endNote,
  activeNotes,
  targetNotes,
  labelMode,
  baseOctave,
  accentColor,
  secondaryColor,
  leftHandColor,
  rightHandColor,
  colorMode,
  keyStyle = 'laser',
  hasGlow,
  onPressNote,
  onReleaseNote,
}: PianoKeyboardProps) {
  const pointerNotesRef = useRef<Map<number, number>>(new Map());

  const { whiteKeys, blackKeys, whiteKeyCount } = useMemo(() => {
    const built = buildPianoKeys(startNote, endNote);
    return {
      whiteKeys: built.keys.filter((k) => !k.isBlack),
      blackKeys: built.keys.filter((k) => k.isBlack),
      whiteKeyCount: built.whiteKeyCount,
    };
  }, [startNote, endNote]);

  const qwertyLabels = useMemo(() => buildNoteToQwertyLabelMap(baseOctave), [baseOctave]);

  const getKeyAccent = (note: number, velocity: number): string => {
    if (colorMode === 'handSplit') {
      return note < 60 ? leftHandColor : rightHandColor;
    }
    if (colorMode === 'velocity') {
      return velocity > 0.72 ? secondaryColor : accentColor;
    }
    return accentColor;
  };

  const handlePointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
    note: number,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const rect = event.currentTarget.getBoundingClientRect();
    const relativeY = (event.clientY - rect.top) / Math.max(1, rect.height);
    const velocity = Math.max(0.45, Math.min(1, 0.45 + relativeY * 0.55));

    pointerNotesRef.current.set(event.pointerId, note);
    onPressNote(note, velocity, 'mouse');
  };

  const handlePointerEnter = (
    event: React.PointerEvent<HTMLButtonElement>,
    note: number,
  ) => {
    const prevNote = pointerNotesRef.current.get(event.pointerId);
    if (prevNote === undefined || prevNote === note) return;

    onReleaseNote(prevNote, 'mouse');
    pointerNotesRef.current.set(event.pointerId, note);
    onPressNote(note, 0.75, 'mouse');
  };

  const handlePointerUpOrCancel = (event: React.PointerEvent<HTMLButtonElement>) => {
    const prevNote = pointerNotesRef.current.get(event.pointerId);
    if (prevNote === undefined) return;
    pointerNotesRef.current.delete(event.pointerId);
    onReleaseNote(prevNote, 'mouse');
  };

  const getLabel = (note: number, name: string, label: string): string | null => {
    if (labelMode === 'off') return null;
    if (labelMode === 'cOnly') return name === 'C' ? label : null;
    if (labelMode === 'all') return whiteKeyCount > 36 ? name : label;
    if (labelMode === 'qwerty') return qwertyLabels.get(note) ?? null;
    return null;
  };

  const blackKeyWidthPct = (0.6 / Math.max(1, whiteKeyCount)) * 100;

  return (
    <div
      className="relative w-full shrink-0 bg-[#09090b] select-none"
      onPointerUp={(event) => {
        const prevNote = pointerNotesRef.current.get(event.pointerId);
        if (prevNote !== undefined) {
          pointerNotesRef.current.delete(event.pointerId);
          onReleaseNote(prevNote, 'mouse');
        }
      }}
      onPointerLeave={(event) => {
        const prevNote = pointerNotesRef.current.get(event.pointerId);
        if (prevNote !== undefined) {
          pointerNotesRef.current.delete(event.pointerId);
          onReleaseNote(prevNote, 'mouse');
        }
      }}
    >
      {/* Classic grand-piano crimson felt rail beneath the fallboard */}
      <div
        className="h-[3px] w-full bg-gradient-to-b from-[#3d0a12] via-[#7f1d28] to-[#26060b] shadow-inner"
        aria-hidden="true"
      />

      <div className="relative flex h-[146px] w-full overflow-hidden sm:h-[152px] lg:h-[168px]">
        {/* White Ivory Keys */}
        {whiteKeys.map((key) => {
          const active = activeNotes.get(key.note);
          const isTarget = Boolean(targetNotes?.has(key.note));
          const color = active ? getKeyAccent(key.note, active.velocity) : null;
          const displayLabel = getLabel(key.note, key.name, key.label);
          const isMiddleC = key.note === 60;

          return (
            <button
              key={key.note}
              type="button"
              aria-label={key.label}
              aria-pressed={Boolean(active)}
              onPointerDown={(event) => handlePointerDown(event, key.note)}
              onPointerEnter={(event) => handlePointerEnter(event, key.note)}
              onPointerUp={handlePointerUpOrCancel}
              onPointerCancel={handlePointerUpOrCancel}
              className={cn(
                'relative flex flex-1 touch-none flex-col items-center justify-end rounded-b-[4px] border-r border-b border-black/80 pb-2 transition-[transform,box-shadow,background] duration-75 focus:outline-none',
                active
                  ? 'translate-y-[2px]'
                  : isTarget
                    ? 'bg-gradient-to-b from-emerald-200 to-emerald-400'
                    : 'bg-gradient-to-b from-[#d8d4cc] via-[#f0ede6] to-[#dedad0] hover:from-[#e6e2da] hover:to-[#e9e5dc]',
              )}
              style={
                active && color
                  ? {
                      background:
                        keyStyle === 'minimal'
                          ? `linear-gradient(to bottom, ${color}55, #f4f1ec 50%, #d8d3c9)`
                          : `linear-gradient(to bottom, #ffffff 0%, ${secondaryColor} 14%, ${color} 52%, ${color}44 82%, #e4dfd5 100%)`,
                      boxShadow:
                        keyStyle === 'neon'
                          ? `inset 0 0 0 1.5px ${color}, inset 0 28px 40px -6px ${color}, 0 0 28px ${color}`
                          : hasGlow && keyStyle !== 'minimal'
                            ? `inset 0 0 14px ${color}aa, 0 0 26px -2px ${color}`
                            : `inset 0 18px 22px -8px ${color}`,
                    }
                  : {
                      boxShadow:
                        'inset 0 6px 10px -6px rgba(0,0,0,0.45), inset 0 -5px 0 rgba(130,124,114,0.32)',
                    }
              }
            >
              {active && color ? (
                <span
                  className={cn(
                    'pointer-events-none absolute inset-x-0 top-0',
                    keyStyle === 'neon' ? 'h-[5px]' : 'h-[4px]',
                  )}
                  style={{
                    background:
                      keyStyle === 'laser'
                        ? `linear-gradient(to bottom, #ffffff, ${color})`
                        : color,
                  }}
                  aria-hidden="true"
                />
              ) : null}

              {displayLabel ? (
                <span
                  className={cn(
                    'pointer-events-none font-mono leading-none font-semibold',
                    whiteKeyCount > 36 ? 'text-[8px]' : 'text-[10px]',
                    labelMode === 'qwerty'
                      ? active
                        ? 'rounded border border-zinc-900/40 bg-zinc-950/90 px-1 py-0.5 text-[9px] text-white shadow-sm'
                        : 'rounded border border-zinc-400/70 bg-white/95 px-1 py-0.5 text-[9px] text-zinc-900 shadow-sm'
                      : active
                        ? 'text-zinc-950'
                        : isMiddleC
                          ? 'font-semibold text-zinc-900'
                          : 'font-medium text-zinc-500',
                  )}
                >
                  {displayLabel}
                </span>
              ) : null}
            </button>
          );
        })}

        {/* Black Ebony Keys */}
        {blackKeys.map((key) => {
          const active = activeNotes.get(key.note);
          const isTarget = Boolean(targetNotes?.has(key.note));
          const color = active ? getKeyAccent(key.note, active.velocity) : null;
          const leftPct = ((key.whiteIndex + 1) / whiteKeyCount) * 100;
          const qwertyLabel =
            labelMode === 'qwerty' ? (qwertyLabels.get(key.note) ?? null) : null;

          return (
            <button
              key={key.note}
              type="button"
              aria-label={key.label}
              aria-pressed={Boolean(active)}
              onPointerDown={(event) => handlePointerDown(event, key.note)}
              onPointerEnter={(event) => handlePointerEnter(event, key.note)}
              onPointerUp={handlePointerUpOrCancel}
              onPointerCancel={handlePointerUpOrCancel}
              className={cn(
                'absolute top-0 z-10 flex h-[62%] -translate-x-1/2 touch-none flex-col items-center justify-end rounded-b-[4px] border-x border-b border-black pb-2 transition-[transform,box-shadow,background] duration-75 focus:outline-none',
                active
                  ? 'translate-y-[2px]'
                  : isTarget
                    ? 'border-emerald-300 bg-gradient-to-b from-emerald-500 to-emerald-700'
                    : 'bg-gradient-to-b from-[#2c2f36] via-[#14161a] to-[#050608] hover:from-[#363a42]',
              )}
              style={{
                left: `${leftPct}%`,
                width: `${blackKeyWidthPct}%`,
                background:
                  active && color
                    ? `linear-gradient(to bottom, #ffffff 0%, ${color} 28%, #16181e 78%, #08090b 100%)`
                    : undefined,
                boxShadow:
                  active && color
                    ? keyStyle === 'neon'
                      ? `inset 0 0 0 1.5px ${color}, inset 0 10px 24px ${color}, 0 0 26px ${color}`
                      : hasGlow && keyStyle !== 'minimal'
                        ? `inset 0 8px 20px ${color}, inset 0 1px 0 rgba(255,255,255,0.6), 0 0 22px ${color}`
                        : `inset 0 8px 14px ${color}`
                    : 'inset 0 -7px 0 rgba(255,255,255,0.06), inset 0 1px 0 rgba(255,255,255,0.12), 0 6px 10px rgba(0, 0, 0, 0.78)',
              }}
            >
              {qwertyLabel ? (
                <span
                  className={cn(
                    'pointer-events-none rounded border px-1 py-0.5 font-mono text-[8px] leading-none font-semibold',
                    active
                      ? 'border-white/60 bg-white text-zinc-950'
                      : 'border-white/25 bg-zinc-800/95 text-zinc-100',
                  )}
                >
                  {qwertyLabel}
                </span>
              ) : null}
            </button>
          );
        })}

        {/* Seamless cross-seam light spill washing over neighboring keys (eliminates flat bottom clip!) */}
        {hasGlow && keyStyle !== 'minimal' && activeNotes.size > 0 ? (
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[78%]"
            aria-hidden="true"
          >
            {whiteKeys.map((key) => {
              const active = activeNotes.get(key.note);
              if (!active) return null;
              const color = getKeyAccent(key.note, active.velocity);
              const leftPct = ((key.whiteIndex + 0.5) / whiteKeyCount) * 100;
              return (
                <span
                  key={`ws-${key.note}`}
                  className="absolute top-0 h-full -translate-x-1/2"
                  style={{
                    left: `${leftPct}%`,
                    width: `${(4.2 / Math.max(1, whiteKeyCount)) * 100}%`,
                    background: `radial-gradient(ellipse at 50% 0%, rgba(255,255,255,0.65) 0%, ${color}aa 22%, ${color}33 52%, transparent 78%)`,
                    mixBlendMode: 'screen',
                  }}
                />
              );
            })}
            {blackKeys.map((key) => {
              const active = activeNotes.get(key.note);
              if (!active) return null;
              const color = getKeyAccent(key.note, active.velocity);
              const leftPct = ((key.whiteIndex + 1) / whiteKeyCount) * 100;
              return (
                <span
                  key={`bs-${key.note}`}
                  className="absolute top-0 h-[85%] -translate-x-1/2"
                  style={{
                    left: `${leftPct}%`,
                    width: `${(3.8 / Math.max(1, whiteKeyCount)) * 100}%`,
                    background: `radial-gradient(ellipse at 50% 0%, rgba(255,255,255,0.72) 0%, ${color}aa 24%, ${color}2e 55%, transparent 78%)`,
                    mixBlendMode: 'screen',
                  }}
                />
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
