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

/**
 * Interactive Music Learning & Practice Analytics panel featuring:
 * 1. Live Chord & Scale Detector + Circle of Fifths
 * 2. Per-Measure Error Heatmap with click-to-seek
 * 3. Quick Chord Drill trainer (MIDI / QWERTY / pointer)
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
  const [drill, setDrill] = useState<PracticeDrill>(() => createRandomDrill());
  const [drillStreak, setDrillStreak] = useState(0);
  const [drillSolved, setDrillSolved] = useState(false);

  const detectedChord = useMemo(() => detectChord(activeNotes), [activeNotes]);
  const songKey = useMemo(() => detectSongKey(song.notes), [song.notes]);

  const activePitchClasses = useMemo(
    () => new Set(activeNotes.map((n) => ((n % 12) + 12) % 12)),
    [activeNotes],
  );

  // Check if user currently holds every pitch class required by the chord drill.
  const drillMatches = useMemo(() => {
    if (drill.targetPitchClasses.length === 0) return false;
    return drill.targetPitchClasses.every((pc) => activePitchClasses.has(pc));
  }, [activePitchClasses, drill.targetPitchClasses]);

  const handleNextDrill = () => {
    if (drillMatches || drillSolved) {
      setDrillStreak((prev) => prev + 1);
    }
    setDrillSolved(false);
    setDrill((prev) => createRandomDrill(prev.id));
  };

  const totalMeasures = Math.max(
    1,
    Math.ceil(song.duration / Math.max(0.25, measureDuration)),
  );
  const measureIndices = useMemo(
    () => Array.from({ length: Math.min(64, totalMeasures) }, (_, i) => i),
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
    <section className="rounded-xl border border-white/[0.08] bg-[#11141a] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
            {t.learning.title}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">{t.learning.subtitle}</p>
        </div>

        <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0d1015] p-0.5">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Live Chord & Scale Detector + Circle of Fifths */}
      {tab === 'theory' ? (
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_240px]">
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Live Chord Readout */}
            <div className="flex flex-col justify-between rounded-lg border border-white/[0.07] bg-[#0d1015] p-4">
              <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
                {t.learning.liveChordLabel}
              </span>
              <div className="mt-2">
                <p className="font-mono text-3xl font-semibold tracking-tight text-zinc-100">
                  {detectedChord ? detectedChord.symbol : '—'}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  {detectedChord
                    ? `${detectedChord.quality} · ${detectedChord.noteNames.join(' - ')}`
                    : t.learning.chordHint}
                </p>
              </div>
            </div>

            {/* Detected Key Signature */}
            <div className="flex flex-col justify-between rounded-lg border border-white/[0.07] bg-[#0d1015] p-4">
              <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
                {t.learning.songKeyLabel}
              </span>
              <div className="mt-2">
                <p className="font-mono text-2xl font-semibold tracking-tight text-zinc-100">
                  {songKey.label}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  {activeNotes.length > 0
                    ? `${t.learning.activeNotesLabel}: ${Array.from(activePitchClasses)
                        .map(pitchClassToName)
                        .join(' · ')}`
                    : t.learning.keyHint}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Circle of Fifths SVG */}
          <div className="flex flex-col items-center justify-center rounded-lg border border-white/[0.07] bg-[#0d1015] p-3">
            <span className="mb-1 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
              {t.learning.circleLabel}
            </span>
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
                            : 'rgba(255, 255, 255, 0.03)'
                      }
                      stroke={
                        isSongKeyMajor
                          ? 'rgba(52, 211, 153, 0.7)'
                          : isChordRoot
                            ? '#ffffff'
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
                      fill={isChordRoot ? '#090b0e' : '#e4e4e7'}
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
                      fill={isSongKeyMinor ? '#34d399' : '#71717a'}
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
                fill="#e4e4e7"
              >
                {detectedChord ? detectedChord.symbol : songKey.tonicName}
              </text>
            </svg>
          </div>
        </div>
      ) : null}

      {/* Tab 2: Per-Measure Error Heatmap */}
      {tab === 'heatmap' ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-400">
              <span>
                {t.learning.totalHits}:{' '}
                <strong className="text-zinc-100">{analytics.totalHits}</strong>
              </span>
              <span>
                {t.learning.totalMisses}:{' '}
                <strong className="text-zinc-100">{analytics.totalMisses}</strong>
              </span>
              {analytics.bestAccuracy !== null ? (
                <span>
                  {t.learning.bestAccuracy}:{' '}
                  <strong className="text-emerald-300">{analytics.bestAccuracy}%</strong>
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onResetAnalytics}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0d1015] px-2.5 py-1 text-xs text-zinc-400 transition-colors hover:border-rose-500/30 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.learning.clearHeatmap}</span>
            </button>
          </div>

          <p className="text-xs text-zinc-400">{t.learning.heatmapHint}</p>

          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 md:grid-cols-12">
            {measureIndices.map((idx) => {
              const stat = analytics.measures[idx];
              const total = stat ? stat.hits + stat.misses : 0;
              const acc =
                total > 0 ? Math.round(((stat?.hits ?? 0) / total) * 100) : null;

              const colorClass =
                acc === null
                  ? 'border-white/[0.05] bg-[#0d1015] text-zinc-600'
                  : acc >= 85
                    ? 'border-emerald-500/35 bg-emerald-500/20 text-emerald-200'
                    : acc >= 55
                      ? 'border-amber-500/35 bg-amber-500/20 text-amber-200'
                      : 'border-rose-500/40 bg-rose-500/25 text-rose-200';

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
                    'flex h-10 flex-col items-center justify-center rounded-md border font-mono text-[10px] transition-transform hover:scale-105',
                    colorClass,
                  )}
                >
                  <span className="font-semibold">B{idx + 1}</span>
                  <span>{acc === null ? '·' : `${acc}%`}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Tab 3: Interactive Chord Drill */}
      {tab === 'drill' ? (
        <div className="mt-4 flex flex-col gap-4 rounded-lg border border-white/[0.07] bg-[#0d1015] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
              {t.learning.drillPromptLabel}
            </span>
            <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-zinc-100">
              {drill.label}
            </p>
            <p className="mt-1 font-mono text-xs text-zinc-400">
              {drill.hint} · {drill.targetPitchClasses.map(pitchClassToName).join(' - ')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {drillMatches || drillSolved ? (
              <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-medium text-emerald-200">
                {t.learning.drillCorrect}
              </span>
            ) : null}

            <span className="rounded-md border border-white/[0.08] bg-[#11141a] px-2.5 py-1.5 font-mono text-xs text-zinc-300">
              {t.learning.streakLabel}: {drillStreak}
            </span>

            <button
              type="button"
              onClick={handleNextDrill}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition-colors hover:bg-white active:scale-[0.98]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.learning.nextDrill}</span>
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
