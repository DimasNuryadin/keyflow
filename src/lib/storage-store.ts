/**
 * Minimal SSR-safe localStorage store helper compatible with `useSyncExternalStore`.
 * Supports instant updates within the same tab and cross-tab sync via `storage` events.
 */
export interface StorageStore<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  set: (value: T) => void;
}

export function createStorageStore<T>(
  key: string,
  fallback: T,
  serialize: (value: T) => string,
  deserialize: (raw: string | null) => T | null,
): StorageStore<T> {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null | undefined;
  let cachedValue: T = fallback;

  const emit = () => {
    listeners.forEach((listener) => listener());
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      const handleStorage = (event: StorageEvent) => {
        if (event.key === key) {
          cachedRaw = undefined;
          emit();
        }
      };
      window.addEventListener('storage', handleStorage);

      return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', handleStorage);
      };
    },
    getSnapshot() {
      const raw = window.localStorage.getItem(key);
      if (raw === cachedRaw) {
        return cachedValue;
      }
      cachedRaw = raw;
      cachedValue = deserialize(raw) ?? fallback;
      return cachedValue;
    },
    getServerSnapshot() {
      return fallback;
    },
    set(value) {
      const raw = serialize(value);
      window.localStorage.setItem(key, raw);
      cachedRaw = raw;
      cachedValue = value;
      emit();
    },
  };
}
