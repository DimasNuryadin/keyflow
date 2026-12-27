'use client';

import { useRef, useState } from 'react';
import { Music2, Upload } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/music';
import type { HandAssignment, MidiSong } from '@/types/midi';

interface SongLibraryProps {
  demoSongs: MidiSong[];
  activeSong: MidiSong;
  mutedTracks: Set<number>;
  mutedHands: Set<HandAssignment>;
  importError: string | null;
  onSelectDemo: (id: string) => void;
  onImportFile: (file: File) => Promise<void>;
  onToggleTrackMute: (trackIndex: number) => void;
  onToggleHandMute: (hand: HandAssignment) => void;
}

/**
 * Song picker, drag-and-drop `.mid` importer, and track/hand isolation panel.
 */
export function SongLibrary({
  demoSongs,
  activeSong,
  mutedTracks,
  mutedHands,
  importError,
  onSelectDemo,
  onImportFile,
  onToggleTrackMute,
  onToggleHandMute,
}: SongLibraryProps) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) {
      void onImportFile(file);
    }
  };

  return (
    <section className="rounded-xl border border-white/[0.08] bg-[#11141a] p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        {/* Built-in Demo Songs */}
        <div className="flex-1 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
              {t.library.title}
            </h2>
            <span className="font-mono text-[11px] text-zinc-500">
              {activeSong.bpm} BPM · {activeSong.timeSignature.join('/')} ·{' '}
              {activeSong.notes.length} {t.library.notesLabel}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {demoSongs.map((demo) => {
              const selected = activeSong.id === demo.id;
              return (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => onSelectDemo(demo.id)}
                  className={cn(
                    'flex flex-col items-start rounded-lg border p-3 text-left transition-all active:scale-[0.98]',
                    selected
                      ? 'border-white/[0.22] bg-[#181c24]'
                      : 'border-white/[0.06] bg-[#0d1015] hover:border-white/[0.14] hover:bg-[#141820]',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <Music2
                      className={cn(
                        'h-3.5 w-3.5',
                        selected ? 'text-zinc-100' : 'text-zinc-500',
                      )}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[10px] text-zinc-500">
                      {formatTime(demo.duration)}
                    </span>
                  </div>
                  <span className="mt-2 truncate text-xs font-medium text-zinc-100">
                    {demo.title}
                  </span>
                  <span className="mt-0.5 font-mono text-[10px] text-zinc-500">
                    {demo.bpm} BPM · {demo.notes.length} {t.library.notesLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Drag & Drop MIDI Importer */}
        <div className="w-full lg:w-64">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              handleFiles(event.dataTransfer.files);
            }}
            className={cn(
              'flex h-full min-h-[104px] w-full flex-col items-center justify-center rounded-lg border border-dashed px-4 py-3 text-center transition-colors',
              dragging
                ? 'border-white/[0.4] bg-[#181c24]'
                : 'border-white/[0.12] bg-[#0d1015] hover:border-white/[0.24] hover:bg-[#141820]',
            )}
          >
            <Upload className="h-4 w-4 text-zinc-400" aria-hidden="true" />
            <span className="mt-2 text-xs font-medium text-zinc-200">
              {t.library.importTitle}
            </span>
            <span className="mt-0.5 font-mono text-[10px] text-zinc-500">
              {t.library.importHint}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mid,.midi,audio/midi"
            className="hidden"
            onChange={(event) => {
              handleFiles(event.target.files);
              event.target.value = '';
            }}
          />
          {importError ? (
            <p className="mt-1.5 text-[11px] text-rose-400">{importError}</p>
          ) : null}
        </div>
      </div>

      {/* Hand & Track Isolation */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
            {t.library.handsLabel}
          </span>
          {(['left', 'right'] as const).map((hand) => {
            const muted = mutedHands.has(hand);
            return (
              <button
                key={hand}
                type="button"
                onClick={() => onToggleHandMute(hand)}
                className={cn(
                  'rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                  muted
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-300 line-through'
                    : 'border-white/[0.08] bg-[#0d1015] text-zinc-200 hover:border-white/[0.16]',
                )}
              >
                {hand === 'left' ? t.studio.handLeftLabel : t.studio.handRightLabel}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
            {t.library.tracksLabel}
          </span>
          {activeSong.tracks.map((track) => {
            const muted = mutedTracks.has(track.index);
            return (
              <button
                key={track.index}
                type="button"
                onClick={() => onToggleTrackMute(track.index)}
                className={cn(
                  'rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors',
                  muted
                    ? 'border-white/[0.05] bg-[#0a0c10] text-zinc-600 line-through'
                    : 'border-white/[0.08] bg-[#181c24] text-zinc-300 hover:border-white/[0.16]',
                )}
              >
                {track.name} ({track.noteCount})
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
