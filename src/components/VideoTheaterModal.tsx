import React, { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { MediaItem } from '../types';
import { getMediaBlob } from '../lib/offlineDb';

interface VideoTheaterModalProps {
  video: MediaItem | null;
  storedBlobIds: Set<string>;
  isOnline: boolean;
  onClose: () => void;
}

export const VideoTheaterModal: React.FC<VideoTheaterModalProps> = ({
  video,
  storedBlobIds,
  isOnline,
  onClose,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setBlobUrl(null);

    if (!video) return;

    const load = async () => {
      setLoading(true);
      const record = await getMediaBlob(video.id);
      if (active && record?.blob) {
        const fallbackMime = record.mimeType || video.mimeType || 'video/mp4';
        const playableBlob =
          record.blob.type && record.blob.type.length > 0
            ? record.blob
            : new Blob([record.blob], { type: fallbackMime });
        createdUrl = URL.createObjectURL(playableBlob);
        setBlobUrl(createdUrl);
      }
      if (active) setLoading(false);
    };

    void load();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [video, storedBlobIds]);

  if (!video) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/12 bg-[#15181E]">
        <div className="flex items-center justify-between gap-4 border-b border-white/8 px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-bold text-[#F4F2EE]">
              {video.title}
            </h2>
            <p className="truncate text-xs text-[#9BA3B0]">{video.artist}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {video.youtubeId && (
              <a
                href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-[#C7CCD6] hover:bg-white/8 sm:inline-flex"
              >
                <ExternalLink size={14} />
                <span>یوتوب</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#9BA3B0] hover:bg-white/8 hover:text-[#F4F2EE]"
              aria-label="گرتن"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="aspect-video w-full bg-black">
          {blobUrl ? (
            <video src={blobUrl} controls autoPlay playsInline className="h-full w-full" />
          ) : loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[#9BA3B0]">
              ڤیدیو دهێتە ئامادەکرن...
            </div>
          ) : video.sourceType === 'direct' && video.sourceUrl && isOnline ? (
            <video src={video.sourceUrl} controls autoPlay playsInline className="h-full w-full" />
          ) : video.youtubeId && isOnline ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&rel=0`}
              title={video.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm text-[#9BA3B0]">
              <p>ئەڤ ڤیدیویە نوکە ل سەر ئامیرەی نەهاتیە هەڵگرتن و خەت نینە.</p>
              <p className="text-xs">بو لێدانا بێ خەت، فایلا MP4 ژ ئامیرێ خو پێڤە گرێبدە.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
