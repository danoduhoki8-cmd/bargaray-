import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Folder,
  FolderPen,
  LayoutGrid,
  ListMusic,
  Paperclip,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
} from 'lucide-react';
import {
  EMPTY_SONGS_SRC,
  type ArtistFolder,
  type MediaItem,
  type SongsViewMode,
} from '../types';
import { formatDuration, shuffleArray } from '../lib/youtube';
import { MediaArtwork } from './MediaArtwork';

interface SongsViewProps {
  folders: ArtistFolder[];
  songs: MediaItem[];
  storedBlobIds: Set<string>;
  viewMode: SongsViewMode;
  selectedFolderId: string | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  onChangeViewMode: (mode: SongsViewMode) => void;
  onSelectFolder: (folderId: string | null) => void;
  onPlaySong: (song: MediaItem, queue: MediaItem[]) => void;
  onTogglePlay: () => void;
  onOpenDashboard: () => void;
  onAttachOfflineFile: (item: MediaItem, file: File) => Promise<void>;
  onRenameFolder: (folderId: string, newName: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onDeleteSong: (item: MediaItem) => Promise<void>;
}

export const SongsView: React.FC<SongsViewProps> = ({
  folders,
  songs,
  storedBlobIds,
  viewMode,
  selectedFolderId,
  currentTrackId,
  isPlaying,
  onChangeViewMode,
  onSelectFolder,
  onPlaySong,
  onTogglePlay,
  onOpenDashboard,
  onAttachOfflineFile,
  onRenameFolder,
  onDeleteFolder,
  onDeleteSong,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAttachItemRef = useRef<MediaItem | null>(null);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) || null,
    [folders, selectedFolderId]
  );

  const q = searchQuery.trim().toLocaleLowerCase();

  const filteredFolders = useMemo(() => {
    if (!q) return folders;
    return folders.filter((f) => {
      if (f.name.toLocaleLowerCase().includes(q)) return true;
      return songs.some(
        (s) => s.folderId === f.id && s.title.toLocaleLowerCase().includes(q)
      );
    });
  }, [folders, songs, q]);

  const folderSongs = useMemo(() => {
    if (!activeFolder) return [];
    const list = songs.filter((s) => s.folderId === activeFolder.id);
    if (!q) return list;
    return list.filter(
      (s) =>
        s.title.toLocaleLowerCase().includes(q) ||
        s.artist.toLocaleLowerCase().includes(q)
    );
  }, [activeFolder, songs, q]);

  const mixedSongs = useMemo(() => {
    // shuffleSeed intentionally re-shuffles the flat list
    void shuffleSeed;
    const base = q
      ? songs.filter(
          (s) =>
            s.title.toLocaleLowerCase().includes(q) ||
            s.artist.toLocaleLowerCase().includes(q)
        )
      : songs;
    return shuffleArray(base);
  }, [songs, q, shuffleSeed]);

  const handleRenameSubmit = async (e: React.FormEvent, folderId: string) => {
    e.preventDefault();
    const cleaned = editingFolderName.trim();
    if (cleaned) {
      await onRenameFolder(folderId, cleaned);
    }
    setEditingFolderId(null);
    setEditingFolderName('');
  };

