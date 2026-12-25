import React, { useMemo, useRef, useState } from 'react';
import { Paperclip, Play, Plus, Search, Trash2 } from 'lucide-react';
import { EMPTY_VIDEOS_SRC, type MediaItem } from '../types';
import { formatDuration } from '../lib/youtube';
import { MediaArtwork } from './MediaArtwork';

interface VideosViewProps {
  videos: MediaItem[];
  storedBlobIds: Set<string>;
  onPlayVideo: (video: MediaItem) => void;
  onOpenDashboard: () => void;
  onAttachOfflineFile: (item: MediaItem, file: File) => Promise<void>;
  onDeleteVideo: (item: MediaItem) => Promise<void>;
}

export const VideosView: React.FC<VideosViewProps> = ({
  videos,
  storedBlobIds,
  onPlayVideo,
  onOpenDashboard,
  onAttachOfflineFile,
  onDeleteVideo,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const pendingItemRef = useRef<MediaItem | null>(null);

  // Strictly NO mixed/folder toggle in Videos section, as explicitly requested!
  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase();
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLocaleLowerCase().includes(q) ||
        v.artist.toLocaleLowerCase().includes(q)
    );
  }, [videos, searchQuery]);

  return (
    <div className="space-y-6">
      <input
        ref={attachInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const item = pendingItemRef.current;
          if (file && item) {
            void onAttachOfflineFile(item, file);
          }
          pendingItemRef.current = null;
          e.target.value = '';
        }}
      />

      {/* Clean Videos Header — intentionally no mixed/folder toggle */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F2EE]">بەشێ ڤیدیویان</h1>
          <p className="mt-0.5 text-xs text-[#9BA3B0] tabular-nums">
            {videos.length} ڤیدیو
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDashboard}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#E5A93C] px-5 text-xs font-bold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
        >
          <Plus size={16} />
          <span>ڤیدیویا نوو</span>
        </button>
      </div>

      {videos.length === 0 ? (
        <div className="overflow-hidden rounded-3xl border border-white/8 bg-[#15181E] p-6 sm:p-8">
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
            <div className="overflow-hidden rounded-2xl">
              <img
                src={EMPTY_VIDEOS_SRC}
                alt="هێشتا هیچ ڤیدیویەک نینە"
                referrerPolicy="no-referrer"
                className="aspect-video w-full object-cover"
              />
            </div>
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#F4F2EE]">
                هێشتا چ ڤیدیو نەهاتینە هەڵگرتن
              </h2>
              <p className="text-sm leading-relaxed text-[#9BA3B0]">
                ڤیدیویێن خو یێن یوتوبی یان فایلێن MP4 یێن ئامیرێ خو لێرە هەڵبگرە دا هەمی دەمەکێ ب ڕێکوپێکی و ل دەمێ بێ خەت ژی لێبدەی.
              </p>
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#E5A93C] px-6 text-sm font-bold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
              >
                <Plus size={18} />
                <span>یەکەم ڤیدیو زێدە بکە</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="گەڕان ل ناڤێ ڤیدیویێ..."
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#15181E] pr-10 pl-4 text-sm text-[#F4F2EE] placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredVideos.map((video) => {
              const isOffline = storedBlobIds.has(video.id) || video.hasLocalBlob;
              return (
                <article
                  key={video.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/9 bg-[#11141A]/95 shadow-[0_16px_44px_-24px_rgba(0,0,0,0.9)] transition-all duration-150 hover:border-[#E8AE42]/35 hover:bg-[#161A22]"
                >
                  <button
                    type="button"
                    onClick={() => onPlayVideo(video)}
                    className="relative aspect-video w-full overflow-hidden bg-black text-right"
                    aria-label={`ڤەکرنا ڤیدیویا ${video.title}`}
                  >
                    <MediaArtwork
                      itemId={video.id}
                      src={video.thumbnailUrl}
                      alt={video.title}
                      type="video"
                      className="h-full w-full transition-transform duration-200 group-hover:scale-[1.04]"
                      iconSize={34}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080A0D]/80 via-black/15 to-transparent" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-13 w-13 items-center justify-center rounded-full border border-white/20 bg-[#0B0E13]/70 text-[#F4C364] shadow-xl backdrop-blur-md transition-transform duration-150 group-hover:scale-110 group-hover:bg-[#E8AE42] group-hover:text-[#080A0D]">
                        <Play size={22} className="fill-current" />
                      </span>
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <button
                        type="button"
                        onClick={() => onPlayVideo(video)}
                        className="line-clamp-2 text-right font-display text-sm font-bold leading-snug text-[#F4F2EE] hover:text-[#F0BA52]"
                      >
                        {video.title}
                      </button>
                      <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-[#9BA3B0]">
                        <span className="truncate">{video.artist}</span>
                        <span aria-hidden="true">·</span>
                        <span className={isOffline ? 'text-[#E5A93C]' : ''}>
                          {isOffline ? 'ئوفلاین' : 'یوتوب · ئونلاین'}
                        </span>
                        {video.durationSeconds > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatDuration(video.durationSeconds)}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-1 border-t border-white/6 pt-2.5">
                      {!isOffline && (
                        <button
                          type="button"
                          onClick={() => {
                            pendingItemRef.current = video;
                            attachInputRef.current?.click();
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#9BA3B0] transition-colors hover:bg-[#E5A93C]/15 hover:text-[#E5A93C]"
                          title="فایلا MP4 پێڤە گرێبدە بو ئوفلاین"
                        >
                          <Paperclip size={14} />
                          <span>گرێدانا MP4</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteVideo(video)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9BA3B0] transition-colors hover:bg-red-500/12 hover:text-red-400"
                        title="ژێبرن"
                        aria-label="ژێبرن"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
