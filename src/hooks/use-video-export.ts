'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { renderCanvasPiano } from '@/lib/canvas-keyboard';
import { getPianoAudioEngine } from '@/lib/piano-engine';
import type { VisualizerFrameState } from '@/lib/visualizer-engine';

export type ExportResolution = '720p' | '1080p';

export interface VideoExportOptions {
  resolution?: ExportResolution;
  watermark?: string;
  includePiano?: boolean;
}

interface UseVideoExportResult {
  isRecording: boolean;
  recordingSeconds: number;
  exportError: string | null;
  startRecording: (
    visualizerCanvas: HTMLCanvasElement | null,
    title: string,
    getFrameState: () => VisualizerFrameState,
    options?: VideoExportOptions,
  ) => void;
  stopRecording: () => void;
}

const RESOLUTION_PRESETS: Record<
  ExportResolution,
  { width: number; height: number; pianoHeight: number; bitrate: number; fontPx: number }
> = {
  '720p': {
    width: 1280,
    height: 720,
    pianoHeight: 176,
    bitrate: 6_500_000,
    fontPx: 14,
  },
  '1080p': {
    width: 1920,
    height: 1080,
    pianoHeight: 248,
    bitrate: 11_000_000,
    fontPx: 20,
  },
};

function pickSupportedMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

/**
 * Records a YouTube-ready 720p60 or 1080p60 `.webm` video combining:
 * 1. Live falling-notes visualizer (dark, chroma key green screen, or custom cover image)
 * 2. Optional animated grand piano keybed with cross-seam elemental light spill
 * 3. Live stereo Web Audio track (Yamaha C5 / SF2 / synth + MIDI/QWERTY)
 * 4. Optional custom channel watermark
 */
export function useVideoExport(): UseVideoExportResult {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const cleanupLoops = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    cleanupLoops();
    setIsRecording(false);
  }, [cleanupLoops]);

  const startRecording = useCallback(
    (
      visualizerCanvas: HTMLCanvasElement | null,
      title: string,
      getFrameState: () => VisualizerFrameState,
      options: VideoExportOptions = {},
    ) => {
      setExportError(null);
      if (!visualizerCanvas) {
        setExportError('Visualizer canvas is not ready yet.');
        return;
      }

      if (typeof MediaRecorder === 'undefined') {
        setExportError('Video export is not supported in this browser.');
        return;
      }

      const preset = RESOLUTION_PRESETS[options.resolution ?? '720p'];
      const includePiano = options.includePiano ?? true;
      const watermark = (options.watermark ?? 'Keyflow').trim();

      const composite = document.createElement('canvas');
      composite.width = preset.width;
      composite.height = preset.height;
      const ctx = composite.getContext('2d', { alpha: false });
      if (!ctx || typeof composite.captureStream !== 'function') {
        setExportError('Canvas video capture is not supported in this browser.');
        return;
      }

      const visualizerHeight = includePiano
        ? preset.height - preset.pianoHeight
        : preset.height;

      const drawCompositeFrame = () => {
        const state = getFrameState();
        ctx.fillStyle = state.backdropMode === 'chroma' ? '#00ff00' : '#030305';
        ctx.fillRect(0, 0, preset.width, preset.height);

        // Draw live falling-notes stage scaled cleanly
        ctx.drawImage(visualizerCanvas, 0, 0, preset.width, visualizerHeight);

        // Draw photorealistic piano keyboard flush underneath (optional for chroma overlays)
        if (includePiano) {
          renderCanvasPiano(
            ctx,
            0,
            visualizerHeight,
            preset.width,
            preset.pianoHeight,
            state,
          );
        }

        // Optional custom channel watermark in top-right corner
        if (watermark.length > 0) {
          ctx.fillStyle =
            state.backdropMode === 'chroma'
              ? 'rgba(0, 0, 0, 0.55)'
              : 'rgba(232, 228, 220, 0.52)';
          ctx.font = `600 ${preset.fontPx}px system-ui, sans-serif`;
          ctx.textAlign = 'right';
          ctx.fillText(watermark, preset.width - 24, preset.fontPx + 16);
        }

        rafRef.current = requestAnimationFrame(drawCompositeFrame);
      };

      drawCompositeFrame();

      try {
        const videoStream = composite.captureStream(60);
        const audioStream = getPianoAudioEngine().getAudioStream();
        const combinedTracks = [
          ...videoStream.getVideoTracks(),
          ...(audioStream ? audioStream.getAudioTracks() : []),
        ];
        const combinedStream = new MediaStream(combinedTracks);

        const mimeType = pickSupportedMimeType();
        const recorder = new MediaRecorder(
          combinedStream,
          mimeType
            ? {
                mimeType,
                videoBitsPerSecond: preset.bitrate,
                audioBitsPerSecond: 192_000,
              }
            : { videoBitsPerSecond: preset.bitrate },
        );

        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'keyflow';
          const resTag = options.resolution ?? '720p';
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `${safeName}-${resTag}-keyflow.webm`;
          anchor.click();
          URL.revokeObjectURL(url);
          chunksRef.current = [];
          videoStream.getTracks().forEach((track) => track.stop());
        };

        recorder.start(250);
        recorderRef.current = recorder;
        setRecordingSeconds(0);
        setIsRecording(true);
        timerRef.current = window.setInterval(() => {
          setRecordingSeconds((prev) => prev + 1);
        }, 1000);
      } catch {
        cleanupLoops();
        setExportError('Unable to start video + audio recording in this browser.');
        setIsRecording(false);
      }
    },
    [cleanupLoops],
  );

  useEffect(() => {
    return () => {
      cleanupLoops();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
  }, [cleanupLoops]);

  return {
    isRecording,
    recordingSeconds,
    exportError,
    startRecording,
    stopRecording,
  };
}
