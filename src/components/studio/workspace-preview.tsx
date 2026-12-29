'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Circle,
  Download,
  FileMusic,
  Flame,
  Globe,
  GraduationCap,
  Keyboard,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Square,
  Trophy,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { InputToolbar } from '@/components/studio/input-toolbar';
import { LearningPanel } from '@/components/studio/learning-panel';
import { PianoKeyboard } from '@/components/studio/piano-keyboard';
import { PracticeBar } from '@/components/studio/practice-bar';
import { SheetMusicView } from '@/components/studio/sheet-music-view';
import { SongLibrary } from '@/components/studio/song-library';
import { ThemeSelector } from '@/components/studio/theme-selector';
import { VisualizerCanvas } from '@/components/studio/visualizer-canvas';
import type { BackdropMode, VisualizerFrameState } from '@/lib/visualizer-engine';
import { KeyflowLogo } from '@/components/ui/keyflow-logo';
import { useFullscreen } from '@/hooks/use-fullscreen';
import { useMidiPlayer } from '@/hooks/use-midi-player';
import { useMidiRecorder } from '@/hooks/use-midi-recorder';
import { usePianoInput } from '@/hooks/use-piano-input';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { useVideoExport, type ExportResolution } from '@/hooks/use-video-export';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';
import {
  KEYBOARD_RANGE_PRESETS,
  buildPianoKeys,
  computeSongNoteRange,
  formatTime,
  midiToNoteName,
} from '@/lib/music';
import { PIANO_VOICE_PRESETS, type PianoVoiceId } from '@/lib/piano-engine';
import { isEditableTarget } from '@/lib/qwerty-map';
import { useTheme } from '@/themes/provider';
import type { ActiveNoteState, KeyLabelMode, KeyboardRangeId } from '@/types/midi';

type DrawerId = 'theme' | 'library' | 'practice' | 'device' | null;

/**
 * Full-bleed concert-instrument console for Keyflow.
 * - Single 52px top hardware bar (zero double headers)
 * - Global full-window drag & drop for `.mid` / `.midi` files
 * - Edge-to-edge elemental waterfall occupying remaining height
 * - Permanently visible grand-piano keybed (`shrink-0`) with crimson felt rail
 * - Slide-over frosted-glass Inspector Drawer keeping the stage 100% fullscreen
 */
const subscribeNarrowScreen = (onChange: () => void) => {
  const mq = window.matchMedia('(max-width: 1023px)');
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
};

