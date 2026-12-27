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
 * Interactive, responsive piano keyboard (25 / 49 / 61 / 88 keys).
 * Supports pointer glissando (press & drag across keys), realistic shading,
 * elemental light spill, and configurable key labels.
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

    // Estimate subtle velocity from vertical press position on the key.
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

  const blackKeyWidthPct = (0.62 / Math.max(1, whiteKeyCount)) * 100;

  return (
    <div
      className="relative w-full overflow-x-auto pb-1 select-none"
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
      <div
        className="relative flex h-32 w-full sm:h-40"
        style={{ minWidth: whiteKeyCount > 36 ? '920px' : '100%' }}
      >
        {/* White Keys */}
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
                'relative flex flex-1 touch-none flex-col items-center justify-end rounded-b-[4px] border-x border-b border-zinc-950/70 pb-1.5 transition-[transform,box-shadow,background] duration-75 focus:outline-none',
                active
                  ? 'translate-y-[2px] bg-gradient-to-b from-white to-zinc-200'
                  : isTarget
                    ? 'bg-gradient-to-b from-emerald-200 to-emerald-400/90'
                    : 'bg-gradient-to-b from-zinc-200 via-zinc-100 to-zinc-300 hover:from-white hover:to-zinc-200',
              )}
              style={
                active && color
                  ? {
                      boxShadow: hasGlow
                        ? `inset 0 14px 28px -6px ${color}, 0 0 14px -2px ${color}88`
                        : `inset 0 12px 18px -6px ${color}`,
                    }
                  : undefined
              }
            >
              {active && color ? (
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                  style={{ backgroundColor: color }}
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
                        ? 'rounded bg-zinc-900/10 px-1 py-0.5 text-zinc-700'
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

        {/* Black Keys */}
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
                'absolute top-0 z-10 flex h-[61%] -translate-x-1/2 touch-none flex-col items-center justify-end rounded-b-[4px] border border-zinc-950 pb-1.5 shadow-lg transition-[transform,box-shadow,background] duration-75 focus:outline-none',
                active
                  ? 'translate-y-[2px] bg-gradient-to-b from-zinc-700 to-zinc-900'
                  : isTarget
                    ? 'border-emerald-300 bg-gradient-to-b from-emerald-500 to-emerald-700'
                    : 'bg-gradient-to-b from-zinc-800 via-zinc-900 to-black hover:from-zinc-700 hover:to-zinc-950',
              )}
              style={{
                left: `${leftPct}%`,
                width: `${blackKeyWidthPct}%`,
                boxShadow:
                  active && color
                    ? hasGlow
                      ? `inset 0 6px 16px ${color}dd, 0 0 14px ${color}aa`
                      : `inset 0 6px 12px ${color}`
                    : '0 4px 8px rgba(0, 0, 0, 0.65)',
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
