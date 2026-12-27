'use client';

import { useMemo, useState } from 'react';
import { FileMusic, Hand } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import {
  computeAutoFingerings,
  midiToStaffPosition,
  noteFingeringKey,
} from '@/lib/notation';
import type { HandAssignment, MidiSong } from '@/types/midi';

interface SheetMusicViewProps {
  song: MidiSong;
  currentTime: number;
  measureDuration: number;
  mutedTracks: Set<number>;
  mutedHands: Set<HandAssignment>;
  leftHandColor: string;
  rightHandColor: string;
  accentColor: string;
  colorMode: 'mono' | 'handSplit' | 'velocity';
  onSeek: (time: number) => void;
}

const WINDOW_SECONDS = 6.4;
const PLAYHEAD_OFFSET_PCT = 16;
const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 212;
const STEP_PX = 5.5;
const TREBLE_TOP_Y = 38; // F5 = step 38
const BASS_TOP_Y = 128; // A3 = step 26

function stepToY(diatonicStep: number, clef: 'treble' | 'bass'): number {
  if (clef === 'treble') {
    return TREBLE_TOP_Y + (38 - diatonicStep) * STEP_PX;
  }
  return BASS_TOP_Y + (26 - diatonicStep) * STEP_PX;
}

/**
 * Synchronized scrolling Grand Staff (Treble + Bass clef) notation view.
 * Includes smart auto-fingering hints (`1–5`) and click-to-edit manual overrides.
 */
