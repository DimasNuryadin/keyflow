'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

const NOOP_SUBSCRIBE = () => () => {};

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

/**
 * Manages browser Fullscreen API cleanly across desktop and Android browsers.
 * Gracefully hides unsupported controls on environments without fullscreen support.
 */
export function useFullscreen() {
  const isSupported = useSyncExternalStore(
    NOOP_SUBSCRIBE,
    () => {
      if (typeof document === 'undefined') return false;
      const el = document.documentElement as FullscreenElement;
      return (
        typeof el.requestFullscreen === 'function' ||
        typeof el.webkitRequestFullscreen === 'function'
      );
    },
    () => false,
  );

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const sync = () => {
      setIsFullscreen(getFullscreenElement() !== null);
    };

    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);

    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as FullscreenDocument;
    const root = document.documentElement as FullscreenElement;

    try {
      if (getFullscreenElement()) {
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await doc.webkitExitFullscreen();
        }
      } else if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } else if (typeof root.webkitRequestFullscreen === 'function') {
        await root.webkitRequestFullscreen();
      }
    } catch {
      // Ignore permission or browser gesture rejections cleanly.
    }
  }, []);

  return {
    isSupported,
    isFullscreen,
    toggleFullscreen,
  };
}
