import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Paperclip,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import type { MediaItem } from '../types';
import type { RepeatMode } from '../hooks/useMediaPlayer';
import { formatDuration } from '../lib/youtube';
import { MediaArtwork } from './MediaArtwork';

interface MiniPlayerProps {
  currentTrack: MediaItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  repeatMode: RepeatMode;
  isShuffleOn: boolean;
  playbackMode: 'audio' | 'youtube-embed' | 'none';
  playbackNotice: string | null;
  isOfflineReady: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onCycleRepeat: () => void;
  onToggleShuffle: () => void;
  onAttachOfflineFile: (item: MediaItem, file: File) => Promise<void>;
  onClose: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  repeatMode,
  isShuffleOn,
  playbackMode,
  playbackNotice,
  isOfflineReady,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onVolumeChange,
  onCycleRepeat,
  onToggleShuffle,
  onAttachOfflineFile,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(false);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  if (!currentTrack) return null;

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <>
      <input
        ref={attachInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && currentTrack) {
            void onAttachOfflineFile(currentTrack, file);
          }
          e.target.value = '';
        }}
      />

      {/* Keep YouTube iframe mounted with stable src so toggling play/pause or expanding never reloads it */}
      {playbackMode === 'youtube-embed' && currentTrack.youtubeId && (
        <div
          className={
            expanded
              ? 'pointer-events-none fixed -left-[9999px] h-1 w-1 opacity-0'
              : 'pointer-events-none fixed bottom-36 left-3 z-30 h-20 w-36 overflow-hidden rounded-xl border border-white/15 bg-black shadow-2xl sm:left-5'
          }
        >
          <iframe
            key={currentTrack.youtubeId}
            src={`https://www.youtube-nocookie.com/embed/${currentTrack.youtubeId}?autoplay=1&rel=0&playsinline=1`}
            title={currentTrack.title}
            className="h-full w-full pointer-events-auto"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          />
        </div>
      )}

      {/* Persistent Compact Mini-Player Sitting Above Footer Nav */}
      <div
        className="studio-glass fixed bottom-[64px] left-0 right-0 z-40 border-t border-white/12 shadow-[0_-10px_30px_rgba(0,0,0,0.45)]"
        dir="rtl"
      >
        {/* Ultra-thin glowing progress bar */}
        <div className="h-[3px] w-full bg-white/10">
          <div
            className="h-full bg-gradient-to-l from-[#F4C364] to-[#DF9B2C] transition-all duration-150"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="mx-auto flex h-[64px] max-w-7xl items-center justify-between gap-3 px-4 md:px-8">
          {/* Expandable Track Metadata */}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="flex min-w-0 flex-1 items-center gap-3 text-right"
          >
            <MediaArtwork
              itemId={currentTrack.id}
              src={currentTrack.thumbnailUrl}
              alt={currentTrack.title}
              type="audio"
              className="h-11 w-11 shrink-0 rounded-xl shadow-md ring-1 ring-white/10"
              iconSize={18}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#F6F4EF]">
                {currentTrack.title}
              </p>
              <p className="truncate text-xs text-[#9BA3B0]">
                {currentTrack.artist}
                {isOfflineReady ? ' · ئوفلاین' : ''}
              </p>
            </div>
          </button>

          {/* Compact Thumb Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            {playbackMode === 'youtube-embed' && !isOfflineReady && (
              <button
                type="button"
                onClick={() => attachInputRef.current?.click()}
                className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[#E5A93C]/35 bg-[#E5A93C]/12 px-2.5 text-[11px] font-semibold text-[#F4C364] hover:bg-[#E5A93C]/22"
                title="گرێدانا فایلا MP3 بۆ بێ خەت و پشت شاشێ"
              >
                <Paperclip size={13} />
                <span>MP3</span>
              </button>
            )}
            <button
              type="button"
              onClick={onPrevious}
              className="hidden h-10 w-10 items-center justify-center rounded-xl text-[#C7CCD6] hover:bg-white/10 sm:flex"
              aria-label="پێشتر"
            >
              <SkipForward size={18} />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="gold-btn flex h-11 w-11 items-center justify-center rounded-xl text-[#080A0D] transition-transform active:scale-95"
              aria-label={isPlaying ? 'ڕاگرتن' : 'لێدان'}
            >
              {isPlaying ? <Pause size={20} className="fill-current" /> : <Play size={20} className="fill-current" />}
            </button>

            <button
              type="button"
              onClick={onNext}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#C7CCD6] hover:bg-white/10"
              aria-label="پاشتر"
            >
              <SkipBack size={18} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="hidden h-10 w-10 items-center justify-center rounded-xl text-[#9BA3B0] hover:bg-white/10 hover:text-[#F6F4EF] sm:flex"
              aria-label="گرتنا پلەیەرێ"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Expanded Full-Screen Now Playing Drawer */}
      {expanded && (
        <div
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#080A0D] text-[#F6F4EF]"
          dir="rtl"
        >
          {/* Ambient studio glow behind artwork */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_28%,rgba(232,174,66,0.16),transparent_70%)]" />
          <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-between px-6 py-6">
            {/* Top Bar */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/6 text-[#F4F2EE] hover:bg-white/12"
                aria-label="بچووککرن"
              >
                <ChevronDown size={22} />
              </button>
              <p className="text-xs font-medium text-[#9BA3B0]">نوکە دهێتە لێدان</p>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  onClose();
                }}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/6 text-[#9BA3B0] hover:bg-white/12 hover:text-[#F4F2EE]"
                aria-label="گرتن"
              >
                <X size={20} />
              </button>
            </div>

            {/* Artwork / Embedded YouTube Player */}
            <div className="my-6 flex flex-col items-center">
              {playbackMode === 'youtube-embed' && currentTrack.youtubeId ? (
                <div className="aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${currentTrack.youtubeId}?autoplay=${isPlaying ? 1 : 0}&rel=0&playsinline=1`}
                    title={currentTrack.title}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <MediaArtwork
                  itemId={currentTrack.id}
                  src={currentTrack.thumbnailUrl}
                  alt={currentTrack.title}
                  type="audio"
                  className="aspect-square w-64 max-w-[75vw] rounded-3xl border border-white/10 shadow-2xl"
                  iconSize={64}
                />
              )}

              <div className="mt-6 w-full text-center">
                <h2 className="font-display text-xl font-bold text-[#F4F2EE]">
                  {currentTrack.title}
                </h2>
                <p className="mt-1 text-sm text-[#9BA3B0]">
                  {currentTrack.artist}
                  {isOfflineReady ? ' · پاراستیە ل سەر ئامیرەی' : ''}
                </p>
              </div>

              {playbackNotice && (
                <div className="mt-4 w-full rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-center text-xs leading-relaxed text-[#F0BA52]">
                  <p>{playbackNotice}</p>
                  <button
                    type="button"
                    onClick={() => attachInputRef.current?.click()}
                    className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#E5A93C] px-4 text-xs font-bold text-[#0C0E12]"
                  >
                    <Paperclip size={14} />
                    <span>فایلا MP3 ژ ئامیرەی گرێبدە</span>
                  </button>
                </div>
              )}

              {!isOfflineReady && !playbackNotice && (
                <button
                  type="button"
                  onClick={() => attachInputRef.current?.click()}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-4 text-xs font-medium text-[#C7CCD6] hover:bg-white/10 hover:text-[#F4F2EE]"
                >
                  <Paperclip size={14} />
                  <span>فایلا MP3 گرێبدە بو گوهداریا بێ خەت</span>
                </button>
              )}
            </div>

            {/* Scrubber & Controls */}
            <div className="space-y-5">
              {playbackMode === 'audio' && (
                <div className="space-y-1.5">
                  <input
                    type="range"
                    dir="ltr"
                    min={0}
                    max={duration || 100}
                    value={Math.min(currentTime, duration || 100)}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    className="studio-slider w-full"
                    style={{
                      background: `linear-gradient(to right, #E5A93C ${progressPercent}%, rgba(255,255,255,0.14) ${progressPercent}%)`,
                    }}
                  />
                  <div className="flex justify-between text-xs text-[#9BA3B0] tabular-nums" dir="ltr">
                    <span>{formatDuration(currentTime)}</span>
                    <span>{formatDuration(duration)}</span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                    isShuffleOn ? 'bg-[#E5A93C]/18 text-[#E5A93C]' : 'text-[#9BA3B0] hover:text-[#F4F2EE]'
                  }`}
                  aria-label="تێکەلکرن"
                >
                  <Shuffle size={19} />
                </button>

                <button
                  type="button"
                  onClick={onPrevious}
                  className="flex h-12 w-12 items-center justify-center rounded-xl text-[#F4F2EE] hover:bg-white/8"
                  aria-label="پێشتر"
                >
                  <SkipForward size={24} />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E5A93C] text-[#0C0E12] shadow-lg transition-transform active:scale-95"
                  aria-label={isPlaying ? 'ڕاگرتن' : 'لێدان'}
                >
                  {isPlaying ? <Pause size={28} className="fill-current" /> : <Play size={28} className="fill-current" />}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  className="flex h-12 w-12 items-center justify-center rounded-xl text-[#F4F2EE] hover:bg-white/8"
                  aria-label="پاشتر"
                >
                  <SkipBack size={24} />
                </button>

                <button
                  type="button"
                  onClick={onCycleRepeat}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                    repeatMode !== 'off' ? 'bg-[#E5A93C]/18 text-[#E5A93C]' : 'text-[#9BA3B0] hover:text-[#F4F2EE]'
                  }`}
                  aria-label="دووبارەکرن"
                >
                  {repeatMode === 'one' ? <Repeat1 size={19} /> : <Repeat size={19} />}
                </button>
              </div>

              {playbackMode === 'audio' && (
                <div className="flex items-center gap-3 px-2 pt-1">
                  <Volume2 size={17} className="shrink-0 text-[#9BA3B0]" />
                  <input
                    type="range"
                    dir="ltr"
                    min={0}
                    max={1}
                    step={0.02}
                    value={volume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    className="studio-slider flex-1"
                    style={{
                      background: `linear-gradient(to right, #E5A93C ${volume * 100}%, rgba(255,255,255,0.14) ${volume * 100}%)`,
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