export function SheetMusicView({
  song,
  currentTime,
  measureDuration,
  mutedTracks,
  mutedHands,
  leftHandColor,
  rightHandColor,
  accentColor,
  colorMode,
  onSeek,
}: SheetMusicViewProps) {
  const { t } = useI18n();
  const [showFingering, setShowFingering] = useState(true);
  const [manualFingerings, setManualFingerings] = useState<Map<string, number>>(
    () => new Map(),
  );

  const autoFingerings = useMemo(() => computeAutoFingerings(song.notes), [song.notes]);

  const windowStart = currentTime - (WINDOW_SECONDS * PLAYHEAD_OFFSET_PCT) / 100;
  const windowEnd = windowStart + WINDOW_SECONDS;
  const playheadX = (VIEW_WIDTH * PLAYHEAD_OFFSET_PCT) / 100;

  const visibleNotes = useMemo(() => {
    return song.notes.filter((n) => {
      if (n.startTime > windowEnd) return false;
      if (n.startTime + n.duration < windowStart) return false;
      return !mutedTracks.has(n.trackIndex) && !mutedHands.has(n.hand);
    });
  }, [mutedHands, mutedTracks, song.notes, windowEnd, windowStart]);

  const barLines = useMemo(() => {
    const safeBar = Math.max(0.25, measureDuration);
    const firstBar = Math.max(0, Math.floor(windowStart / safeBar));
    const lines: Array<{ bar: number; x: number }> = [];

    for (let bar = firstBar; bar * safeBar <= windowEnd; bar += 1) {
      const time = bar * safeBar;
      const x = ((time - windowStart) / WINDOW_SECONDS) * VIEW_WIDTH;
      if (x >= 56 && x <= VIEW_WIDTH - 6) {
        lines.push({ bar, x });
      }
    }
    return lines;
  }, [measureDuration, windowEnd, windowStart]);

  const cycleFingering = (key: string) => {
    setManualFingerings((prev) => {
      const next = new Map(prev);
      const current = next.get(key);
      if (current === undefined) next.set(key, 1);
      else if (current < 5) next.set(key, current + 1);
      else next.delete(key);
      return next;
    });
  };

  const resolveColor = (hand: HandAssignment) => {
    if (colorMode === 'handSplit') {
      return hand === 'left' ? leftHandColor : rightHandColor;
    }
    return accentColor;
  };

  return (
    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#11141a]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <FileMusic className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold tracking-tight text-zinc-100">
            {t.notation.title}
          </h2>
          <span className="hidden text-[11px] text-zinc-500 sm:inline">
            · {t.notation.hint}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowFingering((prev) => !prev)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
            showFingering
              ? 'border-white/[0.2] bg-zinc-100 text-zinc-950'
              : 'border-white/[0.08] bg-[#0d1015] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200',
          )}
        >
          <Hand className="h-3 w-3" aria-hidden="true" />
          <span>{t.notation.fingeringToggle}</span>
        </button>
      </div>

      <div className="bg-[#090b0f] px-2 py-2">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Synchronized Grand Staff sheet music"
        >
          {/* Treble staff lines (5 lines) */}
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={`t-${i}`}
              x1={16}
              x2={VIEW_WIDTH - 12}
              y1={TREBLE_TOP_Y + i * STEP_PX * 2}
              y2={TREBLE_TOP_Y + i * STEP_PX * 2}
              stroke="rgba(255,255,255,0.16)"
              strokeWidth={1}
            />
          ))}

          {/* Bass staff lines (5 lines) */}
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={`b-${i}`}
              x1={16}
              x2={VIEW_WIDTH - 12}
              y1={BASS_TOP_Y + i * STEP_PX * 2}
              y2={BASS_TOP_Y + i * STEP_PX * 2}
              stroke="rgba(255,255,255,0.16)"
              strokeWidth={1}
            />
          ))}

          {/* Left brace line */}
          <line
            x1={16}
            x2={16}
            y1={TREBLE_TOP_Y}
            y2={BASS_TOP_Y + 4 * STEP_PX * 2}
            stroke="rgba(255,255,255,0.32)"
            strokeWidth={2}
          />

          {/* Clef glyphs */}
          <text
            x={26}
            y={TREBLE_TOP_Y + 38}
            fontSize="44"
            fill="rgba(244,244,245,0.72)"
            fontFamily="serif"
          >
            𝄞
          </text>
          <text
            x={26}
            y={BASS_TOP_Y + 34}
            fontSize="36"
            fill="rgba(244,244,245,0.72)"
            fontFamily="serif"
          >
            𝄢
          </text>

          {/* Measure bar lines */}
          {barLines.map((line) => (
            <g key={line.bar}>
              <line
                x1={line.x}
                x2={line.x}
                y1={TREBLE_TOP_Y}
                y2={BASS_TOP_Y + 4 * STEP_PX * 2}
                stroke="rgba(255,255,255,0.09)"
                strokeWidth={1}
              />
              <text
                x={line.x + 4}
                y={TREBLE_TOP_Y - 10}
                fontSize="9.5"
                fontFamily="ui-monospace, monospace"
                fill="rgba(161,161,170,0.65)"
              >
                {line.bar + 1}
              </text>
            </g>
          ))}

          {/* Active Playhead line */}
          <line
            x1={playheadX}
            x2={playheadX}
            y1={14}
            y2={VIEW_HEIGHT - 12}
            stroke="var(--kf-accent)"
            strokeWidth={1.8}
            strokeOpacity={0.85}
          />

          {/* Notes */}
          {visibleNotes.map((n, idx) => {
            const x = ((n.startTime - windowStart) / WINDOW_SECONDS) * VIEW_WIDTH;
            if (x < 52 || x > VIEW_WIDTH - 10) return null;

            const pos = midiToStaffPosition(n.note, n.hand);
            const y = stepToY(pos.diatonicStep, pos.clef);
            const isActive =
              n.startTime <= currentTime && n.startTime + n.duration >= currentTime;
            const color = resolveColor(n.hand);
            const key = noteFingeringKey(n);
            const manualFinger = manualFingerings.get(key);
            const finger = manualFinger ?? autoFingerings.get(key);
            const stemUp =
              pos.clef === 'treble' ? pos.diatonicStep < 34 : pos.diatonicStep < 22;

            return (
              <g
                key={`${key}-${idx}`}
                className="cursor-pointer"
                onClick={() => {
                  if (showFingering) {
                    cycleFingering(key);
                  } else {
                    onSeek(n.startTime);
                  }
                }}
              >
                {/* Ledger lines */}
                {pos.ledgerSteps.map((ls) => {
                  const ly = stepToY(ls, pos.clef);
                  return (
                    <line
                      key={ls}
                      x1={x - 10}
                      x2={x + 10}
                      y1={ly}
                      y2={ly}
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth={1}
                    />
                  );
                })}

                {/* Sharp accidental */}
                {pos.isSharp ? (
                  <text
                    x={x - 14}
                    y={y + 4}
                    fontSize="12"
                    fill={isActive ? '#ffffff' : 'rgba(212,212,216,0.85)'}
                  >
                    ♯
                  </text>
                ) : null}

                {/* Stem */}
                <line
                  x1={stemUp ? x + 5 : x - 5}
                  x2={stemUp ? x + 5 : x - 5}
                  y1={y}
                  y2={stemUp ? y - 24 : y + 24}
                  stroke={isActive ? '#ffffff' : color}
                  strokeOpacity={isActive ? 1 : 0.72}
                  strokeWidth={1.3}
                />

                {/* Notehead */}
                <ellipse
                  cx={x}
                  cy={y}
                  rx={5.8}
                  ry={4.2}
                  transform={`rotate(-18 ${x} ${y})`}
                  fill={isActive ? '#ffffff' : color}
                  stroke={isActive ? color : 'rgba(255,255,255,0.35)'}
                  strokeWidth={isActive ? 1.8 : 0.8}
                />

                {/* Fingering hint (1-5) */}
                {showFingering && finger ? (
                  <text
                    x={x}
                    y={stemUp ? y + 15 : y - 10}
                    textAnchor="middle"
                    fontSize="9"
                    fontFamily="ui-monospace, monospace"
                    fontWeight={manualFinger !== undefined ? '700' : '500'}
                    fill={manualFinger !== undefined ? '#34d399' : '#a1a1aa'}
                  >
                    {finger}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
