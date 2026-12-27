'use client';

import { Pause, Play, RotateCcw } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/music';
import type { PlaybackStatus } from '@/types/midi';

interface TransportBarProps {
  songTitle: string;
  status: PlaybackStatus;
  currentTime: number;
  duration: number;
  playbackRate: number;
  reverbMix: number;
  loopEnabled: boolean;
  loopStart: number | null;
  loopEnd: number | null;
  onTogglePlay: () => void;
  onStop: () => void;
  onSeek: (time: number) => void;
  onChangeRate: (rate: number) => void;
  onChangeReverb: (mix: number) => void;
}

const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5];

/**
 * Compact transport bar with play/pause, restart, timeline scrubber with
 * A-B loop range highlight, tempo speed presets, and concert-hall reverb control.
 */
export function TransportBar({
  songTitle,
  status,
  currentTime,
  duration,
  playbackRate,
  reverbMix,
  loopEnabled,
  loopStart,
  loopEnd,
  onTogglePlay,
  onStop,
  onSeek,
  onChangeRate,
  onChangeReverb,
}: TransportBarProps) {
  const { t } = useI18n();
  const isPlaying = status === 'playing' || status === 'waiting';
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const loopStartPct =
    duration > 0 && loopStart !== null ? Math.min(100, (loopStart / duration) * 100) : 0;
  const loopEndPct =
    duration > 0 && loopEnd !== null ? Math.min(100, (loopEnd / duration) * 100) : 100;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#11141a] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        {/* Transport buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? t.transport.pause : t.transport.play}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-100 px-3 text-xs font-medium text-zinc-950 transition-all hover:bg-white active:scale-[0.98]"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            )}
            <span>
              {status === 'waiting'
                ? t.practice.waitingBadge
                : isPlaying
                  ? t.transport.pause
                  : t.transport.play}
            </span>
          </button>

          <button
            type="button"
            onClick={onStop}
            aria-label={t.transport.restart}
            title={t.transport.restart}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0d1015] text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-zinc-100 active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Active Song + Scrubber */}
        <div className="flex min-w-[200px] flex-1 flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-zinc-200">
              {songTitle}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-zinc-400">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
          <div className="relative flex items-center">
            {loopEnabled && loopEndPct > loopStartPct ? (
              <span
                className="pointer-events-none absolute top-1/2 h-2.5 -translate-y-1/2 rounded-sm bg-emerald-400/25 ring-1 ring-emerald-400/50"
                style={{
                  left: `${loopStartPct}%`,
                  width: `${Math.max(1, loopEndPct - loopStartPct)}%`,
                }}
                aria-hidden="true"
              />
            ) : null}
            <input
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.05}
              value={Math.min(currentTime, duration)}
              onChange={(event) => onSeek(Number(event.target.value))}
              aria-label={t.transport.timeline}
              className="relative h-1.5 w-full cursor-pointer appearance-none rounded-full bg-zinc-800 accent-zinc-100"
              style={{
                background: `linear-gradient(to right, var(--kf-accent) ${progressPct}%, #27272a ${progressPct}%)`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Speed & Reverb Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
            {t.transport.speedLabel}
          </span>
          {SPEED_PRESETS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => onChangeRate(rate)}
              className={cn(
                'rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors',
                playbackRate === rate
                  ? 'border-white/[0.2] bg-zinc-100 text-zinc-950'
                  : 'border-white/[0.06] bg-[#0d1015] text-zinc-400 hover:border-white/[0.14] hover:text-zinc-200',
              )}
            >
              {rate}×
            </button>
          ))}
          {!SPEED_PRESETS.includes(playbackRate) ? (
            <span className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-200">
              {Math.round(playbackRate * 100)}%
            </span>
          ) : null}
        </div>

        <label className="flex items-center gap-2 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
          <span>{t.transport.reverbLabel}</span>
          <input
            type="range"
            min={0}
            max={0.75}
            step={0.05}
            value={reverbMix}
            onChange={(event) => onChangeReverb(Number(event.target.value))}
            className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-zinc-800 accent-zinc-100"
          />
          <span className="w-8 text-right text-zinc-300">
            {Math.round((reverbMix / 0.75) * 100)}%
          </span>
        </label>
      </div>
    </div>
  );
}
