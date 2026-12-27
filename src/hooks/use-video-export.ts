'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { renderCanvasPiano } from '@/lib/canvas-keyboard';
import { getPianoAudioEngine } from '@/lib/piano-engine';
import type { VisualizerFrameState } from '@/lib/visualizer-engine';

interface UseVideoExportResult {
  isRecording: boolean;
  recordingSeconds: number;
  exportError: string | null;
  startRecording: (
    visualizerCanvas: HTMLCanvasElement | null,
    title: string,
    getFrameState: () => VisualizerFrameState,
  ) => void;
  stopRecording: () => void;
}

const RECORD_WIDTH = 1280;
const RECORD_HEIGHT = 720;
const PIANO_HEIGHT = 176;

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
 * Records a true YouTube-ready 720p60 `.webm` video combining:
 * 1. Live elemental falling-notes visualizer canvas
 * 2. Photorealistic piano keybed with live elemental light spill
 * 3. Live stereo Web Audio track (MIDI playback + QWERTY + Web MIDI)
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

      const composite = document.createElement('canvas');
      composite.width = RECORD_WIDTH;
      composite.height = RECORD_HEIGHT;
      const ctx = composite.getContext('2d', { alpha: false });
      if (!ctx || typeof composite.captureStream !== 'function') {
        setExportError('Canvas video capture is not supported in this browser.');
        return;
      }

      const visualizerHeight = RECORD_HEIGHT - PIANO_HEIGHT;

      const drawCompositeFrame = () => {
        ctx.fillStyle = '#030305';
        ctx.fillRect(0, 0, RECORD_WIDTH, RECORD_HEIGHT);

        // Draw live falling-notes stage scaled cleanly across top
        ctx.drawImage(visualizerCanvas, 0, 0, RECORD_WIDTH, visualizerHeight);

        // Draw photorealistic piano keyboard flush underneath the hit-line
        const state = getFrameState();
        renderCanvasPiano(ctx, 0, visualizerHeight, RECORD_WIDTH, PIANO_HEIGHT, state);

        // Subtle Keyflow brand watermark in top-right corner
        ctx.fillStyle = 'rgba(232, 228, 220, 0.42)';
        ctx.font = '600 13px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('Keyflow', RECORD_WIDTH - 16, 24);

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
            ? { mimeType, videoBitsPerSecond: 6_500_000, audioBitsPerSecond: 192_000 }
            : { videoBitsPerSecond: 6_500_000 },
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
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `${safeName}-keyflow.webm`;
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
