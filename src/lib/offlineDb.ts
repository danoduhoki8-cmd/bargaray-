import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ArtistFolder, MediaItem } from '../types';
import { apiUrl } from './api';

interface StoredBlobRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  savedAt: number;
}

interface StoredThumbRecord {
  id: string;
  blob: Blob;
  savedAt: number;
}

interface DengRangDB extends DBSchema {
  mediaBlobs: {
    key: string;
    value: StoredBlobRecord;
  };
  thumbnails: {
    key: string;
    value: StoredThumbRecord;
  };
}

const DB_NAME = 'dengrang-offline-media-v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<DengRangDB>> | null = null;

function getOfflineDb() {
  if (!dbPromise) {
    dbPromise = openDB<DengRangDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('mediaBlobs')) {
          db.createObjectStore('mediaBlobs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('thumbnails')) {
          db.createObjectStore('thumbnails', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveMediaBlob(
  id: string,
  blob: Blob,
  fileName: string,
  mimeType: string
): Promise<void> {
  const db = await getOfflineDb();
  await db.put('mediaBlobs', {
    id,
    blob,
    fileName,
    mimeType,
    savedAt: Date.now(),
  });
}

export async function getMediaBlob(id: string): Promise<StoredBlobRecord | undefined> {
  try {
    const db = await getOfflineDb();
    return await db.get('mediaBlobs', id);
  } catch {
    return undefined;
  }
}

export async function deleteMediaBlob(id: string): Promise<void> {
  try {
    const db = await getOfflineDb();
    await db.delete('mediaBlobs', id);
  } catch {
    // Ignore storage cleanup error
  }
}

export async function listStoredBlobIds(): Promise<Set<string>> {
  try {
    const db = await getOfflineDb();
    const keys = await db.getAllKeys('mediaBlobs');
    return new Set(keys.map(String));
  } catch {
    return new Set();
  }
}

export async function saveThumbnailBlob(id: string, blob: Blob): Promise<void> {
  try {
    const db = await getOfflineDb();
    await db.put('thumbnails', {
      id,
      blob,
      savedAt: Date.now(),
    });
  } catch {
    // Ignore quota/storage error
  }
}

export async function getThumbnailBlob(id: string): Promise<Blob | undefined> {
  try {
    const db = await getOfflineDb();
    const record = await db.get('thumbnails', id);
    return record?.blob;
  } catch {
    return undefined;
  }
}

export async function deleteThumbnailBlob(id: string): Promise<void> {
  try {
    const db = await getOfflineDb();
    await db.delete('thumbnails', id);
  } catch {
    // Ignore
  }
}

export async function cacheYouTubeThumbnail(itemId: string, youtubeId: string): Promise<void> {
  if (!youtubeId || !navigator.onLine) return;
  try {
    const res = await fetch(apiUrl(`/api/media/thumbnail?id=${encodeURIComponent(youtubeId)}`));
    if (!res.ok) return;
    const blob = await res.blob();
    if (blob.size > 0 && blob.type.startsWith('image/')) {
      await saveThumbnailBlob(itemId, blob);
    }
  } catch {
    // Offline or unavailable thumbnail cache is non-fatal
  }
}

// Local metadata backup per user (or "guest") so the app opens seamlessly when offline
const STORAGE_KEY_PREFIX = 'dengrang_library_v1_';

export interface LocalLibrarySnapshot {
  folders: ArtistFolder[];
  items: MediaItem[];
  updatedAt: number;
}

export function loadLocalLibrary(scopeKey: string): LocalLibrarySnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFIX + scopeKey);
    if (!raw) return { folders: [], items: [], updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<LocalLibrarySnapshot>;
    return {
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      items: Array.isArray(parsed.items) ? parsed.items : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { folders: [], items: [], updatedAt: 0 };
  }
}

export function saveLocalLibrary(
  scopeKey: string,
  folders: ArtistFolder[],
  items: MediaItem[]
): void {
  try {
    const payload: LocalLibrarySnapshot = {
      folders,
      items,
      updatedAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEY_PREFIX + scopeKey, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}
