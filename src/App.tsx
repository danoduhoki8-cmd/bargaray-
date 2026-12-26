import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Copy,
  Home,
  LogIn,
  LogOut,
  Music,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import {
  auth,
  firebaseOAuthClientId,
  signInWithGoogle,
  signInWithGoogleIdToken,
  signOutAccount,
} from './lib/firebase';
import {
  deleteFolderRemote,
  deleteMediaItemRemote,
  saveMediaWithFolderAtomically,
  subscribeUserFolders,
  subscribeUserMediaItems,
  syncGuestLibraryToCloud,
  updateFolderNameRemote,
  updateMediaLocalBlobMetaRemote,
  upsertUserProfile,
} from './lib/libraryRepository';
import {
  cacheYouTubeThumbnail,
  deleteMediaBlob,
  deleteThumbnailBlob,
  listStoredBlobIds,
  loadLocalLibrary,
  saveLocalLibrary,
  saveMediaBlob,
  saveThumbnailBlob,
} from './lib/offlineDb';
import {
  extractVideoPoster,
  makeSafeId,
  normalizeFolderKey,
  readMediaDuration,
} from './lib/youtube';
import { downloadDirectMediaBlob, isNativePlatform } from './lib/youtubeClient';
import { nativeGoogleSignIn, nativeGoogleSignOut } from './lib/nativeBridge';
import {
  type AppTab,
  type ArtistFolder,
  type MediaItem,
  type MediaType,
  type SongsViewMode,
} from './types';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useMediaPlayer } from './hooks/useMediaPlayer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  DownloadDashboardSheet,
  type SaveMediaPayload,
} from './components/DownloadDashboardSheet';
import { HomeView } from './components/HomeView';
import { SongsView } from './components/SongsView';
import { VideosView } from './components/VideosView';
import { MiniPlayer } from './components/MiniPlayer';
import { VideoTheaterModal } from './components/VideoTheaterModal';
import { InAppYouTubeBrowser } from './components/InAppYouTubeBrowser';

