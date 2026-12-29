'use client';

import { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { useI18n } from '@/i18n/provider';

interface PendingUpdate {
  version: string;
  install: (onProgress: (pct: number | null) => void) => Promise<void>;
}

/**
 * Silent desktop auto-updater notification toast.
 * Runs strictly inside the Tauri desktop app (`__TAURI_INTERNALS__`); renders
 * nothing on web/Vercel. Downloads cryptographically signed releases from
 * GitHub Releases and relaunches cleanly after installation.
 */
export function DesktopUpdater() {
  const { locale } = useI18n();
  const [update, setUpdate] = useState<PendingUpdate | null>(null);
  const [installing, setInstalling] = useState(false);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;

    let cancelled = false;

    const runCheck = async () => {
      try {
        const [{ check }, { relaunch }] = await Promise.all([
          import('@tauri-apps/plugin-updater'),
          import('@tauri-apps/plugin-process'),
        ]);
        const found = await check();
        if (!found || cancelled) return;

        setUpdate({
          version: found.version,
          install: async (onProgress) => {
            let total = 0;
            let downloaded = 0;
            await found.downloadAndInstall((event) => {
              if (event.event === 'Started') {
                total = event.data.contentLength ?? 0;
                onProgress(total > 0 ? 0 : null);
              } else if (event.event === 'Progress') {
                downloaded += event.data.chunkLength;
                if (total > 0) {
                  onProgress(Math.min(100, Math.round((downloaded / total) * 100)));
                }
              } else if (event.event === 'Finished') {
                onProgress(100);
              }
            });
            await relaunch();
          },
        });
      } catch {
        // Offline or updater endpoint unreachable — stay silent.
      }
    };

    void runCheck();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!update) return null;

  const handleInstall = async () => {
    setError(null);
    setInstalling(true);
    try {
      await update.install(setProgressPct);
    } catch {
      setInstalling(false);
      setError(
        locale === 'id'
          ? 'Gagal mengunduh update. Coba lagi nanti.'
          : 'Failed to download update. Please try again later.',
      );
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-12 z-50 w-72 rounded-xl border border-white/[0.12] bg-[#0b0c10]/95 p-3.5 shadow-2xl shadow-black/70 backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#e8e4dc]">
            {locale === 'id'
              ? `Update v${update.version} tersedia`
              : `Update v${update.version} available`}
          </p>
          <p className="mt-0.5 text-[11px] text-[#858996]">
            {error
              ? error
              : installing
                ? locale === 'id'
                  ? `Mengunduh & memasang… ${progressPct !== null ? `${progressPct}%` : ''}`
                  : `Downloading & installing… ${progressPct !== null ? `${progressPct}%` : ''}`
                : locale === 'id'
                  ? 'Rilis baru Keyflow siap dipasang otomatis.'
                  : 'A signed Keyflow desktop update is ready.'}
          </p>
        </div>
        {!installing ? (
          <button
            type="button"
            onClick={() => setUpdate(null)}
            aria-label="Dismiss update"
            className="shrink-0 rounded p-1 text-[#858996] hover:bg-white/[0.08] hover:text-[#e8e4dc]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {installing && progressPct !== null ? (
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      ) : null}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={installing}
          onClick={() => void handleInstall()}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e8e4dc] px-3 py-1.5 text-xs font-medium text-[#09090b] hover:bg-white disabled:opacity-60"
        >
          {installing ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {installing
              ? locale === 'id'
                ? 'Memasang…'
                : 'Installing…'
              : locale === 'id'
                ? 'Update & Restart'
                : 'Update & Restart'}
          </span>
        </button>
        {!installing ? (
          <button
            type="button"
            onClick={() => setUpdate(null)}
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-xs text-[#858996] hover:bg-white/[0.1] hover:text-[#e8e4dc]"
          >
            {locale === 'id' ? 'Nanti' : 'Later'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
