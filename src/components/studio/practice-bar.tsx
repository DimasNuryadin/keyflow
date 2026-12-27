'use client';

import { Repeat, Timer, TrendingUp, Target } from 'lucide-react';
import type { TimingJudgment } from '@/hooks/use-midi-player';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { formatTime, midiToNoteName } from '@/lib/music';

interface PracticeBarProps {
  waitModeEnabled: boolean;
  waitingNotes: Set<number>;
  onToggleWaitMode: () => void;
  loopEnabled: boolean;
  loopStart: number | null;
  loopEnd: number | null;
  onSetLoopA: () => void;
  onSetLoopB: () => void;
  onToggleLoop: () => void;
  onClearLoop: () => void;
  autoRampEnabled: boolean;
  rampStep: number;
  loopPassCount: number;
  onToggleAutoRamp: () => void;
  onChangeRampStep: (step: number) => void;
  metronomeEnabled: boolean;
  currentBeat: number;
  beatsPerBar: number;
  onToggleMetronome: () => void;
  accuracyPct: number | null;
  hitCount: number;
  lastJudgment: TimingJudgment | null;
  onResetStats: () => void;
}

/**
 * Stage 5 practice controls: Wait Mode, A-B Smart Loop, Auto-Tempo Ramp,
 * audio/visual metronome, and live timing accuracy readout.
 */
export function PracticeBar({
  waitModeEnabled,
  waitingNotes,
  onToggleWaitMode,
  loopEnabled,
  loopStart,
  loopEnd,
  onSetLoopA,
  onSetLoopB,
  onToggleLoop,
  onClearLoop,
  autoRampEnabled,
  rampStep,
  loopPassCount,
  onToggleAutoRamp,
  onChangeRampStep,
  metronomeEnabled,
  currentBeat,
  beatsPerBar,
  onToggleMetronome,
  accuracyPct,
  hitCount,
  lastJudgment,
  onResetStats,
}: PracticeBarProps) {
  const { t } = useI18n();
  const hasLoopBounds = loopStart !== null || loopEnd !== null;
  const waitingList = Array.from(waitingNotes).sort((a, b) => a - b);

  const judgmentClass =
    lastJudgment === 'perfect'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : lastJudgment === 'early'
        ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
        : 'border-amber-500/30 bg-amber-500/10 text-amber-300';

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#11141a] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Wait Mode */}
          <button
            type="button"
            onClick={onToggleWaitMode}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors active:scale-[0.98]',
              waitModeEnabled
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-white/[0.08] bg-[#0d1015] text-zinc-300 hover:border-white/[0.16]',
            )}
          >
            <Target className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.practice.waitMode}</span>
          </button>

          {/* A-B Smart Loop */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0d1015] p-0.5">
            <button
              type="button"
              onClick={onSetLoopA}
              title={t.practice.setA}
              className="rounded-md px-2 py-1 font-mono text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
            >
              A{loopStart !== null ? ` ${formatTime(loopStart)}` : ''}
            </button>
            <button
              type="button"
              onClick={onSetLoopB}
              title={t.practice.setB}
              className="rounded-md px-2 py-1 font-mono text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
            >
              B{loopEnd !== null ? ` ${formatTime(loopEnd)}` : ''}
            </button>
            <button
              type="button"
              onClick={onToggleLoop}
              disabled={!hasLoopBounds && !loopEnabled}
              title={t.practice.loop}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors disabled:opacity-35',
                loopEnabled
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              <Repeat className="h-3 w-3" aria-hidden="true" />
              <span>{t.practice.loop}</span>
            </button>
            {hasLoopBounds ? (
              <button
                type="button"
                onClick={onClearLoop}
                className="rounded-md px-1.5 py-1 font-mono text-[11px] text-zinc-500 hover:text-zinc-200"
              >
                ×
              </button>
            ) : null}
          </div>

          {/* Auto-Tempo Ramp */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0d1015] p-0.5">
            <button
              type="button"
              onClick={onToggleAutoRamp}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                autoRampEnabled
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-300 hover:text-white',
              )}
            >
              <TrendingUp className="h-3 w-3" aria-hidden="true" />
              <span>{t.practice.autoRamp}</span>
            </button>
            <select
              value={String(rampStep)}
              onChange={(event) => onChangeRampStep(Number(event.target.value))}
              aria-label={t.practice.rampStepLabel}
              className="rounded-md bg-transparent px-1.5 py-1 font-mono text-[10px] text-zinc-400 focus:outline-none"
            >
              <option value="0.05" className="bg-[#11141a]">
                +5%
              </option>
              <option value="0.1" className="bg-[#11141a]">
                +10%
              </option>
            </select>
          </div>

          {/* Metronome */}
          <button
            type="button"
            onClick={onToggleMetronome}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors active:scale-[0.98]',
              metronomeEnabled
                ? 'border-white/[0.22] bg-[#181c24] text-zinc-100'
                : 'border-white/[0.08] bg-[#0d1015] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200',
            )}
          >
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.practice.metronome}</span>
            <span className="ml-0.5 flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: Math.min(6, Math.max(1, beatsPerBar)) }).map(
                (_, idx) => {
                  const beatNum = idx + 1;
                  const active = currentBeat === beatNum && metronomeEnabled;
                  return (
                    <span
                      key={beatNum}
                      className={cn(
                        'h-1.5 w-1.5 rounded-full transition-colors',
                        active
                          ? beatNum === 1
                            ? 'bg-amber-400'
                            : 'bg-zinc-100'
                          : 'bg-zinc-700',
                      )}
                    />
                  );
                },
              )}
            </span>
          </button>
        </div>

        {/* Live Timing Feedback & Accuracy */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {waitingList.length > 0 ? (
            <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-1 text-emerald-200">
              {t.practice.pressLabel}: {waitingList.map(midiToNoteName).join(' + ')}
            </span>
          ) : null}

          {lastJudgment ? (
            <span className={cn('rounded-md border px-2 py-1 uppercase', judgmentClass)}>
              {t.practice.judgments[lastJudgment]}
            </span>
          ) : null}

          {accuracyPct !== null ? (
            <button
              type="button"
              onClick={onResetStats}
              title={t.practice.resetStats}
              className="rounded-md border border-white/[0.08] bg-[#0d1015] px-2 py-1 text-zinc-300 hover:border-white/[0.16]"
            >
              {accuracyPct}% · {hitCount} {t.practice.hitsLabel}
            </button>
          ) : null}

          {loopPassCount > 0 ? (
            <span className="rounded-md border border-white/[0.06] bg-[#0d1015] px-2 py-1 text-zinc-400">
              {t.practice.passesLabel}: {loopPassCount}
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
}