function DengURengApp() {
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [songsViewMode, setSongsViewMode] = useState<SongsViewMode>('folders');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const [folders, setFolders] = useState<ArtistFolder[]>(() => loadLocalLibrary('guest').folders);
  const [items, setItems] = useState<MediaItem[]>(() => loadLocalLibrary('guest').items);
  const [storedBlobIds, setStoredBlobIds] = useState<Set<string>>(new Set());

  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [dashboardInitialUrl, setDashboardInitialUrl] = useState('');
  const [dashboardInitialType, setDashboardInitialType] = useState<MediaType>('audio');
  const [dashboardInitialFile, setDashboardInitialFile] = useState<File | null>(null);

  const [activeVideoModal, setActiveVideoModal] = useState<MediaItem | null>(null);
  const [ytBrowserOpen, setYtBrowserOpen] = useState(false);
  const [ytBrowserQuery, setYtBrowserQuery] = useState('سترانێن کوردی بادینی');
  const [toast, setToast] = useState<string | null>(null);
  const [googleSetupInfo, setGoogleSetupInfo] = useState<{
    packageName: string;
    sha1: string;
    statusCode?: string | number;
  } | null>(null);

  const syncedGuestUidRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshStoredBlobIds = useCallback(async () => {
    const ids = await listStoredBlobIds();
    setStoredBlobIds(ids);
  }, []);

  useEffect(() => {
    void refreshStoredBlobIds();
  }, [refreshStoredBlobIds]);

  const player = useMediaPlayer(storedBlobIds, isOnline);

  // Track Firebase Google Auth session (do NOT re-subscribe on isOnline toggle!)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        const cached = loadLocalLibrary(nextUser.uid);
        if (cached.items.length > 0 || cached.folders.length > 0) {
          setFolders(cached.folders);
          setItems(cached.items);
        }
        if (navigator.onLine) {
          void upsertUserProfile(nextUser).catch(() => undefined);
        }
      } else {
        const guest = loadLocalLibrary('guest');
        setFolders(guest.folders);
        setItems(guest.items);
        syncedGuestUidRef.current = null;
      }
    });
    return unsub;
  }, []);

  // Live Firestore sync strictly gated on authReady && user
  useEffect(() => {
    if (!authReady || !user) return;

    const cached = loadLocalLibrary(user.uid);
    let latestFolders: ArtistFolder[] = cached.folders;
    let latestItems: MediaItem[] = cached.items;
    let foldersLoaded = false;
    let itemsLoaded = false;

    const tryMergeGuest = () => {
      if (!foldersLoaded || !itemsLoaded || !navigator.onLine) return;
      if (syncedGuestUidRef.current === user.uid) return;
      syncedGuestUidRef.current = user.uid;

      const guest = loadLocalLibrary('guest');
      if (guest.folders.length === 0 && guest.items.length === 0) return;

      const existingFolderIds = new Set(latestFolders.map((f) => f.id));
      const existingItemIds = new Set(latestItems.map((i) => i.id));
      void syncGuestLibraryToCloud(
        user.uid,
        guest.folders,
        guest.items,
        existingFolderIds,
        existingItemIds
      )
        .then(() => {
          saveLocalLibrary('guest', [], []);
          showToast('هەمی ستران و فولدەرێن تە ب ئیمێلێ گوگڵ ڤە هاتنە گرێدان.');
        })
        .catch(() => undefined);
    };

    const unsubFolders = subscribeUserFolders(user.uid, (nextFolders, meta) => {
      // Never wipe a non-empty local backup with an empty offline cache snapshot
      if (meta.fromCache && !navigator.onLine && nextFolders.length === 0 && latestFolders.length > 0) {
        setFolders(latestFolders);
        return;
      }
      latestFolders = nextFolders;
      foldersLoaded = !meta.fromCache;
      setFolders(nextFolders);
      saveLocalLibrary(user.uid, nextFolders, latestItems);
      tryMergeGuest();
    });

    const unsubItems = subscribeUserMediaItems(user.uid, (nextItems, meta) => {
      // Never wipe a non-empty local backup with an empty offline cache snapshot
      if (meta.fromCache && !navigator.onLine && nextItems.length === 0 && latestItems.length > 0) {
        setItems(latestItems);
        return;
      }
      latestItems = nextItems;
      itemsLoaded = !meta.fromCache;
      setItems(nextItems);
      saveLocalLibrary(user.uid, latestFolders, nextItems);
      tryMergeGuest();
    });

    return () => {
      unsubFolders();
      unsubItems();
    };
  }, [authReady, user, showToast]);

  // Keep local offline snapshot persisted for both guest and signed-in accounts
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      saveLocalLibrary('guest', folders, items);
      return;
    }
    if (folders.length > 0 || items.length > 0) {
      saveLocalLibrary(user.uid, folders, items);
    }
  }, [authReady, user, folders, items]);

  const songs = useMemo(() => items.filter((i) => i.type === 'audio'), [items]);
  const videos = useMemo(() => items.filter((i) => i.type === 'video'), [items]);

  const handleOpenDashboard = useCallback(
    (opts?: { url?: string; type?: MediaType; file?: File | null }) => {
      setDashboardInitialUrl(opts?.url || '');
      setDashboardInitialType(opts?.type || (activeTab === 'videos' ? 'video' : 'audio'));
      setDashboardInitialFile(opts?.file || null);
      setDashboardOpen(true);
    },
    [activeTab]
  );

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      if (isNativePlatform()) {
        const res = await nativeGoogleSignIn(firebaseOAuthClientId);
        if (res.ok && res.idToken) {
          await signInWithGoogleIdToken(res.idToken);
          showToast('چوونە ژوور ب گوگڵ سەرکەفتی بوو.');
          return;
        }
        // User canceled picker (status 12501)
        if (String(res.statusCode) === '12501') {
          return;
        }
        // DEVELOPER_ERROR (10) or NO_ID_TOKEN means SHA-1 needs to be added in Firebase Console
        if (String(res.statusCode) === '10' || String(res.statusCode) === 'NO_ID_TOKEN') {
          setGoogleSetupInfo({
            packageName: res.packageName || 'com.bargaray.app',
            sha1: res.sha1 || '',
            statusCode: res.statusCode,
          });
          return;
        }
        showToast('چوونە ژوور ب گوگڵ سەرکەفتی نەبوو، دوبارە هەوڵ بدە.');
        return;
      }

      await signInWithGoogle();
      showToast('چوونە ژوور ب گوگڵ سەرکەفتی بوو.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        showToast('پەنجەرا گوگڵ هاتە گرتن. ڕێکێ بدە popup د براوزەری دا.');
      } else if (code === 'auth/unauthorized-domain') {
        showToast('ئەڤ ناڤونیشانە د Firebase دا ڕێک پێ نەهاتیە دان.');
      } else {
        showToast('چوونە ژوور نەهاتە تەمامکرن، دوبارە هەوڵ بدە.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setShowAccountMenu(false);
    setAuthBusy(true);
    try {
      if (isNativePlatform()) {
        await nativeGoogleSignOut(firebaseOAuthClientId);
      }
      await signOutAccount();
      setSelectedFolderId(null);
      showToast('هاتیە دەرکەفتن. هەمی تشتێن تە د ئیمێلێ تە دا پاراستینە.');
    } catch {
      showToast('دەرکەفتن سەرکەفتی نەبوو.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenYouTubeBrowser = useCallback((query?: string) => {
    setYtBrowserQuery(query?.trim() || 'سترانێن کوردی بادینی');
    setYtBrowserOpen(true);
  }, []);

  const handleSaveMedia = async (payload: SaveMediaPayload, autoNavigate = true) => {
    const ownerId = user?.uid || 'guest';
    const now = Date.now();
    const itemId = makeSafeId(payload.type === 'audio' ? 'song' : 'vid');

    let targetFolder: ArtistFolder | null = null;
    let newFolderToCreate: ArtistFolder | null = null;
    let folderId = '';

    // Automatically create or reuse artist/poet folder strictly for Songs
    if (payload.type === 'audio') {
      const normalized = normalizeFolderKey(payload.folderName);
      const existing = folders.find((f) => normalizeFolderKey(f.name) === normalized);
      if (existing) {
        targetFolder = existing;
        folderId = existing.id;
      } else {
        const created: ArtistFolder = {
          id: makeSafeId('fld'),
          ownerId,
          name: payload.folderName,
          coverUrl: payload.thumbnailUrl,
          createdAtMs: now,
          updatedAtMs: now,
        };
        targetFolder = created;
        newFolderToCreate = created;
        folderId = created.id;
      }
    }

    // Store real local offline file blob into IndexedDB if provided
    let hasLocalBlob = false;
    let fileName = '';
    let mimeType = '';
    if (payload.file) {
      await saveMediaBlob(itemId, payload.file, payload.file.name, payload.file.type || 'application/octet-stream');
      hasLocalBlob = true;
      fileName = payload.file.name;
      mimeType = payload.file.type || '';
      if (payload.type === 'video') {
        const poster = await extractVideoPoster(payload.file);
        if (poster) {
          await saveThumbnailBlob(itemId, poster);
        }
      }
      await refreshStoredBlobIds();
    } else if (payload.sourceType === 'direct' && payload.sourceUrl && isOnline) {
      // Download real MP3/MP4 file into IndexedDB for 100% offline & lock-screen playback
      try {
        const fallbackMime = payload.type === 'video' ? 'video/mp4' : 'audio/mpeg';
        const blob = await downloadDirectMediaBlob(payload.sourceUrl, fallbackMime);
        if (blob) {
          const derivedName = payload.title + (payload.type === 'video' ? '.mp4' : '.mp3');
          await saveMediaBlob(itemId, blob, derivedName, blob.type || fallbackMime);
          hasLocalBlob = true;
          fileName = derivedName;
          mimeType = blob.type || fallbackMime;
          await refreshStoredBlobIds();
        }
      } catch {
        // Direct link still saves for online playback
      }
    } else if (payload.youtubeId) {
      // Cache thumbnail offline in IndexedDB
      void cacheYouTubeThumbnail(itemId, payload.youtubeId);
    }

    const newItem: MediaItem = {
      id: itemId,
      ownerId,
      type: payload.type,
      sourceType: payload.sourceType,
      title: payload.title,
      artist: payload.artist,
      folderId,
      youtubeId: payload.youtubeId,
      sourceUrl: payload.sourceUrl,
      thumbnailUrl: payload.thumbnailUrl,
      durationSeconds: payload.durationSeconds,
      fileName,
      mimeType,
      hasLocalBlob,
      createdAtMs: now,
      updatedAtMs: now,
    };

    // Optimistically update UI & local backup immediately so offline saves never vanish
    const nextFolders = newFolderToCreate
      ? [...folders, newFolderToCreate].sort((a, b) => a.name.localeCompare(b.name, 'ku'))
      : folders;
    const nextItems = [newItem, ...items];
    if (newFolderToCreate) {
      setFolders(nextFolders);
    }
    setItems(nextItems);
    saveLocalLibrary(ownerId, nextFolders, nextItems);

    if (user) {
      const updateCover =
        targetFolder && !newFolderToCreate && !targetFolder.coverUrl && payload.thumbnailUrl
          ? { folderId: targetFolder.id, coverUrl: payload.thumbnailUrl }
          : null;
      if (navigator.onLine) {
        await saveMediaWithFolderAtomically(user.uid, newItem, newFolderToCreate, updateCover);
      } else {
        void saveMediaWithFolderAtomically(user.uid, newItem, newFolderToCreate, updateCover).catch(() => undefined);
      }
    }

    if (payload.type === 'audio') {
      showToast(
        hasLocalBlob
          ? `ستران وەک MP3 د «${payload.folderName}» دا هاتە دانلودکرن (ئوفلاین).`
          : `لینکێ سترانێ د فولدەرێ «${payload.folderName}» دا هاتە هەڵگرتن.`
      );
      if (autoNavigate) {
        setActiveTab('songs');
        setSongsViewMode('folders');
        setSelectedFolderId(folderId);
      }
    } else {
      showToast('ڤیدیو ب سەرکەفتی هاتە هەڵگرتن.');
      if (autoNavigate) {
        setActiveTab('videos');
      }
    }
  };

  const handleAttachOfflineFile = async (item: MediaItem, file: File) => {
    const dur = await readMediaDuration(file);
    const mime = file.type || (item.type === 'video' ? 'video/mp4' : 'audio/mpeg');
    await saveMediaBlob(item.id, file, file.name, mime);
    if (item.type === 'video') {
      const poster = await extractVideoPoster(file);
      if (poster) await saveThumbnailBlob(item.id, poster);
    }
    await refreshStoredBlobIds();

    const nextItems = items.map((entry) =>
      entry.id === item.id
        ? {
            ...entry,
            fileName: file.name,
            mimeType: mime,
            hasLocalBlob: true,
            durationSeconds: dur || entry.durationSeconds,
            updatedAtMs: Date.now(),
          }
        : entry
    );
    setItems(nextItems);
    saveLocalLibrary(user?.uid || 'guest', folders, nextItems);

    if (user) {
      if (navigator.onLine) {
        await updateMediaLocalBlobMetaRemote(
          user.uid,
          item.id,
          file.name,
          mime,
          dur || item.durationSeconds
        );
      } else {
        void updateMediaLocalBlobMetaRemote(
          user.uid,
          item.id,
          file.name,
          mime,
          dur || item.durationSeconds
        ).catch(() => undefined);
      }
    }

    showToast('فایل هاتە گرێدان! نوکە د دەمێ بێ خەت ژی کار دکەت.');
  };

  const handleRenameFolder = async (folderId: string, newName: string) => {
    const nextFolders = folders
      .map((f) => (f.id === folderId ? { ...f, name: newName, updatedAtMs: Date.now() } : f))
      .sort((a, b) => a.name.localeCompare(b.name, 'ku'));
    setFolders(nextFolders);
    saveLocalLibrary(user?.uid || 'guest', nextFolders, items);
    if (user) {
      if (navigator.onLine) {
        await updateFolderNameRemote(user.uid, folderId, newName);
      } else {
        void updateFolderNameRemote(user.uid, folderId, newName).catch(() => undefined);
      }
    }
    showToast('ناڤێ فولدەری هاتە گوهورین.');
  };

  const handleDeleteFolder = async (folderId: string) => {
    const nextFolders = folders.filter((f) => f.id !== folderId);
    setFolders(nextFolders);
    saveLocalLibrary(user?.uid || 'guest', nextFolders, items);
    if (user) {
      if (navigator.onLine) {
        await deleteFolderRemote(user.uid, folderId);
      } else {
        void deleteFolderRemote(user.uid, folderId).catch(() => undefined);
      }
    }
    if (selectedFolderId === folderId) setSelectedFolderId(null);
    showToast('فولدەر هاتە ژێبرن.');
  };

  const handleDeleteMedia = async (item: MediaItem) => {
    await deleteMediaBlob(item.id);
    await deleteThumbnailBlob(item.id);
    await refreshStoredBlobIds();

    if (player.currentTrack?.id === item.id) {
      player.clearPlayer();
    }
    if (activeVideoModal?.id === item.id) {
      setActiveVideoModal(null);
    }

    const nextItems = items.filter((entry) => entry.id !== item.id);
    setItems(nextItems);
    saveLocalLibrary(user?.uid || 'guest', folders, nextItems);

    if (user) {
      if (navigator.onLine) {
        await deleteMediaItemRemote(user.uid, item.id);
      } else {
        void deleteMediaItemRemote(user.uid, item.id).catch(() => undefined);
      }
    }
    showToast(item.type === 'audio' ? 'ستران هاتە ژێبرن.' : 'ڤیدیو هاتە ژێبرن.');
  };

  const hasMiniPlayer = Boolean(player.currentTrack);

  return (
    <div className="min-h-screen bg-[#0C0E12] text-[#F4F2EE]" dir="rtl">
      {/* Persistent root <audio> element so background & cross-tab playback NEVER stops */}
      <audio ref={player.audioRef} preload="metadata" className="hidden" />

      {/* Ultra-clean Floating Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/6 bg-[#080A0D]/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-end gap-4 px-4 md:px-8">
          {/* Actions: PWA Install + Google Sign-In / Account Menu */}
          <div className="flex shrink-0 items-center gap-2.5">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#F0BA52]">
                <WifiOff size={14} />
                <span className="hidden sm:inline">بێ خەت</span>
              </span>
            )}

            <PWAInstallButton />

            {!authReady ? null : user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowAccountMenu((v) => !v)}
                  className="flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#15181E] p-1 pl-3 transition-colors hover:bg-[#1C2028]"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Google'}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 rounded-lg object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E5A93C] text-xs font-bold text-[#0C0E12]">
                      {(user.displayName || user.email || 'U')[0]}
                    </span>
                  )}
                  <span className="hidden max-w-[110px] truncate text-xs font-medium text-[#F4F2EE] sm:inline">
                    {user.displayName || 'هەژمار'}
                  </span>
                </button>

                {showAccountMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowAccountMenu(false)}
                    />
                    <div className="absolute left-0 top-full z-50 mt-2 w-64 rounded-2xl border border-white/10 bg-[#15181E] p-3 shadow-2xl">
                      <div className="border-b border-white/8 px-2 pb-3">
                        <p className="truncate text-sm font-semibold text-[#F4F2EE]">
                          {user.displayName || 'بەکارهێنەر'}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#9BA3B0]" dir="ltr">
                          {user.email}
                        </p>
                        <p className="mt-2 text-[11px] leading-relaxed text-[#E5A93C]">
                          ستران، ڤیدیو و فولدەرێن تە ب گوگڵ پاراستینە و ناچن.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        disabled={authBusy}
                        className="mt-2 flex min-h-[42px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/10"
                      >
                        <LogOut size={16} />
                        <span>دەرکەفتن ژ هەژماری</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="gold-btn inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs font-bold text-[#080A0D] transition-transform active:scale-[0.97] disabled:opacity-50"
              >
                <LogIn size={15} />
                <span>چوونە ژوور</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main
        className={`mx-auto max-w-7xl px-4 pt-6 md:px-8 ${
          hasMiniPlayer ? 'pb-40' : 'pb-28'
        }`}
      >
        {activeTab === 'home' && (
          <HomeView
            folders={folders}
            items={items}
            userDisplayName={user?.displayName || null}
            onOpenYouTubeBrowser={handleOpenYouTubeBrowser}
            onOpenDashboard={handleOpenDashboard}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'songs' && (
          <SongsView
            folders={folders}
            songs={songs}
            storedBlobIds={storedBlobIds}
            viewMode={songsViewMode}
            selectedFolderId={selectedFolderId}
            currentTrackId={player.currentTrack?.id || null}
            isPlaying={player.isPlaying}
            onChangeViewMode={setSongsViewMode}
            onSelectFolder={setSelectedFolderId}
            onPlaySong={player.playTrack}
            onTogglePlay={player.togglePlay}
            onOpenDashboard={() => handleOpenDashboard({ type: 'audio' })}
            onAttachOfflineFile={handleAttachOfflineFile}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onDeleteSong={handleDeleteMedia}
          />
        )}

        {activeTab === 'videos' && (
          <VideosView
            videos={videos}
            storedBlobIds={storedBlobIds}
            onPlayVideo={(vid) => {
              if (player.isPlaying) player.togglePlay();
              setActiveVideoModal(vid);
            }}
            onOpenDashboard={() => handleOpenDashboard({ type: 'video' })}
            onAttachOfflineFile={handleAttachOfflineFile}
            onDeleteVideo={handleDeleteMedia}
          />
        )}
      </main>

      {/* Persistent Background Audio Mini-Player */}
      <MiniPlayer
        currentTrack={player.currentTrack}
        isPlaying={player.isPlaying}
        currentTime={player.currentTime}
        duration={player.duration}
        volume={player.volume}
        repeatMode={player.repeatMode}
        isShuffleOn={player.isShuffleOn}
        playbackMode={player.playbackMode}
        playbackNotice={player.playbackNotice}
        isOfflineReady={
          player.currentTrack
            ? storedBlobIds.has(player.currentTrack.id) || player.currentTrack.hasLocalBlob
            : false
        }
        onTogglePlay={player.togglePlay}
        onNext={player.playNext}
        onPrevious={player.playPrevious}
        onSeek={player.seek}
        onVolumeChange={player.updateVolume}
        onCycleRepeat={player.cycleRepeat}
        onToggleShuffle={player.toggleShuffle}
        onAttachOfflineFile={handleAttachOfflineFile}
        onClose={player.clearPlayer}
      />

      {/* Elevated Glass Footer Navigation */}
      <nav
        aria-label="گەڕانا سەرەکی"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#0B0E13]/88 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-3 items-center px-3">
          {([
            { id: 'home' as const, label: 'دەستپێک', icon: Home },
            { id: 'songs' as const, label: 'ستران', icon: Music },
            { id: 'videos' as const, label: 'ڤیدیو', icon: Video },
          ]).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative mx-auto flex min-h-[48px] w-full max-w-[116px] flex-col items-center justify-center gap-1 rounded-2xl transition-all duration-150 active:scale-[0.96] ${
                  active
                    ? 'bg-[#E8AE42]/12 text-[#F4C364]'
                    : 'text-[#8C95A4] hover:text-[#F6F4EF]'
                }`}
              >
                {active && (
                  <span className="absolute -top-1.5 h-[2.5px] w-7 rounded-full bg-[#E8AE42]" />
                )}
                <Icon size={20} strokeWidth={active ? 2.2 : 1.7} />
                <span className="text-[11px] font-semibold">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Download & Import Dashboard Sheet */}
      <DownloadDashboardSheet
        open={dashboardOpen}
        initialUrl={dashboardInitialUrl}
        initialType={dashboardInitialType}
        initialFile={dashboardInitialFile}
        folders={folders}
        onClose={() => setDashboardOpen(false)}
        onSave={(payload) => handleSaveMedia(payload, true)}
        onOpenYouTubeBrowser={() => handleOpenYouTubeBrowser()}
      />

      {/* Built-in Tarab-Style YouTube Website Browser */}
      <InAppYouTubeBrowser
        open={ytBrowserOpen}
        initialQuery={ytBrowserQuery}
        folders={folders}
        onClose={() => setYtBrowserOpen(false)}
        onSaveMedia={(payload) => handleSaveMedia(payload, false)}
        onGoToLibrary={(type) => {
          setActiveTab(type === 'audio' ? 'songs' : 'videos');
          if (type === 'audio') {
            setSongsViewMode('folders');
            setSelectedFolderId(null);
          }
        }}
      />

      {/* Video Player Theater Modal */}
      <VideoTheaterModal
        video={activeVideoModal}
        storedBlobIds={storedBlobIds}
        isOnline={isOnline}
        onClose={() => setActiveVideoModal(null)}
      />

      {/* Native Google Sign-In SHA-1 Setup Modal */}
      {googleSetupInfo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          dir="rtl"
          onClick={() => setGoogleSetupInfo(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E5A93C]/30 bg-[#12161D] p-5 text-[#F4F2EE] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#F4C364]">
                گرێدانا چوونا ژوور ب گوگڵ
              </h2>
              <button
                type="button"
                onClick={() => setGoogleSetupInfo(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9BA3B0] hover:bg-white/10 hover:text-white"
                aria-label="گرتن"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-[#C7CCD6]">
              دا چوونا ژوور ب گوگڵ دناڤ APK دا کار بکەت، ڤی ئەپی د <strong>Firebase Console</strong> دا (بەشێ Android) زێدە بکە و ئەڤ زانیارییانە بکاربینە:
            </p>

            <div className="space-y-3 text-left" dir="ltr">
              <div className="rounded-xl border border-white/10 bg-[#0A0D12] p-3">
                <div className="mb-1 text-[11px] font-medium text-[#8C95A4]">Package name</div>
                <div className="flex items-center justify-between gap-2">
                  <code className="truncate text-xs text-[#F4F2EE]">{googleSetupInfo.packageName}</code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(googleSetupInfo.packageName).catch(() => undefined);
                      showToast('هاتە کۆپیکرن.');
                    }}
                    className="shrink-0 rounded-lg bg-white/10 p-1.5 text-[#F4C364] hover:bg-white/20"
                    aria-label="Copy package name"
                  >
                    <Copy size={14} />
                  </button>
                </div>
              </div>

              {googleSetupInfo.sha1 && (
                <div className="rounded-xl border border-white/10 bg-[#0A0D12] p-3">
                  <div className="mb-1 text-[11px] font-medium text-[#8C95A4]">SHA-1 fingerprint</div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="break-all text-[11px] text-[#F4F2EE]">{googleSetupInfo.sha1}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(googleSetupInfo.sha1).catch(() => undefined);
                        showToast('SHA-1 هاتە کۆپیکرن.');
                      }}
                      className="shrink-0 rounded-lg bg-white/10 p-1.5 text-[#F4C364] hover:bg-white/20"
                      aria-label="Copy SHA-1"
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setGoogleSetupInfo(null)}
              className="mt-5 w-full rounded-xl bg-[#E5A93C] py-2.5 text-sm font-bold text-[#080A0D] hover:bg-[#F0BA52]"
            >
              تێگەهشتم
            </button>
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          className={`fixed left-1/2 z-50 w-max max-w-[92vw] -translate-x-1/2 rounded-xl border border-[#E5A93C]/35 bg-[#1C2028] px-4 py-2.5 text-center text-xs leading-relaxed font-semibold text-[#F4F2EE] shadow-2xl ${
            hasMiniPlayer ? 'bottom-36' : 'bottom-20'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DengURengApp />
    </ErrorBoundary>
  );
}
