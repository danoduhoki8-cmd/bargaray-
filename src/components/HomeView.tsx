import React, { useState } from 'react';
import {
  ClipboardPaste,
  Folder,
  Music,
  Plus,
  Search,
  Video,
  Youtube,
} from 'lucide-react';
import {
  HERO_BACKDROP_SRC,
  type ArtistFolder,
  type MediaItem,
  type MediaType,
} from '../types';
import { extractYouTubeId, isDirectMediaUrl } from '../lib/youtube';

interface HomeViewProps {
  folders: ArtistFolder[];
  items: MediaItem[];
  userDisplayName: string | null;
  onOpenYouTubeBrowser: (query?: string) => void;
  onOpenDashboard: (opts?: { url?: string; type?: MediaType; file?: File | null }) => void;
  onSignIn: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  folders,
  items,
  userDisplayName,
  onOpenYouTubeBrowser,
  onOpenDashboard,
  onSignIn,
}) => {
  const [quickUrl, setQuickUrl] = useState('');
  const [heroError, setHeroError] = useState(false);

  const songs = items.filter((i) => i.type === 'audio');
  const videos = items.filter((i) => i.type === 'video');

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickUrl.trim();
    if (!cleaned) {
      onOpenYouTubeBrowser();
      return;
    }
    if (extractYouTubeId(cleaned) || !isDirectMediaUrl(cleaned)) {
      onOpenYouTubeBrowser(cleaned);
    } else {
      onOpenDashboard({ url: cleaned, type: 'audio' });
    }
    setQuickUrl('');
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        if (extractYouTubeId(text)) {
          onOpenYouTubeBrowser(text.trim());
          setQuickUrl('');
        } else if (isDirectMediaUrl(text)) {
          onOpenDashboard({ url: text.trim(), type: 'audio' });
          setQuickUrl('');
        } else {
          setQuickUrl(text);
        }
      }
    } catch {
      onOpenYouTubeBrowser();
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pt-2 sm:pt-4">
      {/* Spotlight Studio Action Card (clean, minimal, zero text clutter) */}
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#11141A] shadow-[0_24px_80px_-24px_rgba(0,0,0,0.85)]">
        {!heroError && (
          <img
            src={HERO_BACKDROP_SRC}
            alt="ستودیو"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full scale-[1.01] object-cover object-center opacity-70"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080A0D] via-[#080A0D]/55 to-[#080A0D]/25" />
        <div className="absolute inset-0 bg-gradient-to-l from-[#080A0D]/80 via-transparent to-transparent" />
        {/* Delicate inner sheen */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />

        <div className="relative z-10 flex min-h-[250px] flex-col justify-end gap-5 p-6 sm:min-h-[300px] sm:p-9">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenYouTubeBrowser()}
              className="yt-btn inline-flex min-h-[52px] items-center gap-2.5 whitespace-nowrap rounded-2xl px-6 py-3 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.97]"
            >
              <Youtube size={22} />
              <span>ڤەکرنا یوتوبی (د ناڤ ئەپی دا)</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDashboard({ type: 'audio' })}
              className="gold-btn inline-flex min-h-[52px] items-center gap-2 whitespace-nowrap rounded-2xl px-5 py-3 text-sm font-bold text-[#080A0D] transition-transform duration-150 active:scale-[0.97]"
            >
              <Plus size={19} strokeWidth={2.4} />
              <span>زێدەکرنا فایلا ئوفلاین</span>
            </button>

            {!userDisplayName && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex min-h-[52px] items-center gap-2 whitespace-nowrap rounded-2xl border border-white/18 bg-white/10 px-5 py-3 text-sm font-semibold text-[#F6F4EF] backdrop-blur-md transition-all duration-150 hover:bg-white/18 active:scale-[0.97]"
              >
                چوونە ژوور ب گوگڵ
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Spotlight Search & Paste Bar */}
      <section>
        <form
          onSubmit={handleQuickSubmit}
          className="studio-glass relative overflow-hidden rounded-[1.5rem] border border-white/10 p-4 shadow-[0_16px_50px_-20px_rgba(0,0,0,0.8)] sm:p-5"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E8AE42]/30 to-transparent" />
          <div className="mb-3.5 px-1">
            <h2 className="font-display text-sm font-bold text-[#F6F4EF] sm:text-base">
              ل یوتوبی بگەڕێ یان لینک دابنێ
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#9BA3B0]">
              ویبسایتێ یوتوبی د ناڤ ئەپی دا ڤەدبیت و دەمێ دچییە ڤیدیو دا ئێکسەر ژ تە دپرسیت وەک ستران یان ڤیدیو
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#808998]"
              />
              <input
                type="text"
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.target.value)}
                placeholder="ناڤێ سترانێ، هوزانڤانی، یان لینکێ یوتوبی..."
                className="min-h-[50px] w-full rounded-2xl border border-white/10 bg-[#080A0D]/80 pr-11 pl-4 text-sm text-[#F6F4EF] placeholder-[#6B7280] transition-colors focus:border-[#E8AE42]/70 focus:bg-[#080A0D] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handlePaste}
                className="flex min-h-[50px] items-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/10 bg-white/6 px-4 text-xs font-semibold text-[#E5E2DB] transition-colors hover:bg-white/12 active:scale-[0.98]"
              >
                <ClipboardPaste size={16} />
                <span>پەیست</span>
              </button>
              <button
                type="submit"
                className="yt-btn min-h-[50px] flex-1 whitespace-nowrap rounded-2xl px-6 text-sm font-bold text-white transition-transform active:scale-[0.98] sm:flex-initial"
              >
                ڤەکرنا یوتوبی
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Clean Architectural Library Summary Row */}
      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/8 bg-[#11141A]/90 px-4 py-5 text-center backdrop-blur-md">
          <Music size={18} className="mb-2 text-[#E8AE42]" strokeWidth={1.8} />
          <p className="font-display text-2xl font-bold text-[#F6F4EF] tabular-nums sm:text-3xl">
            {songs.length}
          </p>
          <p className="mt-0.5 text-xs text-[#9BA3B0]">ستران</p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/8 bg-[#11141A]/90 px-4 py-5 text-center backdrop-blur-md">
          <Folder size={18} className="mb-2 text-[#E8AE42]" strokeWidth={1.8} />
          <p className="font-display text-2xl font-bold text-[#F6F4EF] tabular-nums sm:text-3xl">
            {folders.length}
          </p>
          <p className="mt-0.5 text-xs text-[#9BA3B0]">فولدەر</p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/8 bg-[#11141A]/90 px-4 py-5 text-center backdrop-blur-md">
          <Video size={18} className="mb-2 text-[#E8AE42]" strokeWidth={1.8} />
          <p className="font-display text-2xl font-bold text-[#F6F4EF] tabular-nums sm:text-3xl">
            {videos.length}
          </p>
          <p className="mt-0.5 text-xs text-[#9BA3B0]">ڤیدیو</p>
        </div>
      </section>
    </div>
  );
};
