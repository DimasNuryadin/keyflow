'use client';

import { ArrowUpRight, Globe } from 'lucide-react';
import { LOCALE_OPTIONS } from '@/i18n';
import { useI18n } from '@/i18n/provider';
import { cn } from '@/lib/cn';

const GITHUB_REPO_URL = 'https://github.com/DimasNuryadin/Keyflow';

/**
 * Top studio header bar with Keyflow mark, stage indicator, and i18n switcher.
 */
export function AppHeader() {
  const { locale, setLocale, t } = useI18n();

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#090b0e]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.12] bg-[#11141a]"
              aria-hidden="true"
            >
              <span className="flex items-end gap-[2px]">
                <span
                  className="h-2.5 w-[3px] rounded-full transition-colors"
                  style={{ backgroundColor: 'var(--kf-accent)' }}
                />
                <span className="h-3.5 w-[3px] rounded-full bg-zinc-100" />
                <span className="h-2 w-[3px] rounded-full bg-zinc-400" />
              </span>
            </span>
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              Keyflow
            </span>
          </div>

          <span className="hidden h-4 w-px bg-white/[0.08] sm:inline-block" />
          <span className="hidden rounded-md border border-white/[0.07] bg-[#11141a] px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-400 sm:inline-flex">
            {t.header.stageBadge}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#11141a] p-0.5"
            role="group"
            aria-label={t.header.languageLabel}
          >
            <Globe className="mr-1 ml-1.5 h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            {LOCALE_OPTIONS.map((option) => {
              const active = locale === option.code;
              return (
                <button
                  key={option.code}
                  type="button"
                  onClick={() => setLocale(option.code)}
                  title={option.nativeName}
                  className={cn(
                    'rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors',
                    active
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#11141a] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.16] hover:bg-[#181c24] hover:text-zinc-100"
          >
            <span>{t.header.repoLink}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
