import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  FileAudio,
  FolderPlus,
  Loader2,
  Music,
  Upload,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  type ArtistFolder,
  type MediaSourceType,
  type MediaType,
} from '../types';
import { fetchYouTubeVideoInfo } from '../lib/youtubeClient';
import {
  extractYouTubeId,
  isDirectMediaUrl,
  readMediaDuration,
} from '../lib/youtube';
import { MediaArtwork } from './MediaArtwork';

export interface SaveMediaPayload {
  type: MediaType;
  sourceType: MediaSourceType;
  title: string;
  artist: string;
  folderName: string;
  youtubeId: string;
  sourceUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  file: File | null;
}

interface DownloadDashboardSheetProps {
  open: boolean;
  initialUrl?: string;
  initialType?: MediaType;
  initialFile?: File | null;
  folders: ArtistFolder[];
  onClose: () => void;
  onSave: (payload: SaveMediaPayload) => Promise<void>;
  onOpenYouTubeBrowser?: () => void;
}

export const DownloadDashboardSheet: React.FC<DownloadDashboardSheetProps> = ({
  open,
  initialUrl = '',
  initialType = 'audio',
  initialFile = null,
  folders,
  onClose,
  onSave,
  onOpenYouTubeBrowser,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [urlInput, setUrlInput] = useState(initialUrl);
  const [mediaType, setMediaType] = useState<MediaType>(initialType);
  const [sourceType, setSourceType] = useState<MediaSourceType>('youtube');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [folderName, setFolderName] = useState('');
  const [youtubeId, setYoutubeId] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile);

  const [isFetchingMeta, setIsFetchingMeta] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showFolderDropdown, setShowFolderDropdown] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setMediaType(initialType);
    if (initialFile) {
      handleFileSelection(initialFile);
      return;
    }
    if (initialUrl) {
      setUrlInput(initialUrl);
      void analyzeUrl(initialUrl);
    } else {
      resetForm(initialType);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialUrl, initialFile, initialType]);

  const resetForm = (defaultType: MediaType) => {
    setUrlInput('');
    setMediaType(defaultType);
    setSourceType('youtube');
    setTitle('');
    setArtist('');
    setFolderName('');
    setYoutubeId('');
    setThumbnailUrl('');
    setDurationSeconds(0);
    setSelectedFile(null);
    setErrorMsg(null);
  };

  const handleFileSelection = async (file: File) => {
    setSelectedFile(file);
    setSourceType('local');
    setYoutubeId('');
    setThumbnailUrl('');
    setErrorMsg(null);

    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
    setMediaType(isVideo ? 'video' : 'audio');

    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    if (!title) {
      // Support "Artist - Title" auto-split
      const dashParts = baseName.split(/\s+[-–]\s+/);
      if (dashParts.length >= 2) {
        setArtist(dashParts[0].slice(0, BLUEPRINT_LIMITS.artistMaxLength));
        setFolderName(dashParts[0].slice(0, BLUEPRINT_LIMITS.folderNameMaxLength));
        setTitle(dashParts.slice(1).join(' - ').slice(0, BLUEPRINT_LIMITS.titleMaxLength));
      } else {
        setTitle(baseName.slice(0, BLUEPRINT_LIMITS.titleMaxLength) || 'فایلا نوو');
      }
    }

    const dur = await readMediaDuration(file);
    setDurationSeconds(dur);
  };

  const analyzeUrl = async (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) {
      setErrorMsg(null);
      return;
    }

    const extractedId = extractYouTubeId(cleaned);
    if (extractedId) {
      setSourceType('youtube');
      setSelectedFile(null);
      setYoutubeId(extractedId);
      setThumbnailUrl(`https://i.ytimg.com/vi/${extractedId}/hqdefault.jpg`);
      setErrorMsg(null);
      setIsFetchingMeta(true);

      try {
        const data = await fetchYouTubeVideoInfo(cleaned);
        if (data.title) setTitle(data.title);
        if (data.artist) {
          setArtist(data.artist);
          setFolderName(data.artist);
        }
        if (data.thumbnailUrl) setThumbnailUrl(data.thumbnailUrl);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'زانیاریێن یوتوبی نەهاتنە ئینان، تو دشێی ب دەستی بنڤیسی.'
        );
      } finally {
        setIsFetchingMeta(false);
      }
      return;
    }

    if (isDirectMediaUrl(cleaned)) {
      setSourceType('direct');
      setSelectedFile(null);
      setYoutubeId('');
      setThumbnailUrl('');
      setErrorMsg(null);
      const isVid = /\.(mp4|webm|mov)(\?.*)?$/i.test(cleaned);
      setMediaType(isVid ? 'video' : 'audio');
      try {
        const pathname = new URL(cleaned).pathname;
        const filePart = decodeURIComponent(pathname.split('/').pop() || '');
        const cleanName = filePart.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanName && !title) {
          setTitle(cleanName.slice(0, BLUEPRINT_LIMITS.titleMaxLength));
        }
      } catch {
        // Ignore URL parsing fallback
      }
      return;
    }

    setErrorMsg('تکایە لینکەکێ دروست یێ یوتوبی یان لینکێ ڕاستەوخۆ یێ MP3 / MP4 بنڤیسە.');
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrlInput(text);
        await analyzeUrl(text);
      }
    } catch {
      setErrorMsg('نەشیا ژ کلیپبوردێ بهێتە ئینان، تکایە ب دەستی لێرە دابنێ.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanArtist = artist.trim() || folderName.trim() || 'هوزانڤانێ نەناس';
    const cleanFolder = (folderName.trim() || cleanArtist).slice(0, BLUEPRINT_LIMITS.folderNameMaxLength);

    if (!cleanTitle) {
      setErrorMsg('تکایە ناڤێ سترانێ یان ڤیدیویێ بنڤیسە.');
      return;
    }
    if (sourceType === 'youtube' && !youtubeId) {
      setErrorMsg('تکایە لینکێ یوتوبی بنڤیسە یان فایلا MP3/MP4 ژ ئامیرەی هەلبژێرە.');
      return;
    }
    if (sourceType === 'direct' && !isDirectMediaUrl(urlInput)) {
      setErrorMsg('تکایە لینکەکێ دروست یێ MP3 یان MP4 بنڤیسە.');
      return;
    }
    if (sourceType === 'local' && !selectedFile) {
      setErrorMsg('تکایە فایلەکا دەنگ یان ڤیدیو هەلبژێرە.');
      return;
    }

    setErrorMsg(null);
    setIsSaving(true);
    try {
      await onSave({
        type: mediaType,
        sourceType,
        title: cleanTitle.slice(0, BLUEPRINT_LIMITS.titleMaxLength),
        artist: cleanArtist.slice(0, BLUEPRINT_LIMITS.artistMaxLength),
        folderName: cleanFolder,
        youtubeId,
        sourceUrl: sourceType === 'youtube' ? `https://www.youtube.com/watch?v=${youtubeId}` : urlInput.trim(),
        thumbnailUrl,
        durationSeconds,
        file: selectedFile,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'هەڵگرتن سەرکەفتی نەبوو.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!open) return null;

  const filteredFolders = folders.filter((f) =>
    f.name.toLocaleLowerCase().includes(folderName.trim().toLocaleLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#15181E] sm:rounded-2xl">
        {/* Grab handle on mobile */}
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-white/15 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/8 px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#F4F2EE]">
              زێدەکرنا ستران و ڤیدیویان
            </h2>
            <p className="mt-0.5 text-xs text-[#9BA3B0]">
              ستران یان ڤیدیو ژ یوتوبی، لینکێ ڕاستەوخۆ، یان ژ ئامیرێ خو زێدە بکە
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#9BA3B0] transition-colors hover:bg-white/8 hover:text-[#F4F2EE]"
            aria-label="گرتن"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto px-5 py-5">
          {/* Quick Actions: Open In-App YouTube Browser + Local Offline File Upload */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenYouTubeBrowser?.();
              }}
              className="flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-[#FF3B30]/30 bg-[#FF3B30]/10 px-4 py-2.5 text-sm font-semibold text-[#FF7B73] transition-colors hover:bg-[#FF3B30]/18"
            >
              <Youtube size={20} />
              <span>ڤەکرنا یوتوبی د ناڤ ئەپی دا</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-[#E5A93C]/35 bg-[#E5A93C]/12 px-4 py-2.5 text-sm font-semibold text-[#F0BA52] transition-colors hover:bg-[#E5A93C]/20"
            >
              <Upload size={18} />
              <span>فایلا ئوفلاین ژ ئامیرەی (MP3 / MP4)</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileSelection(file);
                e.target.value = '';
              }}
            />
          </div>

          {/* URL Paste Field */}
          <div className="mt-5">
            <label htmlFor="media-url-input" className="mb-1.5 block text-xs font-medium text-[#C7CCD6]">
              لینکێ یوتوبی یان لینکێ ڕاستەوخۆ (MP3 / MP4)
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="media-url-input"
                type="url"
                dir="ltr"
                value={urlInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setUrlInput(val);
                  if (extractYouTubeId(val) || isDirectMediaUrl(val)) {
                    void analyzeUrl(val);
                  }
                }}
                placeholder="https://www.youtube.com/watch?v=..."
                className="min-h-[46px] flex-1 rounded-xl border border-white/10 bg-[#0C0E12] px-3.5 text-sm text-[#F4F2EE] placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-[#1C2028] px-3.5 text-xs font-medium text-[#F4F2EE] transition-colors hover:bg-[#252A34]"
                title="پەیست ژ کلیپبوردێ"
              >
                <ClipboardPaste size={16} />
                <span className="hidden sm:inline">پەیست</span>
              </button>
              <button
                type="button"
                onClick={() => analyzeUrl(urlInput)}
                disabled={isFetchingMeta || !urlInput.trim()}
                className="flex min-h-[46px] shrink-0 items-center justify-center rounded-xl bg-white/10 px-4 text-xs font-semibold text-[#F4F2EE] transition-colors hover:bg-white/15 disabled:opacity-40"
              >
                {isFetchingMeta ? <Loader2 size={16} className="animate-spin" /> : 'پشکنین'}
              </button>
            </div>
          </div>

          {/* Live Preview when YouTube ID or Local File selected */}
          {(youtubeId || selectedFile) && (
            <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#0C0E12]">
              {youtubeId ? (
                <div className="aspect-video w-full bg-black">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0`}
                    title={title || 'YouTube preview'}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3">
                  <MediaArtwork
                    alt={selectedFile?.name || 'Local file'}
                    type={mediaType}
                    className="h-14 w-14 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#F4F2EE]">
                      {selectedFile?.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#E5A93C]">
                      <Check size={14} />
                      <span>ب تەمامی ل سەر ئامیرەی دێ هێتە هەڵگرتن (بێ خەت کار دکەت)</span>
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Format Selector: Song (Audio) vs Video */}
          <div className="mt-5">
            <span className="mb-2 block text-xs font-medium text-[#C7CCD6]">
              جورێ هەڵگرتنێ هەلبژێرە
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#0C0E12] p-1">
              <button
                type="button"
                onClick={() => setMediaType('audio')}
                className={`flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors ${
                  mediaType === 'audio'
                    ? 'bg-[#E5A93C] text-[#0C0E12]'
                    : 'text-[#9BA3B0] hover:text-[#F4F2EE]'
                }`}
              >
                <Music size={17} />
                <span>ستران (Audio)</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaType('video')}
                className={`flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors ${
                  mediaType === 'video'
                    ? 'bg-[#E5A93C] text-[#0C0E12]'
                    : 'text-[#9BA3B0] hover:text-[#F4F2EE]'
                }`}
              >
                <Video size={17} />
                <span>ڤیدیو (Video)</span>
              </button>
            </div>
          </div>

          {/* Title & Artist */}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="media-title" className="mb-1.5 block text-xs font-medium text-[#C7CCD6]">
                ناڤێ {mediaType === 'audio' ? 'سترانێ' : 'ڤیدیویێ'}
              </label>
              <input
                id="media-title"
                type="text"
                maxLength={BLUEPRINT_LIMITS.titleMaxLength}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="بۆ نموونە: شەڤێن زستانێ"
                className="min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0C0E12] px-3.5 text-sm text-[#F4F2EE] placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="media-artist" className="mb-1.5 block text-xs font-medium text-[#C7CCD6]">
                ناڤێ هوزانڤانی / هونەرمەندی
              </label>
              <input
                id="media-artist"
                type="text"
                maxLength={BLUEPRINT_LIMITS.artistMaxLength}
                value={artist}
                onChange={(e) => {
                  const val = e.target.value;
                  setArtist(val);
                  if (mediaType === 'audio') {
                    setFolderName(val);
                  }
                }}
                placeholder="بۆ نموونە: ئەردەوان زاخویی"
                className="min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0C0E12] px-3.5 text-sm text-[#F4F2EE] placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>
          </div>

          {/* Artist Folder input strictly for Songs */}
          {mediaType === 'audio' && (
            <div className="relative mt-4">
              <label htmlFor="folder-name-input" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#C7CCD6]">
                <FolderPlus size={14} className="text-[#E5A93C]" />
                <span>ناڤێ فولدەرێ هوزانڤانی (خوکار دهێتە چێکرن)</span>
              </label>
              <input
                id="folder-name-input"
                type="text"
                maxLength={BLUEPRINT_LIMITS.folderNameMaxLength}
                value={folderName}
                onFocus={() => setShowFolderDropdown(true)}
                onBlur={() => setTimeout(() => setShowFolderDropdown(false), 180)}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="فولدەر ب ناڤێ هوزانڤانی دێ ڤەبیت"
                className="min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0C0E12] px-3.5 text-sm text-[#F4F2EE] placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
              {showFolderDropdown && filteredFolders.length > 0 && (
                <div className="mt-1.5 max-h-36 overflow-y-auto rounded-xl border border-white/10 bg-[#1C2028] p-1">
                  {filteredFolders.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onMouseDown={() => {
                        setFolderName(f.name);
                        if (!artist) setArtist(f.name);
                        setShowFolderDropdown(false);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-lg px-3 text-right text-sm text-[#F4F2EE] hover:bg-white/8"
                    >
                      <span>{f.name}</span>
                      <span className="text-xs text-[#9BA3B0]">فولدەرێ هەی</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Honest offline behavior guidance for YouTube vs direct MP3/MP4 */}
          {sourceType === 'youtube' && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/8 p-3.5 text-xs leading-relaxed text-[#E7D8B7]">
              <FileAudio size={16} className="mt-0.5 shrink-0 text-[#E5A93C]" />
              <p>
                لینکێ یوتوبی تەنێ وەک <strong>لینکێ ئونلاین</strong> دهێتە هەڵگرتن — بێ خەت کار ناکەت و ل دەمێ دەرکەفتنێ دڕاوەستیت. بۆ دانلودکرن و لێدانا ١٠٠٪ بێ خەت و پشت شاشێ، <strong>فایلا MP3 / MP4</strong> ژ ئامیرەی هەلبژێرە یان لینکێ ڕاستەوخۆ یێ MP3 / MP4 بنڤیسە.
              </p>
            </div>
          )}
          {sourceType === 'direct' && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#E5A93C]/30 bg-[#E5A93C]/10 p-3.5 text-xs leading-relaxed text-[#F4E3BC]">
              <Check size={16} className="mt-0.5 shrink-0 text-[#E5A93C]" />
              <p>
                ئەڤ لینکێ ڕاستەوخۆ یێ MP3 / MP4 دێ ب تەمامی ل سەر ئامیرەی هێتە دانلودکرن، و د دەمێ بێ خەت و پشت شاشێ دا کار دکەت.
              </p>
            </div>
          )}

          {errorMsg && (
            <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {errorMsg}
            </p>
          )}

          {/* Submit Footer */}
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="min-h-[48px] flex-1 rounded-xl border border-white/10 bg-transparent text-sm font-medium text-[#C7CCD6] transition-colors hover:bg-white/5"
            >
              پاشگەزبوون
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex min-h-[48px] flex-[2] items-center justify-center gap-2 rounded-xl bg-[#E5A93C] text-sm font-bold text-[#0C0E12] transition-colors hover:bg-[#F0BA52] disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>دهێتە هەڵگرتن...</span>
                </>
              ) : (
                <>
                  <Check size={18} />
                  <span>هەڵگرتن د ناڤ {mediaType === 'audio' ? 'فولدەرێ سترانێ' : 'بەشێ ڤیدیویێ'} دا</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
