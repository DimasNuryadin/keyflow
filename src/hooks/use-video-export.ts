'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVideoExportResult {
  isRecording: boolean;
  recordingSeconds: number;
  exportError: string | null;
  startRecording: (canvas: HTMLCanvasElement | null, title: string) => void;
  stopRecording: () => void;
}

/**
 * Records Keyflow's live visualizer `<canvas>` directly into a downloadable `.webm`
 * video using native `captureStream(60)` + `MediaRecorder` (zero dependencies).
 */
export function useVideoExport(): UseVideoExportResult {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const cleanupTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    cleanupTimer();
    setIsRecording(false);
  }, [cleanupTimer]);

  const startRecording = useCallback(
    (canvas: HTMLCanvasElement | null, title: string) => {
      setExportError(null);
      if (!canvas) {
        setExportError('Visualizer canvas is not ready yet.');
        return;
      }

      if (
        typeof MediaRecorder === 'undefined' ||
        typeof canvas.captureStream !== 'function'
      ) {
        setExportError('Video export is not supported in this browser.');
        return;
      }

      try {
        const stream = canvas.captureStream(60);
        const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';

        const recorder = new MediaRecorder(stream, {
          mimeType: preferredMime,
          videoBitsPerSecond: 6_000_000,
        });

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
          stream.getTracks().forEach((track) => track.stop());
        };

        recorder.start(250);
        recorderRef.current = recorder;
        setRecordingSeconds(0);
        setIsRecording(true);
        timerRef.current = window.setInterval(() => {
          setRecordingSeconds((prev) => prev + 1);
        }, 1000);
      } catch {
        setExportError('Unable to start canvas video recording.');
        setIsRecording(false);
      }
    },
    [],
  );

  useEffect(() => {
    return () => {
      cleanupTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
  }, [cleanupTimer]);

  return {
    isRecording,
    recordingSeconds,
    exportError,
    startRecording,
    stopRecording,
  };
}
