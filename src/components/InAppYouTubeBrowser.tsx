import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  Clock,
  Download,
  FolderPlus,
  Loader2,
  Music,
  Paperclip,
  Play,
  RefreshCw,
  Search,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  type ArtistFolder,
  type MediaType,
  type YouTubeSearchVideo,
} from '../types';
import { apiUrl } from '../lib/api';
import { extractYouTubeId } from '../lib/youtube';
import type { SaveMediaPayload } from './DownloadDashboardSheet';
import { MediaArtwork } from './MediaArtwork';

const CATEGORY_CHIPS = [
  { label: 'سترانێن بادینی', query: 'سترانێن کوردی بادینی' },
  { label: 'کوردی نوو', query: 'new kurdish songs' },
  { label: 'داهێنان و دیوان', query: 'شعر و گورانی کوردی بادینی' },
  { label: 'هەڵپەڕکێ', query: 'kurdish halparke' },
  { label: 'عەرەبی', query: 'اغاني عربية' },
  { label: 'تورکی', query: 'turkce sarkilar' },
];

interface InAppYouTubeBrowserProps {
  open: boolean;
  initialQuery?: string;
  folders: ArtistFolder[];
  onClose: () => void;
  onSaveMedia: (payload: SaveMediaPayload) => Promise<void>;
  onGoToLibrary: (type: MediaType) => void;
}

