'use client';

import { useRef, useState } from 'react';
import { Music2, Trash2, Upload } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/music';
import type { SavedSongEntry } from '@/lib/song-store';
import type { HandAssignment, MidiSong } from '@/types/midi';

interface SongLibraryProps {
  demoSongs: MidiSong[];
  savedSongs: SavedSongEntry[];
  activeSong: MidiSong;
  mutedTracks: Set<number>;
  mutedHands: Set<HandAssignment>;
  importError: string | null;
  onSelectDemo: (id: string) => void;
  onSelectSaved: (id: string) => void;
  onDeleteSaved: (id: string) => void;
  onImportFile: (file: File) => Promise<void>;
  onToggleTrackMute: (trackIndex: number) => void;
  onToggleHandMute: (hand: HandAssignment) => void;
}

/**
 * Clean single-column MIDI importer, song picker, and track/hand isolation panel
 * crafted for the Keyflow Inspector Drawer.
 */
export function SongLibrary({
  demoSongs,
  savedSongs,
  activeSong,
  mutedTracks,
  mutedHands,
  importError,
  onSelectDemo,
  onSelectSaved,
  onDeleteSaved,
  onImportFile,
  onToggleTrackMute,
  onToggleHandMute,
}: SongLibraryProps) {
  const { locale, t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) {
      void onImportFile(file);
    }
  };

  return (
    <div className="space-y-5">
      {/* Drag & Drop MIDI Importer */}
      <div>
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
            'flex w-full flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors',
            dragging
              ? 'border-[#e8e4dc]/60 bg-white/[0.06]'
              : 'border-white/[0.14] bg-[#13151b] hover:border-white/[0.28] hover:bg-white/[0.04]',
          )}
        >
          <Upload className="h-5 w-5 text-[#858996]" aria-hidden="true" />
          <span className="mt-2.5 text-xs font-medium text-[#e8e4dc]">
            {t.library.importTitle}
          </span>
          <span className="mt-0.5 text-[11px] text-[#858996]">
            {t.library.importHint}
          </span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".mid,.midi,.xml,.musicxml,audio/midi,application/xml,text/xml"
          className="hidden"
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = '';
          }}
        />
        {importError ? <p className="mt-2 text-xs text-rose-400">{importError}</p> : null}
      </div>

      {/* Active Song Metadata */}
      <div className="rounded-lg bg-[#13151b] p-3">
        <p className="truncate text-xs font-medium text-[#e8e4dc]">{activeSong.title}</p>
        <p className="mt-1 font-mono text-[11px] text-[#858996] tabular-nums">
          {activeSong.bpm} BPM · {activeSong.timeSignature.join('/')} ·{' '}
          {activeSong.notes.length} {t.library.notesLabel} ·{' '}
          {formatTime(activeSong.duration)}
        </p>
      </div>

      {/* Saved Local Uploads (IndexedDB) */}
      {savedSongs.length > 0 ? (
        <div className="space-y-1.5 border-t border-white/[0.065] pt-4">
          <span className="mb-2 block text-xs font-medium text-[#e8e4dc]">
            {locale === 'id' ? 'Lagu tersimpan (lokal)' : 'Saved library (local)'}
          </span>
          {savedSongs.map((entry) => {
            const selected = activeSong.id === entry.id;
            return (
              <div
                key={entry.id}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 transition-all',
                  selected
                    ? 'bg-white/[0.1] text-[#e8e4dc] ring-1 ring-white/[0.18]'
                    : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectSaved(entry.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <Music2
                    className="h-3.5 w-3.5 shrink-0 text-emerald-400/80"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-medium">
                      {entry.title}
                    </span>
                    <span className="block font-mono text-[10px] text-[#858996]">
                      {entry.bpm} BPM · {entry.noteCount} {t.library.notesLabel} ·{' '}
                      {formatTime(entry.duration)}
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSaved(entry.id)}
                  aria-label={locale === 'id' ? 'Hapus lagu' : 'Delete song'}
                  className="shrink-0 rounded p-1.5 text-[#858996] transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Built-in Demo Songs */}
      <div className="space-y-1.5 border-t border-white/[0.065] pt-4">
        <span className="mb-2 block text-xs font-medium text-[#e8e4dc]">
          {t.library.title}
        </span>
        {demoSongs.map((demo) => {
          const selected = activeSong.id === demo.id;
          return (
            <button
              key={demo.id}
              type="button"
              onClick={() => onSelectDemo(demo.id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all active:scale-[0.99]',
                selected
                  ? 'bg-white/[0.1] text-[#e8e4dc] ring-1 ring-white/[0.18]'
                  : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Music2
                  className="h-3.5 w-3.5 shrink-0 text-[#858996]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="block truncate text-xs font-medium">{demo.title}</span>
                  <span className="block font-mono text-[10px] text-[#858996]">
                    {demo.bpm} BPM · {demo.notes.length} {t.library.notesLabel}
                  </span>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-[#858996] tabular-nums">
                {formatTime(demo.duration)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Hand & Track Isolation */}
      <div className="space-y-3 border-t border-white/[0.065] pt-4">
        <span className="block text-xs font-medium text-[#e8e4dc]">
          {t.library.handsLabel}
        </span>
        <div className="grid grid-cols-2 gap-2">
          {(['left', 'right'] as const).map((hand) => {
            const muted = mutedHands.has(hand);
            return (
              <button
                key={hand}
                type="button"
                onClick={() => onToggleHandMute(hand)}
                className={cn(
                  'rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                  muted
                    ? 'bg-rose-500/12 text-rose-300 line-through'
                    : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
                )}
              >
                {hand === 'left' ? t.studio.handLeftLabel : t.studio.handRightLabel}
              </button>
            );
          })}
        </div>

        <span className="block pt-1 text-xs font-medium text-[#e8e4dc]">
          {t.library.tracksLabel}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {activeSong.tracks.map((track) => {
            const muted = mutedTracks.has(track.index);
            return (
              <button
                key={track.index}
                type="button"
                onClick={() => onToggleTrackMute(track.index)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors',
                  muted
                    ? 'bg-white/[0.03] text-[#858996]/50 line-through'
                    : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
                )}
              >
                {track.name} ({track.noteCount})
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
