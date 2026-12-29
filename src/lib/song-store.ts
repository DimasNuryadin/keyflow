import type { MidiSong } from '@/types/midi';

/**
 * Zero-dependency IndexedDB store for persisting user-uploaded MIDI & MusicXML
 * songs locally in the browser across refreshes and offline sessions.
 */

const DB_NAME = 'keyflow-songs-db';
const DB_VERSION = 1;
const STORE_NAME = 'songs';
const MAX_SAVED_SONGS = 30;

export interface SavedSongEntry {
  id: string;
  title: string;
  bpm: number;
  duration: number;
  noteCount: number;
  savedAt: number;
  song: MidiSong;
}

function openSongsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listSavedSongs(): Promise<SavedSongEntry[]> {
  const db = await openSongsDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedSongEntry[]) ?? [];
        rows.sort((a, b) => b.savedAt - a.savedAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function saveUploadedSong(song: MidiSong): Promise<void> {
  const db = await openSongsDb();
  if (!db) return;

  const entry: SavedSongEntry = {
    id: song.id,
    title: song.title,
    bpm: song.bpm,
    duration: song.duration,
    noteCount: song.notes.length,
    savedAt: Date.now(),
    song,
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(entry);

      // Keep storage bounded by pruning oldest uploads beyond MAX_SAVED_SONGS
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const rows = (getAllReq.result as SavedSongEntry[]) ?? [];
        if (rows.length > MAX_SAVED_SONGS) {
          rows.sort((a, b) => b.savedAt - a.savedAt);
          for (const stale of rows.slice(MAX_SAVED_SONGS)) {
            store.delete(stale.id);
          }
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function deleteSavedSong(id: string): Promise<void> {
  const db = await openSongsDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
