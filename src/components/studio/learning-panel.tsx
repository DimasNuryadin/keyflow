'use client';

import { useMemo, useState } from 'react';
import { BarChart3, Compass, GraduationCap, RefreshCw, Trash2 } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import type { SongAnalytics } from '@/lib/analytics-store';
import {
  CIRCLE_OF_FIFTHS,
  createRandomDrill,
  detectChord,
  detectSongKey,
  pitchClassToName,
  type PracticeDrill,
} from '@/lib/theory';
import type { MidiSong } from '@/types/midi';

interface LearningPanelProps {
  song: MidiSong;
  activeNotes: number[];
  measureDuration: number;
  analytics: SongAnalytics;
  onSeekToMeasure: (measureIndex: number) => void;
  onResetAnalytics: () => void;
}

type LearningTab = 'theory' | 'heatmap' | 'drill';

const INITIAL_DRILL: PracticeDrill = {
  id: '0-1 · 3 · 5',
  label: 'C Major',
  hint: '1 · 3 · 5',
  targetPitchClasses: [0, 4, 7],
};

/**
 * Compact Music Theory, Error Heatmap & Chord Drill panel crafted for the Inspector Drawer.
 */
export function LearningPanel({
  song,
  activeNotes,
  measureDuration,
  analytics,
  onSeekToMeasure,
  onResetAnalytics,
}: LearningPanelProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<LearningTab>('theory');
  const [drill, setDrill] = useState<PracticeDrill>(INITIAL_DRILL);
  const [drillStreak, setDrillStreak] = useState(0);

  const detectedChord = useMemo(() => detectChord(activeNotes), [activeNotes]);
  const songKey = useMemo(() => detectSongKey(song.notes), [song.notes]);

  const activePitchClasses = useMemo(
    () => new Set(activeNotes.map((n) => ((n % 12) + 12) % 12)),
    [activeNotes],
  );

  const drillMatches = useMemo(() => {
    if (drill.targetPitchClasses.length === 0) return false;
    return drill.targetPitchClasses.every((pc) => activePitchClasses.has(pc));
  }, [activePitchClasses, drill.targetPitchClasses]);

  const handleNextDrill = () => {
    if (drillMatches) {
      setDrillStreak((prev) => prev + 1);
    }
    setDrill((prev) => createRandomDrill(prev.id));
  };

  const totalMeasures = Math.max(
    1,
    Math.ceil(song.duration / Math.max(0.25, measureDuration)),
  );
  const measureIndices = useMemo(
    () => Array.from({ length: Math.min(48, totalMeasures) }, (_, i) => i),
    [totalMeasures],
  );

  const tabs: Array<{ id: LearningTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'theory',
      label: t.learning.tabTheory,
      icon: <Compass className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'heatmap',
      label: t.learning.tabHeatmap,
      icon: <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'drill',
      label: t.learning.tabDrill,
      icon: <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <div className="space-y-4 border-t border-white/[0.065] pt-4">
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#13151b] p-1">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors',
                active
                  ? 'bg-[#e8e4dc] text-[#09090b]'
                  : 'text-[#858996] hover:text-[#e8e4dc]',
              )}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Live Chord & Key + Circle of Fifths */}
      {tab === 'theory' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-[#13151b] p-3">
              <span className="block text-[11px] text-[#858996]">
                {t.learning.liveChordLabel.toLowerCase()}
              </span>
              <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-[#e8e4dc]">
                {detectedChord ? detectedChord.symbol : '—'}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#858996]">
                {detectedChord
                  ? detectedChord.noteNames.join(' · ')
                  : t.learning.tabTheory}
              </p>
            </div>

            <div className="rounded-lg bg-[#13151b] p-3">
              <span className="block text-[11px] text-[#858996]">
                {t.learning.songKeyLabel.toLowerCase()}
              </span>
              <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-[#e8e4dc]">
                {songKey.label}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#858996]">
                {activeNotes.length > 0
                  ? Array.from(activePitchClasses).map(pitchClassToName).join(' · ')
                  : '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center rounded-lg bg-[#13151b] p-3">
            <svg
              viewBox="0 0 220 220"
              className="h-44 w-44"
              role="img"
              aria-label="Circle of Fifths"
            >
              <circle
                cx="110"
                cy="110"
                r="92"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
              <circle
                cx="110"
                cy="110"
                r="60"
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />

              {CIRCLE_OF_FIFTHS.map((item) => {
                const angle = ((item.index * 30 - 90) * Math.PI) / 180;
                const majX = 110 + Math.cos(angle) * 78;
                const majY = 110 + Math.sin(angle) * 78;
                const minX = 110 + Math.cos(angle) * 46;
                const minY = 110 + Math.sin(angle) * 46;

                const isSongKeyMajor =
                  songKey.mode === 'major' && songKey.tonicPitchClass === item.pitchClass;
                const isSongKeyMinor =
                  songKey.mode === 'minor' &&
                  songKey.tonicPitchClass === item.minorPitchClass;
                const isChordRoot = detectedChord?.rootPitchClass === item.pitchClass;

                return (
                  <g key={item.major}>
                    <circle
                      cx={majX}
                      cy={majY}
                      r={isChordRoot || isSongKeyMajor ? 14 : 11}
                      fill={
                        isChordRoot
                          ? 'var(--kf-accent)'
                          : isSongKeyMajor
                            ? 'rgba(16, 185, 129, 0.28)'
                            : 'rgba(255, 255, 255, 0.04)'
                      }
                      stroke={
                        isSongKeyMajor
                          ? 'rgba(52, 211, 153, 0.7)'
                          : isChordRoot
                            ? '#e8e4dc'
                            : 'rgba(255, 255, 255, 0.08)'
                      }
                      strokeWidth="1"
                    />
                    <text
                      x={majX}
                      y={majY + 3.5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontFamily="ui-monospace, monospace"
                      fontWeight={isChordRoot || isSongKeyMajor ? '700' : '500'}
                      fill={isChordRoot ? '#09090b' : '#e8e4dc'}
                    >
                      {item.major}
                    </text>

                    <text
                      x={minX}
                      y={minY + 3}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontFamily="ui-monospace, monospace"
                      fontWeight={isSongKeyMinor ? '700' : '400'}
                      fill={isSongKeyMinor ? '#34d399' : '#858996'}
                    >
                      {item.minor}
                    </text>
                  </g>
                );
              })}

              <text
                x="110"
                y="114"
                textAnchor="middle"
                fontSize="12"
                fontFamily="ui-monospace, monospace"
                fontWeight="600"
                fill="#e8e4dc"
              >
                {detectedChord ? detectedChord.symbol : songKey.tonicName}
              </text>
            </svg>
          </div>
        </div>
      ) : null}

      {/* Tab 2: Per-Measure Error Heatmap */}
      {tab === 'heatmap' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[#858996]">
            <span className="font-mono text-[11px] tabular-nums">
              {analytics.totalHits}✓ · {analytics.totalMisses}×
              {analytics.bestAccuracy !== null ? ` · ${analytics.bestAccuracy}%` : ''}
            </span>
            <button
              type="button"
              onClick={onResetAnalytics}
              className="inline-flex items-center gap-1 text-[11px] text-[#858996] hover:text-rose-300"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {measureIndices.map((idx) => {
              const stat = analytics.measures[idx];
              const total = stat ? stat.hits + stat.misses : 0;
              const acc =
                total > 0 ? Math.round(((stat?.hits ?? 0) / total) * 100) : null;

              const colorClass =
                acc === null
                  ? 'bg-[#13151b] text-[#858996]/60'
                  : acc >= 85
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : acc >= 55
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-rose-500/25 text-rose-200';

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSeekToMeasure(idx)}
                  title={
                    acc === null
                      ? `Bar ${idx + 1}`
                      : `Bar ${idx + 1}: ${acc}% (${stat?.hits ?? 0}✓ / ${stat?.misses ?? 0}×)`
                  }
                  className={cn(
                    'flex h-9 flex-col items-center justify-center rounded-md font-mono text-[10px] transition-transform hover:scale-105',
                    colorClass,
                  )}
                >
                  <span className="font-semibold">B{idx + 1}</span>
                  <span>{acc === null ? '·' : `${acc}%`}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#858996]">{t.learning.heatmapHint}</p>
        </div>
      ) : null}

      {/* Tab 3: Chord Drill */}
      {tab === 'drill' ? (
        <div className="space-y-3 rounded-lg bg-[#13151b] p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] text-[#858996]">
                {t.learning.drillPromptLabel.toLowerCase()}
              </span>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#e8e4dc]">
                {drill.label}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#858996]">
                {drill.hint} ·{' '}
                {drill.targetPitchClasses.map(pitchClassToName).join(' - ')}
              </p>
            </div>
            <span className="rounded-md bg-black/35 px-2 py-1 font-mono text-[11px] text-[#e8e4dc]">
              {drillStreak}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {drillMatches ? (
              <span className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-200">
                {t.learning.drillCorrect}
              </span>
            ) : (
              <span className="text-[11px] text-[#858996]">{t.learning.chordHint}</span>
            )}

            <button
              type="button"
              onClick={handleNextDrill}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#e8e4dc] px-3 py-1.5 text-xs font-medium text-[#09090b] transition-transform hover:bg-white active:scale-95"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.learning.nextDrill}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