  const renderSongRow = (song: MediaItem, queueForRow: MediaItem[]) => {
    const isCurrent = currentTrackId === song.id;
    const isOffline = storedBlobIds.has(song.id) || song.hasLocalBlob;

    return (
      <div
        key={song.id}
        className={`group flex items-center gap-3.5 rounded-2xl border px-3.5 py-2.5 transition-all duration-150 ${
          isCurrent
            ? 'border-[#E8AE42]/45 bg-gradient-to-l from-[#E8AE42]/12 to-[#141820]/90 shadow-[0_8px_24px_-12px_rgba(232,174,66,0.35)]'
            : 'border-white/7 bg-[#11141A]/90 hover:border-white/15 hover:bg-[#171B23]'
        }`}
      >
        {/* Artwork + Play trigger */}
        <button
          type="button"
          onClick={() => (isCurrent ? onTogglePlay() : onPlaySong(song, queueForRow))}
          className="relative h-13 w-13 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10"
          aria-label={isCurrent && isPlaying ? 'ڕاگرتن' : 'لێدان'}
        >
          <MediaArtwork
            itemId={song.id}
            src={song.thumbnailUrl}
            alt={song.title}
            type="audio"
            className="h-full w-full"
            iconSize={20}
          />
          <div
            className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isCurrent && isPlaying ? (
              <div className="flex h-4 items-end gap-[3px]">
                <span className="eq-bar h-full w-[3px] rounded-full bg-[#F4C364]" />
                <span className="eq-bar eq-bar-delay-1 h-full w-[3px] rounded-full bg-[#F4C364]" />
                <span className="eq-bar eq-bar-delay-2 h-full w-[3px] rounded-full bg-[#F4C364]" />
              </div>
            ) : (
              <Play size={18} className="fill-[#F4C364] text-[#F4C364]" />
            )}
          </div>
        </button>

        {/* Song Info */}
        <button
          type="button"
          onClick={() => (isCurrent ? onTogglePlay() : onPlaySong(song, queueForRow))}
          className="min-w-0 flex-1 text-right"
        >
          <p
            className={`truncate text-sm font-semibold ${
              isCurrent ? 'text-[#F0BA52]' : 'text-[#F4F2EE]'
            }`}
          >
            {song.title}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[#9BA3B0]">
            <span className="truncate">{song.artist}</span>
            <span aria-hidden="true">·</span>
            <span className={isOffline ? 'text-[#E5A93C]' : ''}>
              {isOffline ? 'ئوفلاین' : 'یوتوب · ئونلاین'}
            </span>
            {song.durationSeconds > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatDuration(song.durationSeconds)}</span>
              </>
            )}
          </p>
        </button>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {!isOffline && (
            <button
              type="button"
              onClick={() => {
                pendingAttachItemRef.current = song;
                attachInputRef.current?.click();
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#9BA3B0] transition-colors hover:bg-[#E5A93C]/15 hover:text-[#E5A93C]"
              title="فایلا MP3 یا ئوفلاین پێڤە گرێبدە"
              aria-label="گرێدانا فایلا ئوفلاین"
            >
              <Paperclip size={17} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteSong(song)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#9BA3B0] transition-colors hover:bg-red-500/12 hover:text-red-400"
            title="ژێبرن"
            aria-label="ژێبرن"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Hidden input for attaching offline audio file to an existing YouTube song */}
      <input
        ref={attachInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const targetItem = pendingAttachItemRef.current;
          if (file && targetItem) {
            void onAttachOfflineFile(targetItem, file);
          }
          pendingAttachItemRef.current = null;
          e.target.value = '';
        }}
      />

      {/* Songs Header with EXACT requested Separated (Folders) vs Mixed Toggle */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F2EE]">بەشێ سترانان</h1>
          <p className="mt-0.5 text-xs text-[#9BA3B0] tabular-nums">
            {songs.length} ستران · {folders.length} فولدەرێن هوزانڤانان
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Control: Separated Folders vs Mixed Songs */}
          <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-[#11141A]/90 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                onChangeViewMode('folders');
                onSelectFolder(null);
              }}
              className={`flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-all duration-150 ${
                viewMode === 'folders'
                  ? 'gold-btn text-[#080A0D]'
                  : 'text-[#9BA3B0] hover:text-[#F6F4EF]'
              }`}
            >
              <LayoutGrid size={15} />
              <span>جودا جودا</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeViewMode('mixed');
                onSelectFolder(null);
              }}
              className={`flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-all duration-150 ${
                viewMode === 'mixed'
                  ? 'gold-btn text-[#080A0D]'
                  : 'text-[#9BA3B0] hover:text-[#F6F4EF]'
              }`}
            >
              <ListMusic size={15} />
              <span>تێکەل</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenDashboard}
            className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#1C2028] px-4 text-xs font-semibold text-[#F4F2EE] border border-white/10 transition-colors hover:bg-[#252A34]"
          >
            <Plus size={16} />
            <span>سترانا نوو</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {songs.length === 0 ? (
        <div className="overflow-hidden rounded-3xl border border-white/8 bg-[#15181E] p-6 sm:p-8">
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
            <div className="overflow-hidden rounded-2xl">
              <img
                src={EMPTY_SONGS_SRC}
                alt="هێشتا هیچ سترانەک نینە"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#F4F2EE]">
                هێشتا چ ستران نەهاتینە زێدەکرن
              </h2>
              <p className="text-sm leading-relaxed text-[#9BA3B0]">
                لینکێ سترانەکا یوتوبی دابنێ یان فایلا MP3 ژ ئامیرێ خو بار بکە. ب شێوێ خوکار فولدەرەک ب ناڤێ هوزانڤانی دێ ڤەبیت و ستران دێ چیتە د ناڤ دا.
              </p>
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#E5A93C] px-6 text-sm font-bold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
              >
                <Plus size={18} />
                <span>یەکەم ستران زێدە بکە</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Search + Contextual Action Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                size={16}
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280]"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="گەڕان ل ناڤێ سترانێ یان هوزانڤانی..."
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#15181E] pr-10 pl-4 text-sm text-[#F4F2EE] placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>

            {viewMode === 'mixed' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShuffleSeed((s) => s + 1)}
                  className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-white/10 bg-[#15181E] px-4 text-xs font-semibold text-[#F4F2EE] transition-colors hover:bg-[#1C2028]"
                >
                  <Shuffle size={15} className="text-[#E5A93C]" />
                  <span>تێکەلکە ڤە</span>
                </button>
                {mixedSongs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onPlaySong(mixedSongs[0], mixedSongs)}
                    className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#E5A93C] px-4 text-xs font-bold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
                  >
                    <Play size={15} className="fill-current" />
                    <span>هەمیان لێدە</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* VIEW 1: Separated Artist / Poet Folders */}
          {viewMode === 'folders' && !activeFolder && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredFolders.map((folder) => {
                const folderTracks = songs.filter((s) => s.folderId === folder.id);
                const coverSrc = folder.coverUrl || folderTracks[0]?.thumbnailUrl || '';
                const isEditing = editingFolderId === folder.id;

                return (
                  <div
                    key={folder.id}
                    className="group relative overflow-hidden rounded-2xl border border-white/9 bg-[#11141A]/95 shadow-[0_14px_40px_-24px_rgba(0,0,0,0.9)] transition-all duration-150 hover:border-[#E8AE42]/40 hover:bg-[#171B24]"
                  >
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                    <button
                      type="button"
                      onClick={() => onSelectFolder(folder.id)}
                      className="flex w-full items-center gap-4 p-4 text-right"
                    >
                      <div className="relative h-18 w-18 shrink-0 overflow-hidden rounded-xl bg-[#1C2028]">
                        {coverSrc ? (
                          <MediaArtwork
                            itemId={folderTracks[0]?.id}
                            src={coverSrc}
                            alt={folder.name}
                            type="audio"
                            className="h-full w-full"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#E5A93C]">
                            <Folder size={28} strokeWidth={1.6} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-display text-base font-bold text-[#F4F2EE]">
                          {folder.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#9BA3B0] tabular-nums">
                          {folderTracks.length} ستران د ڤی فولدەری دا
                        </p>
                      </div>
                    </button>

                    {isEditing ? (
                      <form
                        onSubmit={(e) => handleRenameSubmit(e, folder.id)}
                        className="flex items-center gap-2 border-t border-white/6 px-4 py-2.5"
                      >
                        <input
                          type="text"
                          value={editingFolderName}
                          onChange={(e) => setEditingFolderName(e.target.value)}
                          autoFocus
                          className="min-h-[38px] flex-1 rounded-lg border border-white/10 bg-[#0C0E12] px-3 text-xs text-[#F4F2EE] focus:border-[#E5A93C] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] rounded-lg bg-[#E5A93C] px-3 text-xs font-bold text-[#0C0E12]"
                        >
                          باشە
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between border-t border-white/6 px-4 py-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (folderTracks.length > 0) {
                              onPlaySong(folderTracks[0], folderTracks);
                            } else {
                              onSelectFolder(folder.id);
                            }
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#E5A93C] hover:text-[#F0BA52]"
                        >
                          <Play size={14} className="fill-current" />
                          <span>لێدانا فولدەری</span>
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFolderId(folder.id);
                              setEditingFolderName(folder.name);
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9BA3B0] hover:bg-white/6 hover:text-[#F4F2EE]"
                            title="گوهورینا ناڤێ فولدەری"
                            aria-label="گوهورینا ناڤی"
                          >
                            <FolderPen size={15} />
                          </button>
                          {folderTracks.length === 0 && (
                            <button
                              type="button"
                              onClick={() => onDeleteFolder(folder.id)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9BA3B0] hover:bg-red-500/12 hover:text-red-400"
                              title="ژێبرنا فولدەرێ ڤاڵا"
                              aria-label="ژێبرن"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW 1B: Inside Selected Artist Folder */}
          {viewMode === 'folders' && activeFolder && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#15181E] p-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectFolder(null)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#1C2028] text-[#F4F2EE] transition-colors hover:bg-[#252A34]"
                    aria-label="زڤڕین بو فولدەران"
                  >
                    <ArrowRight size={18} />
                  </button>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F4F2EE]">
                      {activeFolder.name}
                    </h2>
                    <p className="text-xs text-[#9BA3B0] tabular-nums">
                      {folderSongs.length} ستران
                    </p>
                  </div>
                </div>

                {folderSongs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onPlaySong(folderSongs[0], folderSongs)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E5A93C] px-5 text-xs font-bold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
                  >
                    <Play size={15} className="fill-current" />
                    <span>هەمیێن ڤی هوزانڤانی لێدە</span>
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {folderSongs.length > 0 ? (
                  folderSongs.map((song) => renderSongRow(song, folderSongs))
                ) : (
                  <p className="rounded-2xl border border-white/8 bg-[#15181E] p-6 text-center text-sm text-[#9BA3B0]">
                    چ ستران د ڤی فولدەری دا نینن.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: Mixed / Flat Individual Song List */}
          {viewMode === 'mixed' && (
            <div className="space-y-2.5">
              {mixedSongs.length > 0 ? (
                mixedSongs.map((song) => renderSongRow(song, mixedSongs))
              ) : (
                <p className="rounded-2xl border border-white/8 bg-[#15181E] p-6 text-center text-sm text-[#9BA3B0]">
                  چ ئەنجام بو گەڕانا تە نەهاتنە دیتن.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
