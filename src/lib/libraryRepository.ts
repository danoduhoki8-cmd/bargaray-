import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { BLUEPRINT_LIMITS, type ArtistFolder, type MediaItem } from '../types';
import { sanitizeString } from './youtube';

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = sanitizeString(user.displayName || 'بەکارهێنەر', BLUEPRINT_LIMITS.displayNameMaxLength);
    const email = sanitizeString(user.email || '', BLUEPRINT_LIMITS.emailMaxLength);
    const photoURL = sanitizeString(user.photoURL || '', BLUEPRINT_LIMITS.urlMaxLength);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserFolders(
  uid: string,
  onData: (folders: ArtistFolder[], meta: { fromCache: boolean }) => void
): () => void {
  const path = `users/${uid}/folders`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const next: ArtistFolder[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          name: String(data.name || ''),
          coverUrl: String(data.coverUrl || ''),
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      next.sort((a, b) => a.name.localeCompare(b.name, 'ku'));
      onData(next, { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      if (!navigator.onLine) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserMediaItems(
  uid: string,
  onData: (items: MediaItem[], meta: { fromCache: boolean }) => void
): () => void {
  const path = `users/${uid}/mediaItems`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const next: MediaItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          type: data.type === 'video' ? 'video' : 'audio',
          sourceType:
            data.sourceType === 'direct' || data.sourceType === 'local'
              ? data.sourceType
              : 'youtube',
          title: String(data.title || ''),
          artist: String(data.artist || ''),
          folderId: String(data.folderId || ''),
          youtubeId: String(data.youtubeId || ''),
          sourceUrl: String(data.sourceUrl || ''),
          thumbnailUrl: String(data.thumbnailUrl || ''),
          durationSeconds:
            typeof data.durationSeconds === 'number' && Number.isFinite(data.durationSeconds)
              ? data.durationSeconds
              : 0,
          fileName: String(data.fileName || ''),
          mimeType: String(data.mimeType || ''),
          hasLocalBlob: Boolean(data.hasLocalBlob),
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      next.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(next, { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      if (!navigator.onLine) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveMediaWithFolderAtomically(
  uid: string,
  item: MediaItem,
  newFolder?: ArtistFolder | null,
  updateFolderCover?: { folderId: string; coverUrl: string } | null
): Promise<void> {
  const batchPath = `users/${uid}/mediaItems/${item.id}`;
  try {
    const batch = writeBatch(db);

    if (newFolder) {
      const folderRef = doc(db, 'users', uid, 'folders', newFolder.id);
      batch.set(folderRef, {
        id: newFolder.id,
        ownerId: uid,
        name: sanitizeString(newFolder.name, BLUEPRINT_LIMITS.folderNameMaxLength),
        coverUrl: sanitizeString(newFolder.coverUrl, BLUEPRINT_LIMITS.urlMaxLength),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (updateFolderCover && updateFolderCover.coverUrl) {
      const folderRef = doc(db, 'users', uid, 'folders', updateFolderCover.folderId);
      batch.update(folderRef, {
        coverUrl: sanitizeString(updateFolderCover.coverUrl, BLUEPRINT_LIMITS.urlMaxLength),
        updatedAt: serverTimestamp(),
      });
    }

    const itemRef = doc(db, 'users', uid, 'mediaItems', item.id);
    batch.set(itemRef, {
      id: item.id,
      ownerId: uid,
      type: item.type,
      sourceType: item.sourceType,
      title: sanitizeString(item.title, BLUEPRINT_LIMITS.titleMaxLength),
      artist: sanitizeString(item.artist, BLUEPRINT_LIMITS.artistMaxLength),
      folderId: item.type === 'audio' ? item.folderId : '',
      youtubeId: sanitizeString(item.youtubeId, BLUEPRINT_LIMITS.youtubeIdMaxLength),
      sourceUrl: sanitizeString(item.sourceUrl, BLUEPRINT_LIMITS.urlMaxLength),
      thumbnailUrl: sanitizeString(item.thumbnailUrl, BLUEPRINT_LIMITS.urlMaxLength),
      durationSeconds: Math.max(0, Math.min(item.durationSeconds, BLUEPRINT_LIMITS.maxDurationSeconds)),
      fileName: sanitizeString(item.fileName, BLUEPRINT_LIMITS.fileNameMaxLength),
      mimeType: sanitizeString(item.mimeType, BLUEPRINT_LIMITS.mimeTypeMaxLength),
      hasLocalBlob: Boolean(item.hasLocalBlob),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchPath);
  }
}

export async function updateFolderNameRemote(
  uid: string,
  folderId: string,
  name: string
): Promise<void> {
  const path = `users/${uid}/folders/${folderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'folders', folderId), {
      name: sanitizeString(name, BLUEPRINT_LIMITS.folderNameMaxLength),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFolderRemote(uid: string, folderId: string): Promise<void> {
  const path = `users/${uid}/folders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'folders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateMediaLocalBlobMetaRemote(
  uid: string,
  itemId: string,
  fileName: string,
  mimeType: string,
  durationSeconds: number
): Promise<void> {
  const path = `users/${uid}/mediaItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'mediaItems', itemId), {
      fileName: sanitizeString(fileName, BLUEPRINT_LIMITS.fileNameMaxLength),
      mimeType: sanitizeString(mimeType, BLUEPRINT_LIMITS.mimeTypeMaxLength),
      hasLocalBlob: true,
      durationSeconds: Math.max(0, Math.min(durationSeconds, BLUEPRINT_LIMITS.maxDurationSeconds)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveSongToFolderRemote(
  uid: string,
  itemId: string,
  targetFolderId: string,
  targetArtistName: string,
  newFolder?: ArtistFolder | null
): Promise<void> {
  const path = `users/${uid}/mediaItems/${itemId}`;
  try {
    const batch = writeBatch(db);
    if (newFolder) {
      batch.set(doc(db, 'users', uid, 'folders', newFolder.id), {
        id: newFolder.id,
        ownerId: uid,
        name: sanitizeString(newFolder.name, BLUEPRINT_LIMITS.folderNameMaxLength),
        coverUrl: sanitizeString(newFolder.coverUrl, BLUEPRINT_LIMITS.urlMaxLength),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'users', uid, 'mediaItems', itemId), {
      folderId: targetFolderId,
      artist: sanitizeString(targetArtistName, BLUEPRINT_LIMITS.artistMaxLength),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMediaItemRemote(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/mediaItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'mediaItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncGuestLibraryToCloud(
  uid: string,
  guestFolders: ArtistFolder[],
  guestItems: MediaItem[],
  existingFolderIds: Set<string>,
  existingItemIds: Set<string>
): Promise<void> {
  const newFolders = guestFolders.filter((f) => !existingFolderIds.has(f.id));
  const newItems = guestItems.filter((i) => !existingItemIds.has(i.id));
  if (newFolders.length === 0 && newItems.length === 0) return;

  const path = `users/${uid}/mediaItems`;
  try {
    const batch = writeBatch(db);
    for (const folder of newFolders) {
      batch.set(doc(db, 'users', uid, 'folders', folder.id), {
        id: folder.id,
        ownerId: uid,
        name: sanitizeString(folder.name, BLUEPRINT_LIMITS.folderNameMaxLength),
        coverUrl: sanitizeString(folder.coverUrl, BLUEPRINT_LIMITS.urlMaxLength),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const item of newItems) {
      batch.set(doc(db, 'users', uid, 'mediaItems', item.id), {
        id: item.id,
        ownerId: uid,
        type: item.type,
        sourceType: item.sourceType,
        title: sanitizeString(item.title, BLUEPRINT_LIMITS.titleMaxLength),
        artist: sanitizeString(item.artist, BLUEPRINT_LIMITS.artistMaxLength),
        folderId: item.type === 'audio' ? item.folderId : '',
        youtubeId: sanitizeString(item.youtubeId, BLUEPRINT_LIMITS.youtubeIdMaxLength),
        sourceUrl: sanitizeString(item.sourceUrl, BLUEPRINT_LIMITS.urlMaxLength),
        thumbnailUrl: sanitizeString(item.thumbnailUrl, BLUEPRINT_LIMITS.urlMaxLength),
        durationSeconds: Math.max(0, Math.min(item.durationSeconds, BLUEPRINT_LIMITS.maxDurationSeconds)),
        fileName: sanitizeString(item.fileName, BLUEPRINT_LIMITS.fileNameMaxLength),
        mimeType: sanitizeString(item.mimeType, BLUEPRINT_LIMITS.mimeTypeMaxLength),
        hasLocalBlob: Boolean(item.hasLocalBlob),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
