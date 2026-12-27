'use client';

import { useEffect, useRef } from 'react';
import {
  KeyflowVisualizerEngine,
  type VisualizerFrameState,
} from '@/lib/visualizer-engine';

interface VisualizerCanvasProps {
  frameState: VisualizerFrameState;
  idleOverlay?: React.ReactNode;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
}

/**
 * Full-bleed HiDPI Canvas host that strictly fills remaining flex height (`min-h-0 flex-1`).
 * Absolute positioning on `<canvas>` prevents intrinsic sizing from squeezing the piano keybed.
 */
export function VisualizerCanvas({
  frameState,
  idleOverlay,
  onCanvasReady,
}: VisualizerCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<VisualizerFrameState>(frameState);

  useEffect(() => {
    stateRef.current = frameState;
  }, [frameState]);

  useEffect(() => {
    onCanvasReady?.(canvasRef.current);
    return () => {
      onCanvasReady?.(null);
    };
  }, [onCanvasReady]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const engine = new KeyflowVisualizerEngine();
    let cssWidth = Math.max(1, container.clientWidth);
    let cssHeight = Math.max(1, container.clientHeight);

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cssWidth = Math.max(1, container.clientWidth);
      cssHeight = Math.max(1, container.clientHeight);
      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      engine.render(ctx, cssWidth, cssHeight, dt, stateRef.current);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative min-h-[200px] w-full flex-1 overflow-hidden bg-[#040406]"
    >
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
      {idleOverlay}
    </div>
  );
}
