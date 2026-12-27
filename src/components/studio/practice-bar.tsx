'use client';

import { Repeat, Target, Timer, TrendingUp } from 'lucide-react';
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
 * Tactile practice controls crafted cleanly for the Inspector Drawer.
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

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onToggleWaitMode}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all active:scale-[0.98]',
            waitModeEnabled
              ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
              : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
          )}
        >
          <Target className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.practice.waitMode}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMetronome}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all active:scale-[0.98]',
            metronomeEnabled
              ? 'bg-white/[0.12] text-[#e8e4dc] ring-1 ring-white/[0.2]'
              : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
          )}
        >
          <Timer className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.practice.metronome}</span>
          <span className="ml-0.5 flex items-center gap-0.5" aria-hidden="true">
            {Array.from({ length: Math.min(4, Math.max(1, beatsPerBar)) }).map(
              (_, idx) => {
                const beatNum = idx + 1;
                const active = currentBeat === beatNum && metronomeEnabled;
                return (
                  <span
                    key={beatNum}
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      active
                        ? beatNum === 1
                          ? 'bg-amber-400'
                          : 'bg-[#e8e4dc]'
                        : 'bg-white/[0.18]',
                    )}
                  />
                );
              },
            )}
          </span>
        </button>
      </div>

      {/* A-B Smart Loop */}
      <div className="flex items-center gap-1 rounded-lg bg-[#13151b] p-1">
        <button
          type="button"
          onClick={onSetLoopA}
          className="flex-1 rounded-md px-2 py-1.5 font-mono text-[11px] font-medium text-[#e8e4dc] transition-colors hover:bg-white/[0.06]"
        >
          A{loopStart !== null ? ` ${formatTime(loopStart)}` : ''}
        </button>
        <button
          type="button"
          onClick={onSetLoopB}
          className="flex-1 rounded-md px-2 py-1.5 font-mono text-[11px] font-medium text-[#e8e4dc] transition-colors hover:bg-white/[0.06]"
        >
          B{loopEnd !== null ? ` ${formatTime(loopEnd)}` : ''}
        </button>
        <button
          type="button"
          onClick={onToggleLoop}
          disabled={!hasLoopBounds && !loopEnabled}
          className={cn(
            'inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-35',
            loopEnabled
              ? 'bg-[#e8e4dc] text-[#09090b]'
              : 'text-[#858996] hover:text-[#e8e4dc]',
          )}
        >
          <Repeat className="h-3 w-3" aria-hidden="true" />
          <span>{t.practice.loop}</span>
        </button>
        {hasLoopBounds ? (
          <button
            type="button"
            onClick={onClearLoop}
            className="rounded-md px-2 py-1.5 font-mono text-xs text-[#858996] hover:text-[#e8e4dc]"
          >
            ×
          </button>
        ) : null}
      </div>

      {/* Auto-Tempo Ramp */}
      <div className="flex items-center justify-between gap-2 rounded-lg bg-[#13151b] p-1">
        <button
          type="button"
          onClick={onToggleAutoRamp}
          className={cn(
            'inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
            autoRampEnabled
              ? 'bg-[#e8e4dc] text-[#09090b]'
              : 'text-[#858996] hover:text-[#e8e4dc]',
          )}
        >
          <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.practice.autoRamp}</span>
        </button>
        <select
          value={String(rampStep)}
          onChange={(event) => onChangeRampStep(Number(event.target.value))}
          aria-label={t.practice.rampStepLabel}
          className="rounded-md bg-black/30 px-2 py-1.5 font-mono text-[11px] text-[#e8e4dc] focus:outline-none"
        >
          <option value="0.05" className="bg-[#13151b]">
            +5%
          </option>
          <option value="0.1" className="bg-[#13151b]">
            +10%
          </option>
        </select>
      </div>

      {/* Live Target & Accuracy feedback */}
      {waitingList.length > 0 ||
      lastJudgment ||
      accuracyPct !== null ||
      loopPassCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {waitingList.length > 0 ? (
            <span className="rounded-md bg-emerald-500/20 px-2 py-1 text-emerald-200">
              {t.practice.pressLabel}: {waitingList.map(midiToNoteName).join(' + ')}
            </span>
          ) : null}

          {lastJudgment ? (
            <span
              className={cn(
                'rounded-md px-2 py-1',
                lastJudgment === 'perfect'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : lastJudgment === 'early'
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'bg-amber-500/15 text-amber-300',
              )}
            >
              {t.practice.judgments[lastJudgment]}
            </span>
          ) : null}

          {accuracyPct !== null ? (
            <button
              type="button"
              onClick={onResetStats}
              title={t.practice.resetStats}
              className="rounded-md bg-[#13151b] px-2 py-1 text-[#e8e4dc]"
            >
              {accuracyPct}% ({hitCount})
            </button>
          ) : null}

          {loopPassCount > 0 ? (
            <span className="rounded-md bg-[#13151b] px-2 py-1 text-[#858996]">
              {t.practice.passesLabel}: {loopPassCount}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
