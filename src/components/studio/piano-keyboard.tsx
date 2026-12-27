'use client';

import { useMemo, useRef } from 'react';
import { cn } from '@/lib/cn';
import { buildPianoKeys } from '@/lib/music';
import { buildNoteToQwertyLabelMap } from '@/lib/qwerty-map';
import type { ActiveNoteState, InputSource, KeyLabelMode } from '@/types/midi';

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

      <div className="relative flex h-[132px] w-full sm:h-[148px] lg:h-[164px]">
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
                  ? 'translate-y-[2.5px] bg-gradient-to-b from-[#e4e1db] via-[#f4f1ec] to-[#d8d3c9]'
                  : isTarget
                    ? 'bg-gradient-to-b from-emerald-200 to-emerald-400'
                    : 'bg-gradient-to-b from-[#d8d4cc] via-[#f0ede6] to-[#dedad0] hover:from-[#e6e2da] hover:to-[#e9e5dc]',
              )}
              style={
                active && color
                  ? {
                      boxShadow: hasGlow
                        ? `inset 0 22px 34px -8px ${color}, inset 0 -4px 8px rgba(0,0,0,0.18), 0 0 18px -2px ${color}99`
                        : `inset 0 16px 20px -8px ${color}`,
                    }
                  : {
                      boxShadow:
                        'inset 0 6px 10px -6px rgba(0,0,0,0.45), inset 0 -5px 0 rgba(130,124,114,0.32)',
                    }
              }
            >
              {active && color ? (
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 h-[4px]"
                  style={{
                    background: `linear-gradient(to bottom, #ffffff, ${color})`,
                  }}
                  aria-hidden="true"
                />
              ) : null}

              {displayLabel ? (
                <span
                  className={cn(
                    'pointer-events-none font-mono leading-none font-medium',
                    whiteKeyCount > 36 ? 'text-[8px]' : 'text-[10px]',
                    active
                      ? 'text-zinc-950'
                      : labelMode === 'qwerty'
                        ? 'rounded bg-black/10 px-1 py-0.5 text-zinc-800'
                        : isMiddleC
                          ? 'font-semibold text-zinc-900'
                          : 'text-zinc-500',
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
                  ? 'translate-y-[2.5px] bg-gradient-to-b from-[#23262d] via-[#13151a] to-[#08090b]'
                  : isTarget
                    ? 'border-emerald-300 bg-gradient-to-b from-emerald-500 to-emerald-700'
                    : 'bg-gradient-to-b from-[#2c2f36] via-[#14161a] to-[#050608] hover:from-[#363a42]',
              )}
              style={{
                left: `${leftPct}%`,
                width: `${blackKeyWidthPct}%`,
                boxShadow:
                  active && color
                    ? hasGlow
                      ? `inset 0 8px 18px ${color}ee, inset 0 1px 0 rgba(255,255,255,0.45), 0 0 16px ${color}bb`
                      : `inset 0 8px 14px ${color}`
                    : 'inset 0 -7px 0 rgba(255,255,255,0.06), inset 0 1px 0 rgba(255,255,255,0.12), 0 6px 10px rgba(0, 0, 0, 0.78)',
              }}
            >
              {qwertyLabel ? (
                <span className="pointer-events-none font-mono text-[8px] leading-none font-medium text-zinc-400">
                  {qwertyLabel}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
