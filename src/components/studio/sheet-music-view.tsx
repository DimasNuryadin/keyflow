'use client';

import { useEffect, useMemo, useState } from 'react';
import { FileMusic, Hand } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { findVisibleNoteRange } from '@/lib/midi-index';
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
const FINGERING_KEY_PREFIX = 'keyflow:fingering:v1:';

function loadSavedFingerings(songId: string): Map<string, number> {
  if (typeof window === 'undefined') return new Map();
  try {
    const raw = window.localStorage.getItem(`${FINGERING_KEY_PREFIX}${songId}`);
    if (!raw) return new Map();
    const entries = JSON.parse(raw) as Array<[string, number]>;
    return new Map(entries);
  } catch {
    return new Map();
  }
}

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

  // Hydrate persisted manual fingerings whenever active song changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setManualFingerings(loadSavedFingerings(song.id));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [song.id]);

  const autoFingerings = useMemo(
    () =>
      song.notes.length <= 6000
        ? computeAutoFingerings(song.notes)
        : new Map<string, number>(),
    [song.notes],
  );

  const maxWindowStart = Math.max(0, song.duration - WINDOW_SECONDS * 0.75);
  const rawWindowStart =
    Math.max(0, currentTime) - (WINDOW_SECONDS * PLAYHEAD_OFFSET_PCT) / 100;
  const windowStart = Math.min(maxWindowStart, rawWindowStart);
  const windowEnd = windowStart + WINDOW_SECONDS;
  const playheadX =
    ((Math.max(0, currentTime) - windowStart) / WINDOW_SECONDS) * VIEW_WIDTH;

  const visibleNotes = useMemo(() => {
    const [startIdx, endIdx] = findVisibleNoteRange(song.notes, windowStart, windowEnd);
    const slice = [];
    for (let i = startIdx; i < endIdx && slice.length < 100; i += 1) {
      const n = song.notes[i];
      if (!n || mutedTracks.has(n.trackIndex) || mutedHands.has(n.hand)) continue;
      slice.push(n);
    }
    return slice;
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
      try {
        window.localStorage.setItem(
          `${FINGERING_KEY_PREFIX}${song.id}`,
          JSON.stringify(Array.from(next.entries())),
        );
      } catch {
        // Ignore quota errors gracefully.
      }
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
    <div className="w-full bg-[#08090c]">
      <div className="flex items-center justify-between gap-2 px-4 py-1.5">
        <div className="flex items-center gap-2 text-xs text-[#858996]">
          <FileMusic className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-medium text-[#e8e4dc]">{t.notation.title}</span>
          <span className="hidden text-[11px] sm:inline">· {t.notation.hint}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowFingering((prev) => !prev)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
            showFingering
              ? 'bg-[#e8e4dc] text-[#09090b]'
              : 'bg-white/[0.06] text-[#858996] hover:text-[#e8e4dc]',
          )}
        >
          <Hand className="h-3 w-3" aria-hidden="true" />
          <span>{t.notation.fingeringToggle}</span>
        </button>
      </div>

      <div className="px-2 pb-1">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="h-[136px] w-full select-none sm:h-[156px]"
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
    </div>
  );
}
