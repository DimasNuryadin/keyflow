/**
 * Per-measure practice analytics persisted locally in `localStorage`.
 * Powers Keyflow's Error Heatmap (one of the top features requested by Synthesia users).
 */
export interface MeasureStat {
  hits: number;
  misses: number;
}

export interface SongAnalytics {
  measures: Record<number, MeasureStat>;
  totalHits: number;
  totalMisses: number;
  bestAccuracy: number | null;
}

const STORAGE_KEY = 'keyflow.analytics.v1';

type AnalyticsMap = Record<string, SongAnalytics>;

function readAll(): AnalyticsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AnalyticsMap;
  } catch {
    return {};
  }
}

function writeAll(map: AnalyticsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues gracefully.
  }
}

export function createEmptySongAnalytics(): SongAnalytics {
  return {
    measures: {},
    totalHits: 0,
    totalMisses: 0,
    bestAccuracy: null,
  };
}

export function loadSongAnalytics(songId: string): SongAnalytics {
  const all = readAll();
  return all[songId] ?? createEmptySongAnalytics();
}

export function saveSongAnalytics(songId: string, stats: SongAnalytics): void {
  const all = readAll();
  all[songId] = stats;
  writeAll(all);
}

export function clearSongAnalytics(songId: string): void {
  const all = readAll();
  delete all[songId];
  writeAll(all);
}
