'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Compass,
  GraduationCap,
  RefreshCw,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import type { SongAnalytics } from '@/lib/analytics-store';
import { getPianoAudioEngine } from '@/lib/piano-engine';
import { midiToNoteName } from '@/lib/music';
import { midiToStaffPosition } from '@/lib/notation';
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
type DrillMode = 'chord' | 'scale' | 'arpeggio' | 'sight' | 'ear';
type SightClef = 'treble' | 'bass';

interface ScalePreset {
  id: string;
  name: string;
  rootPc: number;
  intervals: number[];
}

interface IntervalDef {
  semitones: number;
  nameId: string;
  nameEn: string;
}

interface EarQuestion {
  rootMidi: number;
  targetSemitones: number;
  choices: number[];
}

const SCALE_PRESETS: ScalePreset[] = [
  { id: 'c-maj', name: 'C Major', rootPc: 0, intervals: [0, 2, 4, 5, 7, 9, 11, 12] },
  { id: 'g-maj', name: 'G Major', rootPc: 7, intervals: [0, 2, 4, 5, 7, 9, 11, 12] },
  { id: 'f-maj', name: 'F Major', rootPc: 5, intervals: [0, 2, 4, 5, 7, 9, 11, 12] },
  { id: 'a-min', name: 'A Minor', rootPc: 9, intervals: [0, 2, 3, 5, 7, 8, 10, 12] },
  { id: 'd-min', name: 'D Minor', rootPc: 2, intervals: [0, 2, 3, 5, 7, 8, 10, 12] },
  { id: 'c-penta', name: 'C Pentatonic', rootPc: 0, intervals: [0, 2, 4, 7, 9, 12] },
  { id: 'a-blues', name: 'A Blues', rootPc: 9, intervals: [0, 3, 5, 6, 7, 10, 12] },
];

const INTERVAL_DEFS: IntervalDef[] = [
  { semitones: 2, nameId: 'Mayor ke-2', nameEn: 'Major 2nd' },
  { semitones: 3, nameId: 'Minor ke-3', nameEn: 'Minor 3rd' },
  { semitones: 4, nameId: 'Mayor ke-3', nameEn: 'Major 3rd' },
  { semitones: 5, nameId: 'Perfect ke-4', nameEn: 'Perfect 4th' },
  { semitones: 7, nameId: 'Perfect ke-5', nameEn: 'Perfect 5th' },
  { semitones: 9, nameId: 'Mayor ke-6', nameEn: 'Major 6th' },
  { semitones: 10, nameId: 'Minor ke-7', nameEn: 'Minor 7th' },
  { semitones: 12, nameId: 'Oktaf', nameEn: 'Octave' },
];

const ARPEGGIO_PRESETS: ScalePreset[] = [
  { id: 'c-maj-arp', name: 'C Major Arp', rootPc: 0, intervals: [0, 4, 7, 12, 7, 4, 0] },
  { id: 'g-maj-arp', name: 'G Major Arp', rootPc: 7, intervals: [0, 4, 7, 12, 7, 4, 0] },
  { id: 'f-maj-arp', name: 'F Major Arp', rootPc: 5, intervals: [0, 4, 7, 12, 7, 4, 0] },
  { id: 'a-min-arp', name: 'A Minor Arp', rootPc: 9, intervals: [0, 3, 7, 12, 7, 3, 0] },
  { id: 'd-min-arp', name: 'D Minor Arp', rootPc: 2, intervals: [0, 3, 7, 12, 7, 3, 0] },
  {
    id: 'c-maj7-arp',
    name: 'C Maj7 Arp',
    rootPc: 0,
    intervals: [0, 4, 7, 11, 12, 11, 7, 4, 0],
  },
  {
    id: 'a-min7-arp',
    name: 'A Min7 Arp',
    rootPc: 9,
    intervals: [0, 3, 7, 10, 12, 10, 7, 3, 0],
  },
];

// Natural diatonic notes inside readable staff range
const TREBLE_SIGHT_POOL = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77]; // C4..F5
const BASS_SIGHT_POOL = [43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60]; // G2..C4

function createSightNote(clef: SightClef, prevMidi?: number): number {
  const pool = clef === 'treble' ? TREBLE_SIGHT_POOL : BASS_SIGHT_POOL;
  const filtered = pool.filter((n) => n !== prevMidi);
  return filtered[Math.floor(Math.random() * filtered.length)] ?? pool[0]!;
}