export function WorkspacePreview() {
  const { locale, setLocale, t } = useI18n();
  const { settings, activePreset, activeAccentColor, activeSecondaryColor } = useTheme();
  const player = useMidiPlayer();
  const input = usePianoInput({ onUserNoteOn: player.notifyUserNoteOn });
  const midiRecorder = useMidiRecorder(input.activeNotes);
  const pwaInstall = usePwaInstall();
  const videoExport = useVideoExport();
  const fullscreen = useFullscreen();

  const [rangeId, setRangeId] = useState<KeyboardRangeId>('auto');
  const [labelMode, setLabelMode] = useState<KeyLabelMode>('cOnly');
  const [showSheetMusic, setShowSheetMusic] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<DrawerId>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Creator Studio / YouTube Cover settings
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('dark');
  const [backdropImage, setBackdropImage] = useState<HTMLImageElement | null>(null);
  const [backdropFileName, setBackdropFileName] = useState<string | null>(null);
  const [backdropDim, setBackdropDim] = useState(0.62);
  const [backdropBlur, setBackdropBlur] = useState(0);
  const [backdropGradTop, setBackdropGradTop] = useState('#050814');
  const [backdropGradBottom, setBackdropGradBottom] = useState('#1e1b4b');
  const [exportResolution, setExportResolution] = useState<ExportResolution>('1080p');
  const [exportWatermark, setExportWatermark] = useState('Keyflow');
  const [exportIncludePiano, setExportIncludePiano] = useState(true);
  const backdropUrlRef = useRef<string | null>(null);

  const handleUploadBackdropImage = useCallback((file: File) => {
    if (backdropUrlRef.current) {
      URL.revokeObjectURL(backdropUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    backdropUrlRef.current = url;
    const img = new Image();
    img.onload = () => {
      setBackdropImage(img);
      setBackdropFileName(file.name);
      setBackdropMode('image');
    };
    img.src = url;
  }, []);

  const handleClearBackdropImage = useCallback(() => {
    if (backdropUrlRef.current) {
      URL.revokeObjectURL(backdropUrlRef.current);
      backdropUrlRef.current = null;
    }
    setBackdropImage(null);
    setBackdropFileName(null);
    setBackdropMode('dark');
  }, []);

  useEffect(() => {
    return () => {
      if (backdropUrlRef.current) {
        URL.revokeObjectURL(backdropUrlRef.current);
      }
    };
  }, []);

  const isNarrowScreen = useSyncExternalStore(
    subscribeNarrowScreen,
    () => window.matchMedia('(max-width: 1023px)').matches,
    () => false,
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const dragDepthRef = useRef(0);
  const frameStateRef = useRef<VisualizerFrameState | null>(null);

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    canvasRef.current = canvas;
  }, []);

  const rangePreset = useMemo(() => {
    if (rangeId === 'auto') {
      return computeSongNoteRange(player.song.notes);
    }
    const preset = KEYBOARD_RANGE_PRESETS[rangeId];
    return {
      startNote: preset.startNote,
      endNote: preset.endNote,
      keyCount: preset.endNote - preset.startNote + 1,
    };
  }, [player.song.notes, rangeId]);

  // On desktop (>=1024px) ALL keys (including full 88-key) fit 100% edge-to-edge with zero scrolling.
  // On mobile/narrow tablets keys keep a comfortable touch width and scroll horizontally centered on C4.
  const stageMinWidth = useMemo(() => {
    if (!isNarrowScreen) return '100%';
    const { whiteKeyCount } = buildPianoKeys(rangePreset.startNote, rangePreset.endNote);
    return whiteKeyCount > 36
      ? `${whiteKeyCount * 30}px`
      : whiteKeyCount > 18
        ? `${whiteKeyCount * 32}px`
        : '100%';
  }, [isNarrowScreen, rangePreset.endNote, rangePreset.startNote]);

  const importMidiFile = player.importMidiFile;

  // Global drag-and-drop listeners so dropping a `.mid` file anywhere imports cleanly
  useEffect(() => {
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingFile(true);
    };

    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingFile(false);

      const file = event.dataTransfer?.files?.[0];
      if (file) {
        if (/\.sf2$/i.test(file.name)) {
          void player.importSoundFont(file);
        } else {
          void importMidiFile(file);
        }
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importMidiFile, player]);

  // Keep Middle C (C4) centered whenever the shared stage scrolls horizontally on mobile/tablet.
  useEffect(() => {
    const scroller = stageScrollRef.current;
    if (!scroller) return;

    const centerOnMiddleC = () => {
      if (scroller.scrollWidth <= scroller.clientWidth) return;
      const ratio = Math.max(
        0,
        Math.min(
          1,
          (60 - rangePreset.startNote) /
            Math.max(1, rangePreset.endNote - rangePreset.startNote),
        ),
      );
      scroller.scrollLeft = ratio * scroller.scrollWidth - scroller.clientWidth / 2;
    };

    centerOnMiddleC();
    const observer = new ResizeObserver(centerOnMiddleC);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [rangePreset.endNote, rangePreset.startNote]);

  // Global studio keyboard shortcuts (non-conflicting with QWERTY piano keys)
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showShortcuts) {
          setShowShortcuts(false);
        } else if (activeDrawer !== null) {
          setActiveDrawer(null);
        }
        return;
      }

      if (isEditableTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) {
          player.togglePlay();
        }
        return;
      }

      if (event.code === 'Backspace') {
        event.preventDefault();
        if (!event.repeat) {
          player.stop();
        }
        return;
      }

      if (!event.shiftKey && event.code === 'ArrowLeft') {
        event.preventDefault();
        player.seek(player.currentTime - 5);
        return;
      }

      if (!event.shiftKey && event.code === 'ArrowRight') {
        event.preventDefault();
        player.seek(player.currentTime + 5);
        return;
      }

      if (event.code === 'ArrowUp') {
        event.preventDefault();
        player.setPlaybackRate(
          Math.min(2, Math.round((player.playbackRate + 0.1) * 100) / 100),
        );
        return;
      }

      if (event.code === 'ArrowDown') {
        event.preventDefault();
        player.setPlaybackRate(
          Math.max(0.25, Math.round((player.playbackRate - 0.1) * 100) / 100),
        );
        return;
      }

      if (event.key === '?') {
        event.preventDefault();
        setShowShortcuts((prev) => !prev);
        return;
      }

      if (event.repeat) return;

      if (event.code === 'KeyF') {
        event.preventDefault();
        setShowSheetMusic((prev) => !prev);
        return;
      }

      if (event.code === 'KeyA') {
        event.preventDefault();
        input.setSoundEnabled((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeDrawer, input, player, showShortcuts]);

  const combinedActiveNotes = useMemo(() => {
    const merged = new Map<number, ActiveNoteState>(player.activeSongNotes);
    for (const [note, entry] of input.activeNotes) {
      merged.set(note, entry);
    }
    return merged;
  }, [input.activeNotes, player.activeSongNotes]);

  const activeNoteEntries = useMemo(
    () => Array.from(combinedActiveNotes.values()).sort((a, b) => a.note - b.note),
    [combinedActiveNotes],
  );

  const sustainVisible = input.sustainActive || player.songSustainActive;
  const isPlaying = player.status === 'playing' || player.status === 'waiting';
  const displayTime = Math.max(0, player.currentTime);
  const leadInCountdown =
    player.status === 'playing' && player.currentTime < 0
      ? Math.ceil(Math.abs(player.currentTime))
      : null;
  const progressPct =
    player.song.duration > 0
      ? Math.min(100, (displayTime / player.song.duration) * 100)
      : 0;
  const loopStartPct =
    player.song.duration > 0 && player.loopStart !== null
      ? Math.min(100, (player.loopStart / player.song.duration) * 100)
      : 0;
  const loopEndPct =
    player.song.duration > 0 && player.loopEnd !== null
      ? Math.min(100, (player.loopEnd / player.song.duration) * 100)
      : 100;

  const frameState = useMemo(
    () => ({
      song: player.song,
      currentTime: player.currentTime,
      currentTimeRef: player.currentTimeRef,
      isPlaying: player.status === 'playing',
      startNote: rangePreset.startNote,
      endNote: rangePreset.endNote,
      mutedTracks: player.mutedTracks,
      mutedHands: player.mutedHands,
      userActiveNotes: input.activeNotes,
      sustainActive: sustainVisible,
      themeId: settings.themeId,
      preset: activePreset,
      colorMode: settings.colorMode,
      primaryColor: activeAccentColor,
      secondaryColor: activeSecondaryColor,
      leftHandColor: settings.leftHandColor,
      rightHandColor: settings.rightHandColor,
      keyStyle: settings.keyStyle,
      noteStyle: settings.noteStyle,
      fxIntensity: settings.fxIntensity,
      lookaheadSeconds: settings.lookaheadSeconds,
      showNoteLabelsOnBars: settings.showNoteLabelsOnBars,
      backdropMode,
      backdropImage,
      backdropDim,
      backdropBlur,
      backdropGradTop,
      backdropGradBottom,
    }),
    [
      activeAccentColor,
      activeSecondaryColor,
      activePreset,
      backdropBlur,
      backdropDim,
      backdropGradBottom,
      backdropGradTop,
      backdropImage,
      backdropMode,
      input.activeNotes,
      player.currentTime,
      player.currentTimeRef,
      player.mutedHands,
      player.mutedTracks,
      player.song,
      player.status,
      rangePreset.endNote,
      rangePreset.startNote,
      settings.colorMode,
      settings.fxIntensity,
      settings.keyStyle,
      settings.leftHandColor,
      settings.lookaheadSeconds,
      settings.noteStyle,
      settings.rightHandColor,
      settings.showNoteLabelsOnBars,
      settings.themeId,
      sustainVisible,
    ],
  );

  useEffect(() => {
    frameStateRef.current = frameState;
  }, [frameState]);

  const toggleDrawer = (id: Exclude<DrawerId, null>) => {
    setActiveDrawer((prev) => (prev === id ? null : id));
  };

  const drawerItems: Array<{
    id: Exclude<DrawerId, null>;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'library',
      label: locale === 'id' ? 'Lagu' : 'Songs',
      icon: <Music2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'practice',
      label: locale === 'id' ? 'Latihan' : 'Practice',
      icon: <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'theme',
      label: locale === 'id' ? 'Efek' : 'FX',
      icon: <Flame className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'device',
      label: locale === 'id' ? 'Piano' : 'Keys',
      icon: <Sliders className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const activeDrawerTitle =
    activeDrawer === 'library'
      ? locale === 'id'
        ? 'Lagu & import MIDI'
        : 'Songs & MIDI import'
      : activeDrawer === 'practice'
        ? locale === 'id'
          ? 'Latihan & teori musik'
          : 'Practice & music theory'
        : activeDrawer === 'theme'
          ? locale === 'id'
            ? 'Efek & warna visual'
            : 'Visual FX & colors'
          : locale === 'id'
            ? 'Suara piano & perangkat MIDI'
            : 'Piano voice & MIDI device';

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#040406] text-[#e8e4dc]">
      {/* Global Drag & Drop Overlay */}
      {isDraggingFile ? (
        <div className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040406]/85 backdrop-blur-md">
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#e8e4dc]/50 bg-[#0b0c10]/90 px-10 py-8 text-center shadow-2xl">
            <Upload className="h-8 w-8 text-[#e8e4dc]" aria-hidden="true" />
            <p className="mt-3 text-base font-medium tracking-tight text-[#e8e4dc]">
              {locale === 'id'
                ? 'Lepaskan file .mid / .musicxml / .sf2 di sini'
                : 'Drop your .mid / .musicxml / .sf2 file here'}
            </p>
            <p className="mt-1 text-xs text-[#858996]">
              {locale === 'id'
                ? 'Otomatis dimuat dan siap dimainkan'
                : 'Loads instantly and ready to play'}
            </p>
          </div>
        </div>
      ) : null}

      {/* Unified 52px Hardware Console Bar */}
      <header className="z-30 flex min-h-[52px] shrink-0 items-center gap-2 border-b border-white/[0.065] bg-[#0b0c10]/95 px-2.5 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:gap-3 sm:px-4">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2">
          <KeyflowLogo
            accentColor={activeAccentColor}
            className="h-7 w-7 shrink-0 transition-transform duration-150 hover:scale-105"
          />
          <span className="hidden text-[13px] font-semibold tracking-tight text-[#e8e4dc] sm:inline">
            Keyflow
          </span>
        </div>

        <span className="hidden h-5 w-px bg-white/[0.08] sm:inline-block" />

        {/* Primary Transport Cluster */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="relative inline-flex items-center justify-center">
            {player.status === 'playing' ? (
              <span
                className="pointer-events-none absolute inset-0 animate-pulse rounded-full blur-md"
                style={{ backgroundColor: `${activeAccentColor}55` }}
                aria-hidden="true"
              />
            ) : null}
            <button
              type="button"
              onClick={player.togglePlay}
              aria-label={isPlaying ? t.transport.pause : t.transport.play}
              className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#e8e4dc] text-[#09090b] transition-transform duration-100 ease-out hover:bg-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="ml-[1px] h-3.5 w-3.5 fill-current" aria-hidden="true" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={player.stop}
            aria-label={t.transport.restart}
            title={t.transport.restart}
            className="hidden h-7 w-7 items-center justify-center rounded-md text-[#858996] transition-colors hover:bg-white/[0.06] hover:text-[#e8e4dc] active:scale-95 sm:flex"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Center OLED Track + Scrubber */}
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-[#13151b] px-2.5 py-1.5 sm:gap-3 sm:px-3">
          <button
            type="button"
            onClick={() => toggleDrawer('library')}
            className="hidden max-w-[180px] truncate text-left text-xs font-medium text-[#e8e4dc] transition-colors hover:text-white md:inline-block"
            title={player.song.title}
          >
            {player.song.title}
          </button>

          <div className="relative flex min-w-[60px] flex-1 items-center">
            {player.loopEnabled && loopEndPct > loopStartPct ? (
              <span
                className="pointer-events-none absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-emerald-400/25 ring-1 ring-emerald-400/50"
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
              max={Math.max(0.1, player.song.duration)}
              step={0.05}
              value={Math.min(displayTime, player.song.duration)}
              onChange={(event) => player.seek(Number(event.target.value))}
              aria-label={t.transport.timeline}
              className="kf-slider relative w-full"
              style={{
                background: `linear-gradient(to right, ${activeAccentColor} ${progressPct}%, #232630 ${progressPct}%)`,
              }}
            />
          </div>

          <span className="shrink-0 font-mono text-[11px] text-[#858996] tabular-nums">
            <span className="text-[#e8e4dc]">{formatTime(displayTime)}</span>
            <span className="mx-1 hidden opacity-45 sm:inline">/</span>
            <span className="hidden sm:inline">{formatTime(player.song.duration)}</span>
          </span>
        </div>

        {/* Right Console Controls */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSheetMusic((prev) => !prev)}
            title={t.notation.toggleButton}
            className={cn(
              'hidden h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-all active:scale-95 lg:inline-flex',
              showSheetMusic
                ? 'bg-white/[0.12] text-[#e8e4dc]'
                : 'text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]',
            )}
          >
            <FileMusic className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.notation.toggleButton}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (videoExport.isRecording) {
                videoExport.stopRecording();
              } else {
                videoExport.startRecording(
                  canvasRef.current,
                  player.song.title,
                  () => frameStateRef.current ?? frameState,
                  {
                    resolution: exportResolution,
                    watermark: exportWatermark,
                    includePiano: exportIncludePiano,
                  },
                );
              }
            }}
            title={t.notation.exportVideo}
            className={cn(
              'hidden h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-all active:scale-95 sm:inline-flex',
              videoExport.isRecording
                ? 'bg-rose-500/20 text-rose-300'
                : 'text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]',
            )}
          >
            {videoExport.isRecording ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
                <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                <span className="font-mono text-[11px] tabular-nums">
                  {formatTime(videoExport.recordingSeconds)}
                </span>
              </>
            ) : (
              <>
                <Video className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">Rec</span>
              </>
            )}
          </button>

          <span className="mx-1 hidden h-4 w-px bg-white/[0.08] md:inline-block" />

          {drawerItems.map((item) => {
            const active = activeDrawer === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleDrawer(item.id)}
                title={item.label}
                className={cn(
                  'inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-all active:scale-95 sm:h-8 sm:w-auto sm:px-2.5',
                  active
                    ? 'bg-[#e8e4dc] text-[#09090b]'
                    : 'text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]',
                )}
              >
                {item.icon}
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            );
          })}

          <a
            href="https://github.com/DimasNuryadin/keyflow/issues/new/choose"
            target="_blank"
            rel="noreferrer"
            title={
              locale === 'id' ? 'Kirim masukan / lapor bug' : 'Send feedback / report bug'
            }
            aria-label={locale === 'id' ? 'Kirim masukan' : 'Send feedback'}
            className="hidden h-8 w-8 items-center justify-center rounded-md text-[#858996] transition-colors hover:bg-white/[0.06] hover:text-[#e8e4dc] sm:inline-flex"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          {fullscreen.isSupported ? (
            <button
              type="button"
              onClick={() => void fullscreen.toggleFullscreen()}
              title={
                fullscreen.isFullscreen
                  ? locale === 'id'
                    ? 'Keluar layar penuh'
                    : 'Exit fullscreen'
                  : locale === 'id'
                    ? 'Layar penuh'
                    : 'Fullscreen'
              }
              aria-label={
                fullscreen.isFullscreen
                  ? locale === 'id'
                    ? 'Keluar layar penuh'
                    : 'Exit fullscreen'
                  : locale === 'id'
                    ? 'Layar penuh'
                    : 'Fullscreen'
              }
              className={cn(
                'inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors active:scale-95 sm:h-8 sm:w-8',
                fullscreen.isFullscreen
                  ? 'bg-white/[0.12] text-[#e8e4dc]'
                  : 'text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]',
              )}
            >
              {fullscreen.isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setShowShortcuts((prev) => !prev)}
            title={locale === 'id' ? 'Shortcut keyboard (?)' : 'Keyboard shortcuts (?)'}
            aria-label={locale === 'id' ? 'Shortcut keyboard' : 'Keyboard shortcuts'}
            className={cn(
              'hidden h-8 w-8 items-center justify-center rounded-md transition-colors sm:inline-flex',
              showShortcuts
                ? 'bg-white/[0.12] text-[#e8e4dc]'
                : 'text-[#858996] hover:bg-white/[0.06] hover:text-[#e8e4dc]',
            )}
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}
            title={t.header.languageLabel}
            className="ml-0.5 hidden h-8 items-center gap-1 rounded-md px-2 font-mono text-[11px] text-[#858996] transition-colors hover:bg-white/[0.06] hover:text-[#e8e4dc] md:inline-flex"
          >
            <Globe className="h-3 w-3" aria-hidden="true" />
            <span>{locale.toUpperCase()}</span>
          </button>
        </div>
      </header>

      {/* Error ribbons (export or invalid MIDI import) */}
      {player.importError ? (
        <div className="z-20 border-b border-rose-500/20 bg-rose-500/10 px-4 py-1 text-center text-[11px] text-rose-300">
          {player.importError}
        </div>
      ) : null}
      {videoExport.exportError ? (
        <div className="z-20 border-b border-rose-500/20 bg-rose-500/10 px-4 py-1 text-center text-[11px] text-rose-300">
          {videoExport.exportError}
        </div>
      ) : null}

      {/* Optional Synchronized Sheet Music Ribbon */}
      {showSheetMusic ? (
        <div className="z-10 shrink-0 border-b border-white/[0.06] bg-[#08090c]">
          <SheetMusicView
            song={player.song}
            currentTime={player.currentTime}
            measureDuration={player.measureDuration}
            mutedTracks={player.mutedTracks}
            mutedHands={player.mutedHands}
            leftHandColor={settings.leftHandColor}
            rightHandColor={settings.rightHandColor}
            accentColor={activeAccentColor}
            colorMode={settings.colorMode}
            onSeek={player.seek}
          />
        </div>
      ) : null}

      {/* Main Edge-to-Edge Stage + Piano (shared horizontal scroll keeps mobile aligned) */}
      <div
        ref={stageScrollRef}
        className="kf-scroll relative flex min-h-0 flex-1 flex-col overflow-x-auto overflow-y-hidden bg-[#040406]"
      >
        <div
          className="flex min-h-0 w-full flex-1 flex-col"
          style={{ minWidth: stageMinWidth }}
        >
          <VisualizerCanvas
            frameState={frameState}
            onCanvasReady={handleCanvasReady}
            idleOverlay={
              player.status === 'idle' && activeNoteEntries.length === 0 ? (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                  <p className="text-lg font-medium tracking-tight text-[#e8e4dc]/90 sm:text-xl">
                    {player.song.title}
                  </p>
                  <button
                    type="button"
                    onClick={player.play}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#e8e4dc] px-5 py-2 text-xs font-medium text-[#09090b] shadow-lg shadow-black/50 transition-transform duration-100 hover:bg-white active:scale-95"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>{locale === 'id' ? 'Mulai mainkan' : 'Start playback'}</span>
                  </button>
                  <p className="text-xs text-[#858996]">
                    {locale === 'id'
                      ? 'Drop file .mid / .musicxml ke layar, atau mainkan tuts di bawah'
                      : 'Drop any .mid / .musicxml file onto the stage, or play below'}
                  </p>
                  <div className="mt-1 hidden flex-wrap items-center justify-center gap-2 text-[11px] text-[#858996] sm:flex">
                    <span className="inline-flex items-center gap-1">
                      <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-[#e8e4dc]">
                        Space
                      </kbd>
                      {locale === 'id' ? 'Putar/Jeda' : 'Play/Pause'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-[#e8e4dc]">
                        ← / →
                      </kbd>
                      {locale === 'id' ? '−/+5d' : '−/+5s'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-[#e8e4dc]">
                        ?
                      </kbd>
                      {locale === 'id' ? 'Semua shortcut' : 'All shortcuts'}
                    </span>
                  </div>
                </div>
              ) : player.songFinished ? (
                <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
                  {(() => {
                    const acc = player.accuracyPct ?? 100;
                    const grade =
                      player.attemptCount === 0
                        ? '—'
                        : acc >= 95
                          ? 'S'
                          : acc >= 85
                            ? 'A'
                            : acc >= 70
                              ? 'B'
                              : 'C';
                    return (
                      <div className="flex w-full max-w-xs flex-col items-center rounded-2xl border border-white/[0.12] bg-[#0b0c10]/95 p-6 text-center shadow-2xl">
                        <Trophy className="h-6 w-6 text-amber-400" aria-hidden="true" />
                        <p className="mt-2 truncate text-sm font-medium text-[#e8e4dc]">
                          {player.song.title}
                        </p>
                        <div className="mt-4 grid w-full grid-cols-3 gap-2 rounded-xl bg-[#13151b] p-3 font-mono">
                          <div>
                            <span className="block text-[10px] text-[#858996]">
                              Grade
                            </span>
                            <span className="text-xl font-bold text-amber-300">
                              {grade}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-[#858996]">
                              {locale === 'id' ? 'Akurasi' : 'Acc'}
                            </span>
                            <span className="text-lg font-semibold text-[#e8e4dc]">
                              {player.attemptCount > 0 ? `${acc}%` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-[#858996]">
                              Combo
                            </span>
                            <span className="text-lg font-semibold text-emerald-300">
                              {player.maxCombo}
                            </span>
                          </div>
                        </div>
                        {player.analytics.bestAccuracy !== null ? (
                          <p className="mt-2.5 font-mono text-[11px] text-[#858996]">
                            {locale === 'id' ? 'Rekor terbaik' : 'Best accuracy'}:{' '}
                            <span className="font-semibold text-amber-300">
                              {player.analytics.bestAccuracy}%
                            </span>
                          </p>
                        ) : null}
                        <div className="mt-4 flex w-full gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              player.dismissSummary();
                              player.play();
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e8e4dc] px-3 py-2 text-xs font-medium text-[#09090b] hover:bg-white active:scale-95"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{locale === 'id' ? 'Ulangi' : 'Replay'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={player.dismissSummary}
                            className="rounded-lg bg-white/[0.08] px-3 py-2 text-xs font-medium text-[#e8e4dc] hover:bg-white/[0.14]"
                          >
                            {locale === 'id' ? 'Tutup' : 'Close'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : leadInCountdown !== null ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/[0.14] bg-[#0b0c10]/70 font-mono text-2xl font-semibold text-[#e8e4dc] backdrop-blur-md">
                    {leadInCountdown}
                  </span>
                </div>
              ) : player.combo >= 3 && player.status === 'playing' ? (
                <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-[#0b0c10]/75 px-3 py-1 font-mono text-xs font-semibold text-emerald-300 backdrop-blur-md">
                  <span>{player.combo}×</span>
                  <span className="text-[10px] font-medium text-emerald-200/80">
                    COMBO
                  </span>
                </div>
              ) : null
            }
          />

          <PianoKeyboard
            startNote={rangePreset.startNote}
            endNote={rangePreset.endNote}
            activeNotes={combinedActiveNotes}
            targetNotes={player.waitingNotes}
            labelMode={labelMode}
            baseOctave={input.baseOctave}
            accentColor={activeAccentColor}
            secondaryColor={activeSecondaryColor}
            leftHandColor={settings.leftHandColor}
            rightHandColor={settings.rightHandColor}
            colorMode={settings.colorMode}
            keyStyle={settings.keyStyle}
            hasGlow={activePreset.hasParticles}
            onPressNote={input.pressNote}
            onReleaseNote={input.releaseNote}
          />
        </div>
      </div>

      {/* Minimal 36px Bottom Status, Voice Selector & Quick Theme Rail */}
      <footer className="z-20 flex min-h-[38px] shrink-0 items-center justify-between gap-2 border-t border-white/[0.06] bg-[#0b0c10] px-2.5 pb-[env(safe-area-inset-bottom)] text-[11px] text-[#858996] sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Quick Piano Voice Dropdown */}
          <select
            value={player.voiceId}
            onChange={(event) => player.setVoiceId(event.target.value as PianoVoiceId)}
            aria-label={locale === 'id' ? 'Suara piano' : 'Piano voice'}
            className="cursor-pointer rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#e8e4dc] hover:bg-white/[0.1] focus:outline-none"
          >
            {PIANO_VOICE_PRESETS.map((voice) => (
              <option key={voice.id} value={voice.id} className="bg-[#0b0c10]">
                {locale === 'id' ? voice.labelId : voice.labelEn}
              </option>
            ))}
            {player.sf2Status.status === 'ready' ? (
              <option value="customSf2" className="bg-[#0b0c10]">
                {`SF2 · ${player.sf2Status.name ?? player.sf2Status.fileName}`}
              </option>
            ) : null}
          </select>

          {player.voiceId === 'salamander' &&
          player.samplerProgress.status === 'loading' ? (
            <span className="hidden font-mono text-[10px] text-amber-300 sm:inline">
              {Math.round(
                (player.samplerProgress.loaded /
                  Math.max(1, player.samplerProgress.total)) *
                  100,
              )}
              %
            </span>
          ) : null}

          <span className="hidden h-3 w-px bg-white/[0.08] sm:inline-block" />
          <span className="hidden shrink-0 font-mono text-[10px] tabular-nums sm:inline">
            {rangeId === 'auto'
              ? `Auto · ${midiToNoteName(rangePreset.startNote)}–${midiToNoteName(rangePreset.endNote)}`
              : `${rangeId} keys`}
          </span>
          {player.transposeSemitones !== 0 ? (
            <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-300">
              {`TR ${player.transposeSemitones > 0 ? '+' : ''}${player.transposeSemitones}`}
            </span>
          ) : null}
          <span className="hidden h-3 w-px bg-white/[0.08] sm:inline-block" />
          <button
            type="button"
            onClick={() => input.setSoundEnabled((prev) => !prev)}
            className="shrink-0 transition-colors hover:text-[#e8e4dc]"
          >
            {input.soundEnabled ? t.input.soundOn : t.input.soundOff}
          </button>
          <span className="hidden h-3 w-px bg-white/[0.08] md:inline-block" />
          <button
            type="button"
            onClick={() => input.setSustain(!input.sustainActive)}
            className={cn(
              'hidden shrink-0 transition-colors md:inline-block',
              input.sustainActive ? 'text-[#e8e4dc]' : 'hover:text-[#e8e4dc]',
            )}
          >
            {input.sustainActive ? t.input.sustainOn : t.input.sustainOff}
          </button>
          <span className="hidden h-3 w-px bg-white/[0.08] md:inline-block" />
          <button
            type="button"
            onClick={() =>
              setLabelMode((prev) => (prev === 'qwerty' ? 'cOnly' : 'qwerty'))
            }
            title={
              locale === 'id'
                ? 'Tampilkan huruf keyboard komputer di tuts piano'
                : 'Show computer keyboard letters on piano keys'
            }
            className={cn(
              'hidden shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors md:inline-flex',
              labelMode === 'qwerty'
                ? 'bg-[#e8e4dc] text-[#09090b]'
                : 'bg-white/[0.06] text-[#858996] hover:bg-white/[0.1] hover:text-[#e8e4dc]',
            )}
          >
            <Keyboard className="h-3 w-3" aria-hidden="true" />
            <span>QWERTY</span>
          </button>
          {settings.colorMode === 'handSplit' ? (
            <div className="hidden items-center gap-2 text-[10px] font-medium md:inline-flex">
              <span className="inline-flex items-center gap-1 text-[#e8e4dc]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: settings.leftHandColor }}
                />
                <span>{locale === 'id' ? 'Kiri' : 'L'}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[#e8e4dc]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: settings.rightHandColor }}
                />
                <span>{locale === 'id' ? 'Kanan' : 'R'}</span>
              </span>
            </div>
          ) : null}
          {activeNoteEntries.length > 0 ? (
            <>
              <span className="hidden h-3 w-px bg-white/[0.08] lg:inline-block" />
              <span className="hidden truncate font-mono text-[10px] text-[#e8e4dc] lg:inline-block">
                {activeNoteEntries
                  .slice(0, 7)
                  .map((e) => midiToNoteName(e.note))
                  .join(' ')}
              </span>
            </>
          ) : null}
        </div>

        {/* Read-only active FX status indicator (single source of truth in header `Efek`) */}
        <div
          className="flex shrink-0 items-center gap-1.5 text-[11px] text-[#858996]"
          aria-live="polite"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: activeAccentColor }}
            aria-hidden="true"
          />
          <span className="font-medium text-[#e8e4dc]">
            {t.themes[settings.themeId].name}
          </span>
          <span className="hidden opacity-45 sm:inline">·</span>
          <span className="hidden text-[10px] sm:inline">
            {t.keyStyles[settings.keyStyle]}
          </span>
        </div>
      </footer>

      {/* Minimal Keyboard Shortcuts Cheat-Sheet Modal */}
      {showShortcuts ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-white/[0.1] bg-[#0b0c10] p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
              <h2 className="text-sm font-medium tracking-tight text-[#e8e4dc]">
                {locale === 'id' ? 'Shortcut Keyboard' : 'Keyboard Shortcuts'}
              </h2>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                aria-label="Close shortcuts"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#858996] hover:bg-white/[0.08] hover:text-[#e8e4dc]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {[
                {
                  keys: 'Space',
                  desc: locale === 'id' ? 'Putar / Jeda lagu' : 'Play / Pause song',
                },
                {
                  keys: 'Backspace',
                  desc: locale === 'id' ? 'Ulang dari awal' : 'Restart from beginning',
                },
                {
                  keys: '← / →',
                  desc: locale === 'id' ? 'Lompat −5d / +5d' : 'Seek −5s / +5s',
                },
                {
                  keys: 'Shift + ← / →',
                  desc: locale === 'id' ? 'Geser oktaf QWERTY' : 'Shift QWERTY octave',
                },
                {
                  keys: '↑ / ↓',
                  desc: locale === 'id' ? 'Kecepatan ±10%' : 'Speed ±10%',
                },
                {
                  keys: 'F',
                  desc:
                    locale === 'id'
                      ? 'Tampilkan / sembunyikan partitur'
                      : 'Toggle Grand Staff sheet',
                },
                {
                  keys: 'A',
                  desc: locale === 'id' ? 'Mute / Unmute suara' : 'Mute / Unmute audio',
                },
                {
                  keys: 'Shift (tahan)',
                  desc: locale === 'id' ? 'Pedal sustain' : 'Hold sustain pedal',
                },
                {
                  keys: 'Z–M / Q–P',
                  desc: locale === 'id' ? 'Mainkan tuts piano' : 'Play piano keys',
                },
                {
                  keys: 'Esc',
                  desc: locale === 'id' ? 'Tutup panel / modal' : 'Close drawer / modal',
                },
              ].map((item) => (
                <li
                  key={item.keys}
                  className="flex items-center justify-between gap-3 py-0.5"
                >
                  <span className="text-[#858996]">{item.desc}</span>
                  <kbd className="shrink-0 rounded-md bg-[#13151b] px-2 py-0.5 font-mono text-[11px] text-[#e8e4dc] ring-1 ring-white/[0.1]">
                    {item.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {/* Frosted-Glass Slide-Over Inspector Drawer */}
      {activeDrawer !== null ? (
        <aside
          className="kf-scroll fixed top-[52px] right-0 bottom-[36px] z-40 flex w-full max-w-[400px] flex-col overflow-y-auto border-l border-white/[0.08] bg-[#0b0c10]/94 shadow-2xl shadow-black/70 backdrop-blur-xl"
          aria-label={activeDrawerTitle}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.065] bg-[#0b0c10]/95 px-4 py-3 backdrop-blur-md">
            <h2 className="text-sm font-medium tracking-tight text-[#e8e4dc]">
              {activeDrawerTitle}
            </h2>
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              aria-label="Close panel"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#858996] transition-colors hover:bg-white/[0.08] hover:text-[#e8e4dc]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4 p-4">
            {activeDrawer === 'theme' ? (
              <ThemeSelector
                creator={{
                  backdropMode,
                  backdropFileName,
                  backdropDim,
                  backdropBlur,
                  backdropGradTop,
                  backdropGradBottom,
                  exportResolution,
                  exportWatermark,
                  exportIncludePiano,
                  onChangeBackdropMode: setBackdropMode,
                  onUploadBackdropImage: handleUploadBackdropImage,
                  onClearBackdropImage: handleClearBackdropImage,
                  onChangeBackdropDim: setBackdropDim,
                  onChangeBackdropBlur: setBackdropBlur,
                  onChangeBackdropGradTop: setBackdropGradTop,
                  onChangeBackdropGradBottom: setBackdropGradBottom,
                  onChangeExportResolution: setExportResolution,
                  onChangeExportWatermark: setExportWatermark,
                  onChangeExportIncludePiano: setExportIncludePiano,
                }}
              />
            ) : null}

            {activeDrawer === 'library' ? (
              <SongLibrary
                demoSongs={player.demoSongs}
                savedSongs={player.savedSongs}
                activeSong={player.song}
                mutedTracks={player.mutedTracks}
                mutedHands={player.mutedHands}
                importError={player.importError}
                onSelectDemo={(id) => {
                  player.loadDemoSong(id);
                }}
                onSelectSaved={(id) => {
                  player.loadSavedSong(id);
                }}
                onDeleteSaved={(id) => {
                  void player.removeSavedSong(id);
                }}
                onImportFile={player.importMidiFile}
                onToggleTrackMute={player.toggleTrackMute}
                onToggleHandMute={player.toggleHandMute}
              />
            ) : null}

            {activeDrawer === 'practice' ? (
              <div className="space-y-4">
                <PracticeBar
                  waitModeEnabled={player.waitModeEnabled}
                  waitingNotes={player.waitingNotes}
                  onToggleWaitMode={player.toggleWaitMode}
                  loopEnabled={player.loopEnabled}
                  loopStart={player.loopStart}
                  loopEnd={player.loopEnd}
                  onSetLoopA={player.setLoopPointA}
                  onSetLoopB={player.setLoopPointB}
                  onToggleLoop={player.toggleLoop}
                  onClearLoop={player.clearLoop}
                  autoRampEnabled={player.autoRampEnabled}
                  rampStep={player.rampStep}
                  loopPassCount={player.loopPassCount}
                  onToggleAutoRamp={player.toggleAutoRamp}
                  onChangeRampStep={player.setRampStep}
                  metronomeEnabled={player.metronomeEnabled}
                  currentBeat={player.currentBeat}
                  beatsPerBar={player.song.timeSignature[0]}
                  onToggleMetronome={player.toggleMetronome}
                  accuracyPct={player.accuracyPct}
                  hitCount={player.hitCount}
                  lastJudgment={player.lastJudgment}
                  onResetStats={player.resetPracticeStats}
                />
                <div className="rounded-lg bg-[#13151b] p-3">
                  <div className="flex items-center justify-between text-xs text-[#858996]">
                    <span>{t.transport.speedLabel}</span>
                    <span className="font-mono text-[#e8e4dc] tabular-nums">
                      {Math.round(player.playbackRate * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1.5}
                    step={0.05}
                    value={player.playbackRate}
                    onChange={(event) =>
                      player.setPlaybackRate(Number(event.target.value))
                    }
                    className="kf-slider mt-2 w-full"
                  />
                  <div className="mt-3 flex items-center justify-between text-xs text-[#858996]">
                    <span>{t.transport.reverbLabel}</span>
                    <span className="font-mono text-[#e8e4dc] tabular-nums">
                      {Math.round((player.reverbMix / 0.75) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.75}
                    step={0.05}
                    value={player.reverbMix}
                    onChange={(event) => player.setReverbMix(Number(event.target.value))}
                    className="kf-slider mt-2 w-full"
                  />
                </div>
                <LearningPanel
                  song={player.song}
                  activeNotes={activeNoteEntries.map((entry) => entry.note)}
                  measureDuration={player.measureDuration}
                  analytics={player.analytics}
                  onSeekToMeasure={player.seekToMeasure}
                  onResetAnalytics={player.resetSongAnalytics}
                />
              </div>
            ) : null}

            {activeDrawer === 'device' ? (
              <div className="space-y-5">
                <InputToolbar
                  midiStatus={input.midi.status}
                  midiDevices={input.midi.devices}
                  selectedDeviceId={input.midi.selectedDeviceId}
                  onSelectDevice={input.midi.setSelectedDeviceId}
                  onEnableMidi={() => void input.midi.enableMidi()}
                  voiceId={player.voiceId}
                  samplerProgress={player.samplerProgress}
                  sf2Status={player.sf2Status}
                  onChangeVoice={player.setVoiceId}
                  onUploadSf2={(file) => void player.importSoundFont(file)}
                  onSelectSf2Preset={player.setSf2Preset}
                  onClearSf2={player.clearSoundFont}
                  rangeId={rangeId}
                  onChangeRange={setRangeId}
                  baseOctave={input.baseOctave}
                  onShiftOctave={input.shiftOctave}
                  transposeSemitones={player.transposeSemitones}
                  onChangeTranspose={player.setTranspose}
                  labelMode={labelMode}
                  onChangeLabelMode={setLabelMode}
                  soundEnabled={input.soundEnabled}
                  onToggleSound={() => input.setSoundEnabled((prev) => !prev)}
                  sustainActive={input.sustainActive}
                  onToggleSustain={() => input.setSustain(!input.sustainActive)}
                  lastNote={input.lastNote}
                />

                {/* Live MIDI Performance Recorder (Record -> Replay & Export .mid) */}
                <div className="space-y-2 border-t border-white/[0.065] pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#e8e4dc]">
                      {locale === 'id'
                        ? 'Rekam permainan (.mid)'
                        : 'MIDI performance recorder'}
                    </span>
                    {midiRecorder.isRecording ? (
                      <span className="font-mono text-[10px] text-rose-300">
                        {midiRecorder.recordedCount} not
                      </span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (midiRecorder.isRecording) {
                          const take = midiRecorder.stopRecording();
                          if (take) void player.loadCustomSong(take);
                        } else {
                          midiRecorder.startRecording();
                        }
                      }}
                      className={cn(
                        'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors',
                        midiRecorder.isRecording
                          ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                          : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.08]',
                      )}
                    >
                      {midiRecorder.isRecording ? (
                        <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      ) : (
                        <Circle
                          className="h-3 w-3 fill-rose-400 text-rose-400"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {midiRecorder.isRecording
                          ? locale === 'id'
                            ? 'Stop & Muat'
                            : 'Stop & Load'
                          : locale === 'id'
                            ? 'Rekam MIDI'
                            : 'Record MIDI'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!midiRecorder.hasLastRecording}
                      onClick={() => midiRecorder.downloadLastMidi(player.song.title)}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#13151b] px-3 text-xs font-medium text-[#e8e4dc] transition-colors hover:bg-white/[0.08] disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{locale === 'id' ? 'Unduh .mid' : 'Export .mid'}</span>
                    </button>
                  </div>
                </div>

                {/* Mobile-accessible studio actions (Restart, Sheet, Language, Install, Feedback) */}
                <div className="space-y-2 border-t border-white/[0.065] pt-4">
                  <span className="block text-xs font-medium text-[#e8e4dc]">
                    {locale === 'id' ? 'Aksi cepat' : 'Quick actions'}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {pwaInstall.canInstall ? (
                      <button
                        type="button"
                        onClick={() => void pwaInstall.promptInstall()}
                        className="col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#e8e4dc] px-3 text-xs font-medium text-[#09090b] hover:bg-white"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {locale === 'id'
                            ? 'Install Aplikasi Keyflow'
                            : 'Install Keyflow App'}
                        </span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        player.stop();
                        setActiveDrawer(null);
                      }}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#13151b] px-3 text-xs font-medium text-[#e8e4dc] hover:bg-white/[0.06]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.transport.restart}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSheetMusic((prev) => !prev);
                        setActiveDrawer(null);
                      }}
                      className={cn(
                        'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium',
                        showSheetMusic
                          ? 'bg-[#e8e4dc] text-[#09090b]'
                          : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
                      )}
                    >
                      <FileMusic className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.notation.toggleButton}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#13151b] px-3 text-xs font-medium text-[#e8e4dc] hover:bg-white/[0.06]"
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{locale === 'id' ? 'English (EN)' : 'Indonesia (ID)'}</span>
                    </button>
                    {fullscreen.isSupported ? (
                      <button
                        type="button"
                        onClick={() => {
                          void fullscreen.toggleFullscreen();
                          setActiveDrawer(null);
                        }}
                        className={cn(
                          'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium',
                          fullscreen.isFullscreen
                            ? 'bg-[#e8e4dc] text-[#09090b]'
                            : 'bg-[#13151b] text-[#e8e4dc] hover:bg-white/[0.06]',
                        )}
                      >
                        {fullscreen.isFullscreen ? (
                          <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {fullscreen.isFullscreen
                            ? locale === 'id'
                              ? 'Keluar FS'
                              : 'Exit FS'
                            : locale === 'id'
                              ? 'Layar penuh'
                              : 'Fullscreen'}
                        </span>
                      </button>
                    ) : null}
                    <a
                      href="https://github.com/DimasNuryadin/keyflow/issues/new/choose"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#13151b] px-3 text-xs font-medium text-[#e8e4dc] hover:bg-white/[0.06]"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{locale === 'id' ? 'Masukan' : 'Feedback'}</span>
                    </a>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
