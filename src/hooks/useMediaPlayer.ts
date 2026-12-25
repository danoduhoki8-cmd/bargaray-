import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../types';
import { getMediaBlob } from '../lib/offlineDb';
import { shuffleArray } from '../lib/youtube';
import {
  stopMediaNotification,
  subscribeNativeMediaActions,
  updateMediaNotification,
} from '../lib/nativeBridge';

export type RepeatMode = 'off' | 'all' | 'one';

export function useMediaPlayer(storedBlobIds: Set<string>, isOnline: boolean) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  const [queue, setQueue] = useState<MediaItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isShuffleOn, setIsShuffleOn] = useState(false);
  const [playbackMode, setPlaybackMode] = useState<'audio' | 'youtube-embed' | 'none'>('none');
  const [playbackNotice, setPlaybackNotice] = useState<string | null>(null);

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  const revokeObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  const loadTrack = useCallback(
    async (track: MediaItem, autoPlay = true) => {
      setPlaybackNotice(null);
      setCurrentTime(0);
      setDuration(track.durationSeconds || 0);

      const audio = audioRef.current;
      if (!audio) return;

      // Priority 1: Always check local offline blob stored in IndexedDB first
      // (works 100% offline + background even if storedBlobIds is still refreshing!)
      const record = await getMediaBlob(track.id);
      if (record && record.blob) {
        revokeObjectUrl();
        const fallbackMime =
          record.mimeType ||
          track.mimeType ||
          (track.type === 'video' ? 'video/mp4' : 'audio/mpeg');
        const playableBlob =
          record.blob.type && record.blob.type.length > 0
            ? record.blob
            : new Blob([record.blob], { type: fallbackMime });
        const url = URL.createObjectURL(playableBlob);
        activeObjectUrlRef.current = url;
        audio.src = url;
        audio.load();
        setPlaybackMode('audio');
        if (autoPlay) {
          audio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              setIsPlaying(false);
              setPlaybackNotice('ئەڤ فایلە نەهاتە لێدان. فایلا MP3 دووبارە زێدە بکە.');
            });
        }
        return;
      }

      // Priority 2: Direct HTTPS audio stream URL
      if (track.sourceType === 'direct' && track.sourceUrl) {
        if (!isOnline) {
          setPlaybackMode('none');
          setIsPlaying(false);
          setPlaybackNotice('ئەڤ سترانە ل سەر ئامیرەی نەهاتیە هەڵگرتن و نوکە خەت نینە.');
          return;
        }
        revokeObjectUrl();
        audio.src = track.sourceUrl;
        audio.load();
        setPlaybackMode('audio');
        if (autoPlay) {
          audio.play().then(() => setIsPlaying(true)).catch(() => {
            setIsPlaying(false);
            setPlaybackNotice('نەهاتە لێدان. تکایە فایلا MP3 ژ ئامیرەی گرێبدە.');
          });
        }
        return;
      }

      // Priority 3: YouTube online embed stream
      if (track.sourceType === 'youtube' && track.youtubeId) {
        audio.pause();
        audio.src = '';
        revokeObjectUrl();
        if (!isOnline) {
          setPlaybackMode('none');
          setIsPlaying(false);
          setPlaybackNotice('ئەڤ سترانە ژ یوتوبی یە. بو لێدانا بێ خەت، فایلا MP3 ژ ئامیرەی پێڤە گرێبدە.');
          return;
        }
        setPlaybackMode('youtube-embed');
        setIsPlaying(autoPlay);
        return;
      }

      // Fallback when local file exists only on another device
      audio.pause();
      audio.src = '';
      revokeObjectUrl();
      setPlaybackMode('none');
      setIsPlaying(false);
      setPlaybackNotice('فایلا ڤێ سترانێ ل سەر ئامیرەیێ دی هاتیە هەڵگرتن، دووبارە فایلا وێ لێرە زێدە بکە.');
    },
    [isOnline, revokeObjectUrl]
  );

  const playTrack = useCallback(
    (track: MediaItem, newQueue?: MediaItem[]) => {
      const targetQueue = newQueue && newQueue.length > 0 ? newQueue : [track];
      const finalQueue = isShuffleOn
        ? [track, ...shuffleArray(targetQueue.filter((item) => item.id !== track.id))]
        : targetQueue;
      const idx = finalQueue.findIndex((item) => item.id === track.id);
      setQueue(finalQueue);
      setCurrentIndex(idx >= 0 ? idx : 0);
      loadTrack(track, true);
    },
    [isShuffleOn, loadTrack]
  );

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (playbackMode === 'youtube-embed') {
      setIsPlaying((prev) => !prev);
      return;
    }
    const audio = audioRef.current;
    if (!audio || playbackMode !== 'audio') return;
    if (audio.paused) {
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentTrack, playbackMode]);

  const playNext = useCallback(() => {
    if (queue.length === 0) return;
    if (repeatMode === 'one' && currentTrack && playbackMode === 'audio' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
      return;
    }
    let nextIdx = currentIndex + 1;
    if (nextIdx >= queue.length) {
      if (repeatMode === 'all' || isShuffleOn) {
        nextIdx = 0;
      } else {
        setIsPlaying(false);
        return;
      }
    }
    setCurrentIndex(nextIdx);
    loadTrack(queue[nextIdx], true);
  }, [currentIndex, currentTrack, isShuffleOn, loadTrack, playbackMode, queue, repeatMode]);

  const playPrevious = useCallback(() => {
    if (queue.length === 0) return;
    const audio = audioRef.current;
    if (playbackMode === 'audio' && audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const prevIdx = currentIndex - 1 < 0 ? queue.length - 1 : currentIndex - 1;
    setCurrentIndex(prevIdx);
    loadTrack(queue[prevIdx], true);
  }, [currentIndex, loadTrack, playbackMode, queue]);

  const seek = useCallback(
    (timeSec: number) => {
      const audio = audioRef.current;
      if (!audio || playbackMode !== 'audio') return;
      const clamped = Math.max(0, Math.min(timeSec, audio.duration || duration || 0));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      if (currentTrack) {
        void updateMediaNotification({
          title: currentTrack.title,
          artist: currentTrack.artist || 'BARGARAY',
          artworkUrl: currentTrack.thumbnailUrl || '',
          positionMs: Math.round(clamped * 1000),
          durationMs: Math.round((audio.duration || duration || 0) * 1000),
          isPlaying: !audio.paused,
        });
      }
    },
    [currentTrack, duration, playbackMode]
  );

  const updateVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolume(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffleOn((prev) => !prev);
  }, []);

  const clearPlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = '';
    }
    revokeObjectUrl();
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setPlaybackMode('none');
    setPlaybackNotice(null);
    setCurrentTime(0);
    setDuration(0);
    void stopMediaNotification();
  }, [revokeObjectUrl]);

  // Attach persistent HTML5 <audio> element listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (repeatMode === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => undefined);
      } else {
        playNext();
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [playNext, repeatMode, volume]);

  // Keep refs to latest playback handlers so native Android notification actions never go stale
  const actionsRef = useRef({
    playTrack,
    togglePlay,
    playNext,
    playPrevious,
    clearPlayer,
    isPlaying,
    playbackMode,
    currentTrack,
  });
  actionsRef.current = {
    playTrack,
    togglePlay,
    playNext,
    playPrevious,
    clearPlayer,
    isPlaying,
    playbackMode,
    currentTrack,
  };

  useEffect(() => {
    return subscribeNativeMediaActions((action) => {
      const state = actionsRef.current;
      if (!state.currentTrack) return;
      if (action === 'next') {
        state.playNext();
      } else if (action === 'previous') {
        state.playPrevious();
      } else if (action === 'stop') {
        state.clearPlayer();
      } else if (action === 'play') {
        const audio = audioRef.current;
        if (state.playbackMode === 'audio' && audio) {
          audio.play().then(() => setIsPlaying(true)).catch(() => undefined);
        } else if (!state.isPlaying) {
          state.togglePlay();
        }
      } else if (action === 'pause') {
        const audio = audioRef.current;
        if (state.playbackMode === 'audio' && audio) {
          audio.pause();
          setIsPlaying(false);
        } else if (state.isPlaying) {
          state.togglePlay();
        }
      }
    });
  }, []);

  // Push track metadata, artwork, duration & playing state to Android foreground notification service
  const hadTrackRef = useRef(false);
  useEffect(() => {
    if (!currentTrack) {
      if (hadTrackRef.current) {
        hadTrackRef.current = false;
        void stopMediaNotification();
      }
      return;
    }
    hadTrackRef.current = true;
    const audioPosSec = audioRef.current?.currentTime ?? currentTime;
    const totalSec = duration || currentTrack.durationSeconds || 0;
    void updateMediaNotification({
      title: currentTrack.title,
      artist: currentTrack.artist || 'BARGARAY',
      artworkUrl: currentTrack.thumbnailUrl || '',
      positionMs: Math.round(Math.max(0, audioPosSec) * 1000),
      durationMs: Math.round(Math.max(0, totalSec) * 1000),
      isPlaying,
    });
  }, [currentTrack, duration, isPlaying]);

  // Browser Media Session API for background & lock-screen playback controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: 'BARGARAY',
        artwork: currentTrack.thumbnailUrl
          ? [{ src: currentTrack.thumbnailUrl, sizes: '480x360', type: 'image/jpeg' }]
          : [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      if (
        playbackMode === 'audio' &&
        typeof navigator.mediaSession.setPositionState === 'function' &&
        duration > 0
      ) {
        navigator.mediaSession.setPositionState({
          duration,
          playbackRate: 1,
          position: Math.min(duration, Math.max(0, currentTime)),
        });
      }
      navigator.mediaSession.setActionHandler('play', () => {
        if (!actionsRef.current.isPlaying) actionsRef.current.togglePlay();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (actionsRef.current.isPlaying) actionsRef.current.togglePlay();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => actionsRef.current.playPrevious());
      navigator.mediaSession.setActionHandler('nexttrack', () => actionsRef.current.playNext());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seek(details.seekTime);
        }
      });
    } catch {
      // Some older webviews do not support all mediaSession actions
    }
  }, [currentTrack, currentTime, duration, isPlaying, playbackMode, seek]);

  useEffect(() => {
    return () => {
      revokeObjectUrl();
    };
  }, [revokeObjectUrl]);

  return {
    audioRef,
    queue,
    currentTrack,
    currentIndex,
    isPlaying,
    currentTime,
    duration,
    volume,
    repeatMode,
    isShuffleOn,
    playbackMode,
    playbackNotice,
    playTrack,
    togglePlay,
    playNext,
    playPrevious,
    seek,
    updateVolume,
    cycleRepeat,
    toggleShuffle,
    clearPlayer,
  };
}