const INITIAL_DRILL: PracticeDrill = {
  id: '0-1 · 3 · 5',
  label: 'C Major',
  hint: '1 · 3 · 5',
  targetPitchClasses: [0, 4, 7],
};

const INITIAL_EAR: EarQuestion = {
  rootMidi: 60,
  targetSemitones: 7,
  choices: [3, 4, 5, 7],
};

function createEarQuestion(): EarQuestion {
  const pool = INTERVAL_DEFS.map((i) => i.semitones);
  const target = pool[Math.floor(Math.random() * pool.length)] ?? 7;
  const rootMidi = 55 + Math.floor(Math.random() * 13); // G3..G4
  const distractors = pool
    .filter((s) => s !== target)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  const choices = [target, ...distractors].sort((a, b) => a - b);
  return { rootMidi, targetSemitones: target, choices };
}

/**
 * Music Academy panel inside the Inspector Drawer:
 * Live Chord/Key + Circle of Fifths, Per-Measure Error Heatmap, and a
 * 3-mode Trainer (Chord Drill, Scale Run, and live Interval Ear Training).
 */
export function LearningPanel({
  song,
  activeNotes,
  measureDuration,
  analytics,
  onSeekToMeasure,
  onResetAnalytics,
}: LearningPanelProps) {
  const { locale, t } = useI18n();
  const [tab, setTab] = useState<LearningTab>('theory');
  const [drillMode, setDrillMode] = useState<DrillMode>('chord');

  // Chord Drill state
  const [drill, setDrill] = useState<PracticeDrill>(INITIAL_DRILL);
  const [drillStreak, setDrillStreak] = useState(0);

  // Scale Trainer state
  const [scaleId, setScaleId] = useState<string>(SCALE_PRESETS[0]!.id);
  const [scaleStep, setScaleStep] = useState(0);
  const [lastMatchedPc, setLastMatchedPc] = useState<number | null>(null);

  // Arpeggio Trainer state
  const [arpId, setArpId] = useState<string>(ARPEGGIO_PRESETS[0]!.id);
  const [arpStep, setArpStep] = useState(0);
  const [lastArpPc, setLastArpPc] = useState<number | null>(null);

  // Sight-Reading Trainer state
  const [sightClef, setSightClef] = useState<SightClef>('treble');
  const [sightMidi, setSightMidi] = useState<number>(64); // E4
  const [sightSolved, setSightSolved] = useState(false);
  const [sightStreak, setSightStreak] = useState(0);

  // Ear Training state
  const [earQuestion, setEarQuestion] = useState<EarQuestion>(INITIAL_EAR);
  const [earPicked, setEarPicked] = useState<number | null>(null);
  const [earStreak, setEarStreak] = useState(0);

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

  const activeScale = useMemo(
    () => SCALE_PRESETS.find((s) => s.id === scaleId) ?? SCALE_PRESETS[0]!,
    [scaleId],
  );
  const scaleTargets = useMemo(
    () => activeScale.intervals.map((iv) => (activeScale.rootPc + iv) % 12),
    [activeScale],
  );
  const expectedScalePc = scaleTargets[scaleStep] ?? null;

  // Advance Scale Trainer cleanly when user plays the next target pitch class
  const scaleCompleted = scaleStep >= scaleTargets.length;
  if (
    tab === 'drill' &&
    drillMode === 'scale' &&
    !scaleCompleted &&
    expectedScalePc !== null &&
    activePitchClasses.has(expectedScalePc) &&
    lastMatchedPc !== expectedScalePc
  ) {
    setLastMatchedPc(expectedScalePc);
    setScaleStep((prev) => prev + 1);
  } else if (
    lastMatchedPc !== null &&
    !activePitchClasses.has(lastMatchedPc) &&
    tab === 'drill' &&
    drillMode === 'scale'
  ) {
    setLastMatchedPc(null);
  }

  // Arpeggio targets & stepping
  const activeArp = useMemo(
    () => ARPEGGIO_PRESETS.find((a) => a.id === arpId) ?? ARPEGGIO_PRESETS[0]!,
    [arpId],
  );
  const arpTargets = useMemo(
    () => activeArp.intervals.map((iv) => (activeArp.rootPc + iv) % 12),
    [activeArp],
  );
  const expectedArpPc = arpTargets[arpStep] ?? null;
  const arpCompleted = arpStep >= arpTargets.length;
  if (
    tab === 'drill' &&
    drillMode === 'arpeggio' &&
    !arpCompleted &&
    expectedArpPc !== null &&
    activePitchClasses.has(expectedArpPc) &&
    lastArpPc !== expectedArpPc
  ) {
    setLastArpPc(expectedArpPc);
    setArpStep((prev) => prev + 1);
  } else if (
    lastArpPc !== null &&
    !activePitchClasses.has(lastArpPc) &&
    tab === 'drill' &&
    drillMode === 'arpeggio'
  ) {
    setLastArpPc(null);
  }

  // Sight-reading match (accepts exact pitch OR matching pitch class for compact keyboards)
  const sightTargetPc = ((sightMidi % 12) + 12) % 12;
  if (
    tab === 'drill' &&
    drillMode === 'sight' &&
    !sightSolved &&
    activePitchClasses.has(sightTargetPc)
  ) {
    setSightSolved(true);
    setSightStreak((prev) => prev + 1);
  }

  const handleNextSight = (clef: SightClef = sightClef) => {
    setSightMidi((prev) => createSightNote(clef, prev));
    setSightSolved(false);
  };

  const playEarInterval = useCallback((question: EarQuestion) => {
    const engine = getPianoAudioEngine();
    engine.playNote(question.rootMidi, 0.78, 0.65);
    window.setTimeout(() => {
      engine.playNote(question.rootMidi + question.targetSemitones, 0.78, 0.85);
    }, 520);
  }, []);

  const handleNextDrill = () => {
    if (drillMatches) {
      setDrillStreak((prev) => prev + 1);
    }
    setDrill((prev) => createRandomDrill(prev.id));
  };

  const handleAnswerEar = (semitones: number) => {
    if (earPicked !== null) return;
    setEarPicked(semitones);
    if (semitones === earQuestion.targetSemitones) {
      setEarStreak((prev) => prev + 1);
    } else {
      setEarStreak(0);
    }
  };

  const handleNextEar = () => {
    const next = createEarQuestion();
    setEarQuestion(next);
    setEarPicked(null);
    playEarInterval(next);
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

  const getIntervalLabel = (semitones: number): string => {
    const def = INTERVAL_DEFS.find((d) => d.semitones === semitones);
    if (!def) return `${semitones} st`;
    return locale === 'id' ? def.nameId : def.nameEn;
  };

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

      {/* Tab 3: Multi-Mode Music Academy Trainer (Chord / Scale / Arpeggio / Sight / Ear) */}
      {tab === 'drill' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#13151b] p-1">
            {(
              [
                { id: 'chord', label: 'Chord' },
                { id: 'scale', label: locale === 'id' ? 'Scale' : 'Scale' },
                { id: 'arpeggio', label: 'Arp' },
                { id: 'sight', label: locale === 'id' ? 'Not' : 'Sight' },
                { id: 'ear', label: locale === 'id' ? 'Ear' : 'Ear' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setDrillMode(m.id)}
                className={cn(
                  'rounded-md py-1 text-[10px] font-medium transition-colors',
                  drillMode === m.id
                    ? 'bg-white/[0.14] text-[#e8e4dc]'
                    : 'text-[#858996] hover:text-[#e8e4dc]',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {drillMode === 'chord' ? (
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
                  <span className="text-[11px] text-[#858996]">
                    {t.learning.chordHint}
                  </span>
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

          {drillMode === 'scale' ? (
            <div className="space-y-3 rounded-lg bg-[#13151b] p-4">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={scaleId}
                  onChange={(event) => {
                    setScaleId(event.target.value);
                    setScaleStep(0);
                    setLastMatchedPc(null);
                  }}
                  aria-label={locale === 'id' ? 'Pilih tangga nada' : 'Choose scale'}
                  className="rounded-md bg-black/35 px-2.5 py-1 text-xs font-medium text-[#e8e4dc] focus:outline-none"
                >
                  {SCALE_PRESETS.map((s) => (
                    <option key={s.id} value={s.id} className="bg-[#0b0c10]">
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setScaleStep(0);
                    setLastMatchedPc(null);
                  }}
                  className="rounded-md px-2 py-1 text-[11px] text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]"
                >
                  Reset
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {scaleTargets.map((pc, idx) => {
                  const done = idx < scaleStep;
                  const current = idx === scaleStep;
                  return (
                    <span
                      key={`${pc}-${idx}`}
                      className={cn(
                        'inline-flex h-8 min-w-[30px] items-center justify-center rounded-md px-2 font-mono text-xs font-semibold transition-all',
                        done
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : current
                            ? 'bg-[#e8e4dc] text-[#09090b] ring-2 ring-white/40'
                            : 'bg-black/35 text-[#858996]',
                      )}
                    >
                      {done ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        pitchClassToName(pc)
                      )}
                    </span>
                  );
                })}
              </div>

              <p className="text-[11px] text-[#858996]">
                {scaleCompleted
                  ? locale === 'id'
                    ? `Selesai! ${activeScale.name} dikuasai — klik Reset untuk ulang.`
                    : `Complete! ${activeScale.name} nailed — click Reset to repeat.`
                  : locale === 'id'
                    ? `Tekan tuts ${pitchClassToName(expectedScalePc ?? 0)} di piano / MIDI / QWERTY.`
                    : `Play ${pitchClassToName(expectedScalePc ?? 0)} on piano / MIDI / QWERTY.`}
              </p>
            </div>
          ) : null}

          {drillMode === 'arpeggio' ? (
            <div className="space-y-3 rounded-lg bg-[#13151b] p-4">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={arpId}
                  onChange={(event) => {
                    setArpId(event.target.value);
                    setArpStep(0);
                    setLastArpPc(null);
                  }}
                  aria-label={locale === 'id' ? 'Pilih arpeggio' : 'Choose arpeggio'}
                  className="rounded-md bg-black/35 px-2.5 py-1 text-xs font-medium text-[#e8e4dc] focus:outline-none"
                >
                  {ARPEGGIO_PRESETS.map((a) => (
                    <option key={a.id} value={a.id} className="bg-[#0b0c10]">
                      {a.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setArpStep(0);
                    setLastArpPc(null);
                  }}
                  className="rounded-md px-2 py-1 text-[11px] text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]"
                >
                  Reset
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {arpTargets.map((pc, idx) => {
                  const done = idx < arpStep;
                  const current = idx === arpStep;
                  return (
                    <span
                      key={`${pc}-${idx}`}
                      className={cn(
                        'inline-flex h-8 min-w-[28px] items-center justify-center rounded-md px-1.5 font-mono text-xs font-semibold transition-all',
                        done
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : current
                            ? 'bg-[#e8e4dc] text-[#09090b] ring-2 ring-white/40'
                            : 'bg-black/35 text-[#858996]',
                      )}
                    >
                      {done ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        pitchClassToName(pc)
                      )}
                    </span>
                  );
                })}
              </div>

              <p className="text-[11px] text-[#858996]">
                {arpCompleted
                  ? locale === 'id'
                    ? `Selesai! ${activeArp.name} tuntas — klik Reset untuk ulang.`
                    : `Complete! ${activeArp.name} nailed — click Reset to repeat.`
                  : locale === 'id'
                    ? `Mainkan ${pitchClassToName(expectedArpPc ?? 0)} berurutan (naik-turun).`
                    : `Play ${pitchClassToName(expectedArpPc ?? 0)} in order (up & down).`}
              </p>
            </div>
          ) : null}

          {drillMode === 'sight' ? (
            <div className="space-y-3 rounded-lg bg-[#13151b] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-md bg-black/35 p-0.5 text-[10px]">
                  {(['treble', 'bass'] as const).map((clef) => (
                    <button
                      key={clef}
                      type="button"
                      onClick={() => {
                        setSightClef(clef);
                        handleNextSight(clef);
                      }}
                      className={cn(
                        'rounded px-2 py-1 font-medium transition-colors',
                        sightClef === clef
                          ? 'bg-white/[0.16] text-[#e8e4dc]'
                          : 'text-[#858996] hover:text-[#e8e4dc]',
                      )}
                    >
                      {clef === 'treble' ? 'Treble 𝄞' : 'Bass 𝄢'}
                    </button>
                  ))}
                </div>
                <span className="rounded-md bg-black/35 px-2 py-1 font-mono text-[11px] text-[#e8e4dc]">
                  {sightStreak}
                </span>
              </div>

              {/* Real SVG staff card reusing Keyflow's notation helper */}
              {(() => {
                const pos = midiToStaffPosition(
                  sightMidi,
                  sightClef === 'treble' ? 'right' : 'left',
                );
                const topY = 28;
                const stepPx = 5.5;
                const refTopStep = sightClef === 'treble' ? 38 : 26;
                const noteY = topY + (refTopStep - pos.diatonicStep) * stepPx;
                const stemUp =
                  sightClef === 'treble' ? pos.diatonicStep < 34 : pos.diatonicStep < 22;

                return (
                  <svg
                    viewBox="0 0 240 100"
                    className="h-24 w-full rounded-md bg-[#08090c]"
                    role="img"
                    aria-label="Sight reading staff question"
                  >
                    {[0, 1, 2, 3, 4].map((i) => (
                      <line
                        key={i}
                        x1={16}
                        x2={224}
                        y1={topY + i * stepPx * 2}
                        y2={topY + i * stepPx * 2}
                        stroke="rgba(255,255,255,0.22)"
                        strokeWidth={1}
                      />
                    ))}
                    <text
                      x={24}
                      y={sightClef === 'treble' ? topY + 38 : topY + 34}
                      fontSize={sightClef === 'treble' ? '44' : '36'}
                      fill="rgba(232,228,220,0.8)"
                      fontFamily="serif"
                    >
                      {sightClef === 'treble' ? '𝄞' : '𝄢'}
                    </text>

                    {pos.ledgerSteps.map((ls) => {
                      const ly = topY + (refTopStep - ls) * stepPx;
                      return (
                        <line
                          key={ls}
                          x1={124}
                          x2={152}
                          y1={ly}
                          y2={ly}
                          stroke="rgba(255,255,255,0.35)"
                          strokeWidth={1}
                        />
                      );
                    })}

                    <line
                      x1={stemUp ? 144 : 132}
                      x2={stemUp ? 144 : 132}
                      y1={noteY}
                      y2={stemUp ? noteY - 24 : noteY + 24}
                      stroke={sightSolved ? '#34d399' : '#e8e4dc'}
                      strokeWidth={1.6}
                    />
                    <ellipse
                      cx={138}
                      cy={noteY}
                      rx={7}
                      ry={5}
                      transform={`rotate(-18 138 ${noteY})`}
                      fill={sightSolved ? '#34d399' : '#e8e4dc'}
                    />
                  </svg>
                );
              })()}

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={
                    sightSolved ? 'font-medium text-emerald-300' : 'text-[#858996]'
                  }
                >
                  {sightSolved
                    ? `${locale === 'id' ? 'Benar!' : 'Correct!'} · ${midiToNoteName(sightMidi)}`
                    : locale === 'id'
                      ? 'Baca not lalu tekan tutsnya di piano.'
                      : 'Read the note and press it on the piano.'}
                </span>
                <button
                  type="button"
                  onClick={() => handleNextSight()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#e8e4dc] px-2.5 py-1 font-medium text-[#09090b] hover:bg-white active:scale-95"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>{locale === 'id' ? 'Berikutnya' : 'Next'}</span>
                </button>
              </div>
            </div>
          ) : null}

          {drillMode === 'ear' ? (
            <div className="space-y-3 rounded-lg bg-[#13151b] p-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => playEarInterval(earQuestion)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#e8e4dc] px-3 py-1.5 text-xs font-medium text-[#09090b] transition-transform hover:bg-white active:scale-95"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locale === 'id' ? 'Putar Interval' : 'Play Interval'}</span>
                </button>
                <span className="rounded-md bg-black/35 px-2 py-1 font-mono text-[11px] text-[#e8e4dc]">
                  {earStreak}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {earQuestion.choices.map((semitones) => {
                  const isCorrect = semitones === earQuestion.targetSemitones;
                  const isSelected = earPicked === semitones;
                  return (
                    <button
                      key={semitones}
                      type="button"
                      onClick={() => handleAnswerEar(semitones)}
                      className={cn(
                        'rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                        earPicked === null
                          ? 'bg-black/35 text-[#e8e4dc] hover:bg-white/[0.1]'
                          : isCorrect
                            ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
                            : isSelected
                              ? 'bg-rose-500/25 text-rose-200'
                              : 'bg-black/20 text-[#858996]/60',
                      )}
                    >
                      {getIntervalLabel(semitones)}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#858996]">
                  {earPicked === null
                    ? locale === 'id'
                      ? 'Dengarkan 2 nada lalu tebak jaraknya.'
                      : 'Listen to the 2 notes and identify the interval.'
                    : earPicked === earQuestion.targetSemitones
                      ? locale === 'id'
                        ? 'Tepat!'
                        : 'Correct!'
                      : `${locale === 'id' ? 'Jawaban' : 'Answer'}: ${getIntervalLabel(earQuestion.targetSemitones)}`}
                </span>
                {earPicked !== null ? (
                  <button
                    type="button"
                    onClick={handleNextEar}
                    className="inline-flex items-center gap-1 rounded-md bg-white/[0.1] px-2.5 py-1 font-medium text-[#e8e4dc] hover:bg-white/[0.18]"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>{locale === 'id' ? 'Lanjut' : 'Next'}</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