export const InAppYouTubeBrowser: React.FC<InAppYouTubeBrowserProps> = ({
  open,
  initialQuery = 'سترانێن کوردی بادینی',
  folders,
  onClose,
  onSaveMedia,
  onGoToLibrary,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [sortByDate, setSortByDate] = useState(true);
  const [results, setResults] = useState<YouTubeSearchVideo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Active video opened inside the built-in YouTube website viewer
  const [activeVideo, setActiveVideo] = useState<YouTubeSearchVideo | null>(null);

  // Tarab-style instant prompt state when entering a video
  const [promptVisible, setPromptVisible] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [artistName, setArtistName] = useState('');
  const [showFolderEditor, setShowFolderEditor] = useState(false);
  const [savingType, setSavingType] = useState<MediaType | null>(null);
  const [savedNotice, setSavedNotice] = useState<{ type: MediaType; folder: string } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const performSearch = useCallback(
    async (queryText: string, options?: { latest?: boolean; refresh?: boolean }) => {
      const cleaned = queryText.trim() || 'سترانێن کوردی بادینی';
      const useLatest = options?.latest ?? sortByDate;
      setActiveQuery(cleaned);
      setSearchError(null);
      setIsLoading(true);
      try {
        const params = new URLSearchParams({ q: cleaned });
        if (useLatest) params.set('sort', 'date');
        if (options?.refresh) params.set('refresh', '1');
        const res = await fetch(apiUrl(`/api/youtube/search?${params.toString()}`));
        const data = (await res.json()) as { items?: YouTubeSearchVideo[]; error?: string };
        if (!res.ok) {
          setSearchError(data.error || 'ئەنجام نەهاتنە دیتن، دوبارە هەوڵ بدە.');
          setResults([]);
        } else {
          setResults(Array.isArray(data.items) ? data.items : []);
        }
      } catch {
        setSearchError('پەیوەندی ب یوتوبی نەهاتە کرن. دڵنیابە خەتێ تە هەیە.');
        setResults([]);
      } finally {
        setIsLoading(false);
      }
    },
    [sortByDate]
  );

  // Load YouTube feed right when the built-in website opens
  useEffect(() => {
    if (!open) return;
    setSavedNotice(null);
    setSaveError(null);
    const ytId = extractYouTubeId(initialQuery);
    if (ytId) {
      void openVideoByUrl(initialQuery);
    } else {
      void performSearch(initialQuery || 'سترانێن کوردی بادینی');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const selectVideoToWatch = useCallback((video: YouTubeSearchVideo) => {
    setActiveVideo(video);
    setArtistName(video.artist);
    setFolderName(video.artist);
    setSavedNotice(null);
    setSaveError(null);
    setShowFolderEditor(false);
    // Immediately pop up Tarab-style download prompt!
    setPromptVisible(true);
  }, []);

  const openVideoByUrl = useCallback(
    async (rawUrl: string) => {
      const ytId = extractYouTubeId(rawUrl);
      if (!ytId) return;
      setSearchError(null);
      setIsLoading(true);
      try {
        const res = await fetch(apiUrl(`/api/youtube/info?url=${encodeURIComponent(rawUrl)}`));
        const data = (await res.json()) as {
          youtubeId?: string;
          title?: string;
          artist?: string;
          thumbnailUrl?: string;
          watchUrl?: string;
        };
        const video: YouTubeSearchVideo = {
          youtubeId: data.youtubeId || ytId,
          title: data.title || 'ڤیدیویا یوتوبی',
          artist: data.artist || 'هوزانڤانێ نەناس',
          thumbnailUrl: data.thumbnailUrl || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
          watchUrl: data.watchUrl || `https://www.youtube.com/watch?v=${ytId}`,
          durationText: '',
          durationSeconds: 0,
          viewCountText: '',
          publishedText: '',
        };
        selectVideoToWatch(video);
      } catch {
        selectVideoToWatch({
          youtubeId: ytId,
          title: 'ڤیدیویا یوتوبی',
          artist: 'هوزانڤانێ نەناس',
          thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
          watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
          durationText: '',
          durationSeconds: 0,
          viewCountText: '',
          publishedText: '',
        });
      } finally {
        setIsLoading(false);
      }
    },
    [selectVideoToWatch]
  );

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = searchInput.trim();
    if (!text) return;
    if (extractYouTubeId(text)) {
      await openVideoByUrl(text);
    } else {
      setActiveVideo(null);
      setPromptVisible(false);
      await performSearch(text);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      setSearchInput(text);
      if (extractYouTubeId(text)) {
        await openVideoByUrl(text);
      } else {
        setActiveVideo(null);
        setPromptVisible(false);
        await performSearch(text);
      }
    } catch {
      // Clipboard denied silently
    }
  };

  const handleDownloadChoice = async (choice: MediaType) => {
    if (!activeVideo || savingType) return;
    const cleanArtist = (artistName.trim() || activeVideo.artist || 'هوزانڤانێ نەناس').slice(
      0,
      BLUEPRINT_LIMITS.artistMaxLength
    );
    const cleanFolder = (folderName.trim() || cleanArtist).slice(
      0,
      BLUEPRINT_LIMITS.folderNameMaxLength
    );

    setSaveError(null);
    setSavingType(choice);
    try {
      await onSaveMedia({
        type: choice,
        sourceType: 'youtube',
        title: activeVideo.title.slice(0, BLUEPRINT_LIMITS.titleMaxLength),
        artist: cleanArtist,
        folderName: cleanFolder,
        youtubeId: activeVideo.youtubeId,
        sourceUrl: activeVideo.watchUrl,
        thumbnailUrl: activeVideo.thumbnailUrl,
        durationSeconds: activeVideo.durationSeconds,
        file: null,
      });
      setSavedNotice({ type: choice, folder: cleanFolder });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'هەڵگرتن سەرکەفتی نەبوو.');
    } finally {
      setSavingType(null);
    }
  };

  if (!open) return null;

  const filteredFolders = folders.filter((f) =>
    f.name.toLocaleLowerCase().includes(folderName.trim().toLocaleLowerCase())
  );

  const relatedVideos = activeVideo
    ? results.filter((v) => v.youtubeId !== activeVideo.youtubeId)
    : results;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#080A0D] text-[#F6F4EF]" dir="rtl">
      {/* Built-in YouTube Website Top Browser Bar */}
      <header className="shrink-0 border-b border-white/10 bg-[#0E1117]/92 px-3 py-2.5 backdrop-blur-xl sm:px-5">
        <div className="mx-auto flex max-w-7xl items-center gap-2 sm:gap-3">
          {/* Back button (if watching a video -> back to results, else close browser) */}
          <button
            type="button"
            onClick={() => {
              if (activeVideo) {
                setActiveVideo(null);
                setPromptVisible(false);
                setSavedNotice(null);
              } else {
                onClose();
              }
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/6 text-[#F4F2EE] transition-colors hover:bg-white/12"
            aria-label={activeVideo ? 'زڤڕین بو ئەنجامان' : 'گرتنا یوتوبی'}
          >
            <ArrowRight size={20} />
          </button>

          {/* Compact YouTube Website Identity */}
          <button
            type="button"
            onClick={() => {
              setActiveVideo(null);
              setPromptVisible(false);
              setSavedNotice(null);
            }}
            className="hidden shrink-0 items-center gap-1.5 sm:flex"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E63946] text-white">
              <Youtube size={18} />
            </span>
            <span className="font-display text-sm font-bold tracking-tight text-[#F4F2EE]">
              یوتوب
            </span>
          </button>

          {/* Live Search & URL Bar */}
          <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-1.5">
            <div className="relative flex-1">
              <Search
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="گەڕان ل ناڤێ سترانێ، هوزانڤانی، یان لینکێ یوتوبی..."
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0C0E12] pr-9 pl-3 text-sm text-[#F4F2EE] placeholder-[#6B7280] focus:border-[#E63946] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handlePaste}
              className="flex h-[42px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#1C2028] px-3 text-[#C7CCD6] hover:bg-[#252A34] hover:text-[#F4F2EE]"
              title="پەیست ژ کلیپبوردێ"
              aria-label="پەیست"
            >
              <ClipboardPaste size={16} />
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="flex h-[42px] shrink-0 items-center justify-center rounded-xl bg-[#E63946] px-4 text-xs font-bold text-white transition-colors hover:bg-[#F04C58] disabled:opacity-50"
            >
              {isLoading ? <Loader2 size={16} className="animate-spin" /> : 'گەڕان'}
            </button>
          </form>

          {/* Close Browser button */}
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#9BA3B0] transition-colors hover:bg-white/10 hover:text-[#F4F2EE]"
            aria-label="گرتن"
          >
            <X size={20} />
          </button>
        </div>

        {/* Category Filter Strip + Latest & Refresh controls */}
        {!activeVideo && (
          <div className="mx-auto mt-2.5 flex max-w-7xl items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                const next = !sortByDate;
                setSortByDate(next);
                void performSearch(activeQuery, { latest: next, refresh: true });
              }}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors ${
                sortByDate
                  ? 'border-[#E5A93C]/50 bg-[#E5A93C]/18 text-[#F0BA52]'
                  : 'border-white/10 bg-white/5 text-[#9BA3B0] hover:text-[#F4F2EE]'
              }`}
            >
              <Clock size={14} />
              <span>یێن نووترین</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void performSearch(activeQuery, { refresh: true })}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-semibold text-[#C7CCD6] transition-colors hover:bg-white/12 hover:text-[#F4F2EE] disabled:opacity-50"
              title="نویکرن بو دیتنا ڤیدیویێن نوو"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              <span>نویکرن</span>
            </button>

            <span className="h-5 w-px shrink-0 bg-white/12" aria-hidden="true" />

            {CATEGORY_CHIPS.map((chip) => {
              const isSelected = activeQuery === chip.query;
              return (
                <button
                  key={chip.query}
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    void performSearch(chip.query);
                  }}
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-[#F4F2EE] text-[#0C0E12]'
                      : 'bg-white/8 text-[#C7CCD6] hover:bg-white/14 hover:text-[#F4F2EE]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Browser Scroll Area */}
      <div
        className={`flex-1 overflow-y-auto px-3 py-4 sm:px-5 ${
          activeVideo && promptVisible ? 'pb-72 sm:pb-60' : 'pb-10'
        }`}
      >
        <div className="mx-auto max-w-7xl">
          {/* Active In-App YouTube Watch View */}
          {activeVideo ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Video Player & Details Column */}
              <div className="space-y-4 lg:col-span-2">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                  <div className="aspect-video w-full">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?autoplay=1&rel=0&playsinline=1`}
                      title={activeVideo.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-white/8 bg-[#15181E] p-4 sm:p-5">
                  <h1 className="font-display text-lg font-bold leading-snug text-[#F4F2EE] sm:text-xl">
                    {activeVideo.title}
                  </h1>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA3B0]">
                      <span className="font-semibold text-[#F4F2EE]">{activeVideo.artist}</span>
                      {activeVideo.viewCountText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{activeVideo.viewCountText}</span>
                        </>
                      )}
                      {activeVideo.publishedText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{activeVideo.publishedText}</span>
                        </>
                      )}
                    </div>

                    {!promptVisible && (
                      <button
                        type="button"
                        onClick={() => setPromptVisible(true)}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#E5A93C] px-4 text-xs font-bold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
                      >
                        <Download size={16} />
                        <span>دانلودکرن</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Related / Up-Next YouTube Videos */}
              <div className="space-y-3">
                <h2 className="font-display text-sm font-bold text-[#C7CCD6]">
                  ڤیدیویێن دی د یوتوبی دا
                </h2>
                <div className="space-y-2.5">
                  {relatedVideos.slice(0, 10).map((item) => (
                    <button
                      key={item.youtubeId}
                      type="button"
                      onClick={() => selectVideoToWatch(item)}
                      className="group flex w-full items-start gap-3 rounded-xl border border-white/6 bg-[#15181E] p-2 text-right transition-colors hover:border-white/16 hover:bg-[#1C2028]"
                    >
                      <div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-black">
                        <MediaArtwork
                          src={item.thumbnailUrl}
                          alt={item.title}
                          type="video"
                          className="h-full w-full"
                        />
                        {item.durationText && (
                          <span className="absolute bottom-1 left-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                            {item.durationText}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 py-0.5">
                        <p className="line-clamp-2 text-xs font-semibold leading-snug text-[#F4F2EE] group-hover:text-[#F0BA52]">
                          {item.title}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-[#9BA3B0]">
                          {item.artist}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* YouTube Feed Results Grid */
            <>
              {isLoading ? (
                <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-sm text-[#9BA3B0]">
                  <Loader2 size={28} className="animate-spin text-[#E63946]" />
                  <span>یوتوب دهێتە ڤەکرن...</span>
                </div>
              ) : searchError ? (
                <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-[#15181E] p-6 text-center">
                  <p className="text-sm text-[#F4F2EE]">{searchError}</p>
                  <button
                    type="button"
                    onClick={() => void performSearch(activeQuery)}
                    className="mt-4 min-h-[44px] rounded-xl bg-[#E63946] px-5 text-xs font-bold text-white"
                  >
                    دوبارە هەوڵ بدە
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {results.map((video) => (
                    <button
                      key={video.youtubeId}
                      type="button"
                      onClick={() => selectVideoToWatch(video)}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-white/8 bg-[#15181E] text-right transition-colors hover:border-[#E5A93C]/40"
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-black">
                        <MediaArtwork
                          src={video.thumbnailUrl}
                          alt={video.title}
                          type="video"
                          className="h-full w-full transition-transform duration-200 group-hover:scale-[1.03]"
                          iconSize={32}
                        />
                        <div className="absolute inset-0 bg-black/10 transition-colors group-hover:bg-black/30" />
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E63946] text-white shadow-lg">
                            <Play size={22} className="fill-current" />
                          </span>
                        </div>
                        {video.durationText && (
                          <span className="absolute bottom-2 left-2 rounded-md bg-black/82 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                            {video.durationText}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-3.5">
                        <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug text-[#F4F2EE] group-hover:text-[#F0BA52]">
                          {video.title}
                        </h3>
                        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[#9BA3B0]">
                          <span className="truncate font-medium">{video.artist}</span>
                          {video.viewCountText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{video.viewCountText}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* TARAB-STYLE AUTOMATIC DOWNLOAD PROMPT (pops up the moment a video is opened!) */}
      {activeVideo && promptVisible && (
        <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-[#E5A93C]/35 bg-[#15181E]/98 px-4 pt-4 pb-5 shadow-2xl backdrop-blur-lg pb-safe sm:px-6">
          <div className="mx-auto max-w-2xl space-y-3.5">
            {/* Prompt Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E5A93C]/18 text-[#E5A93C]">
                  <Download size={20} />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#F4F2EE] sm:text-base">
                    ڤێ ڤیدیویێ چاوا داخواز دکەی؟
                  </p>
                  <p className="truncate text-xs text-[#9BA3B0]">
                    {activeVideo.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPromptVisible(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#9BA3B0] hover:bg-white/8 hover:text-[#F4F2EE]"
                aria-label="ڤەشارتن"
              >
                <X size={18} />
              </button>
            </div>

            {savedNotice ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-[#E5A93C]/30 bg-[#E5A93C]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F4F2EE]">
                  <Check size={20} className="shrink-0 text-[#E5A93C]" />
                  <span>
                    {savedNotice.type === 'audio'
                      ? `وەک ستران د فولدەرێ «${savedNotice.folder}» دا هاتە هەڵگرتن!`
                      : 'وەک ڤیدیو د بەشێ ڤیدیویان دا هاتە هەڵگرتن!'}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = savedNotice.type;
                      onClose();
                      onGoToLibrary(target);
                    }}
                    className="min-h-[40px] rounded-xl bg-[#E5A93C] px-4 text-xs font-bold text-[#0C0E12]"
                  >
                    ڤەکرنا بەشێ {savedNotice.type === 'audio' ? 'سترانان' : 'ڤیدیویان'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSavedNotice(null);
                      setPromptVisible(false);
                    }}
                    className="min-h-[40px] rounded-xl border border-white/15 px-3 text-xs font-medium text-[#F4F2EE]"
                  >
                    بەردەوامبە
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Optional Artist / Poet Folder Name Editor */}
                <div className="relative">
                  {showFolderEditor ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={folderName}
                        maxLength={BLUEPRINT_LIMITS.folderNameMaxLength}
                        onFocus={() => setShowSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                        onChange={(e) => {
                          setFolderName(e.target.value);
                          setArtistName(e.target.value);
                        }}
                        placeholder="ناڤێ فولدەرێ هوزانڤانی"
                        className="min-h-[42px] rounded-xl border border-white/15 bg-[#0C0E12] px-3.5 text-xs text-[#F4F2EE] focus:border-[#E5A93C] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFolderEditor(false)}
                        className="min-h-[42px] rounded-xl border border-white/10 bg-white/6 text-xs font-medium text-[#C7CCD6]"
                      >
                        تەمام، ناڤ هاتە ڕاستڤەکرن
                      </button>
                      {showSuggestions && filteredFolders.length > 0 && (
                        <div className="absolute right-0 bottom-full mb-1 max-h-32 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#1C2028] p-1 shadow-xl sm:w-1/2">
                          {filteredFolders.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onMouseDown={() => {
                                setFolderName(f.name);
                                setArtistName(f.name);
                                setShowSuggestions(false);
                              }}
                              className="flex min-h-[36px] w-full items-center justify-between rounded-lg px-3 text-right text-xs text-[#F4F2EE] hover:bg-white/8"
                            >
                              <span>{f.name}</span>
                              <span className="text-[10px] text-[#9BA3B0]">فولدەرێ هەی</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowFolderEditor(true)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#C7CCD6] hover:text-[#E5A93C]"
                    >
                      <FolderPlus size={14} className="text-[#E5A93C]" />
                      <span>
                        فولدەرێ هوزانڤانی: <strong className="text-[#F4F2EE]">{folderName || activeVideo.artist}</strong>
                      </span>
                      <span className="text-[#E5A93C] underline">(گوهورین)</span>
                    </button>
                  )}
                </div>

                {/* Big Clear Tarab-Style Dual Download Buttons */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={savingType !== null}
                    onClick={() => void handleDownloadChoice('audio')}
                    className="gold-btn flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl px-4 text-sm font-bold text-[#080A0D] transition-transform active:scale-[0.98] disabled:opacity-60"
                  >
                    {savingType === 'audio' ? (
                      <Loader2 size={19} className="animate-spin" />
                    ) : (
                      <Music size={19} />
                    )}
                    <span>وەک ستران</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingType !== null}
                    onClick={() => void handleDownloadChoice('video')}
                    className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border border-white/16 bg-white/8 px-4 text-sm font-bold text-[#F6F4EF] backdrop-blur-md transition-all active:scale-[0.98] hover:border-[#E8AE42]/50 hover:bg-white/14 disabled:opacity-60"
                  >
                    {savingType === 'video' ? (
                      <Loader2 size={19} className="animate-spin" />
                    ) : (
                      <Video size={19} />
                    )}
                    <span>وەک ڤیدیو</span>
                  </button>
                </div>

                <p className="flex items-center gap-1.5 text-[11px] leading-relaxed text-[#9BA3B0]">
                  <Paperclip size={12} className="shrink-0 text-[#E5A93C]" />
                  <span>
                    پشتی هەڵگرتنێ دشێی فایلا MP3 / MP4 ژ ئامیرێ خو پێڤە گرێبدەی بو لێدانا ١٠٠٪ بێ خەت.
                  </span>
                </p>

                {saveError && (
                  <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {saveError}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
