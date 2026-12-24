export type AppTab = 'home' | 'songs' | 'videos';
export type SongsViewMode = 'folders' | 'mixed';
export type MediaType = 'audio' | 'video';
export type MediaSourceType = 'youtube' | 'direct' | 'local';

// Constraints synchronized with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  displayNameMaxLength: 120,
  emailMaxLength: 200,
  urlMaxLength: 600,
  folderNameMinLength: 1,
  folderNameMaxLength: 100,
  titleMinLength: 1,
  titleMaxLength: 180,
  artistMinLength: 1,
  artistMaxLength: 100,
  youtubeIdMaxLength: 20,
  fileNameMaxLength: 200,
  mimeTypeMaxLength: 100,
  maxDurationSeconds: 86400,
} as const;

export interface ArtistFolder {
  id: string;
  ownerId: string;
  name: string;
  coverUrl: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MediaItem {
  id: string;
  ownerId: string;
  type: MediaType;
  sourceType: MediaSourceType;
  title: string;
  artist: string;
  folderId: string; // Required for audio songs, empty string for videos
  youtubeId: string;
  sourceUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  fileName: string;
  mimeType: string;
  hasLocalBlob: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface YouTubeMetadata {
  youtubeId: string;
  title: string;
  artist: string;
  thumbnailUrl: string;
  watchUrl: string;
}

export interface YouTubeSearchVideo extends YouTubeMetadata {
  durationText: string;
  durationSeconds: number;
  viewCountText: string;
  publishedText: string;
}

export interface DownloadDraft {
  sourceType: MediaSourceType;
  mediaType: MediaType;
  title: string;
  artist: string;
  folderName: string;
  youtubeId: string;
  sourceUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  file: File | null;
}

export const HERO_BACKDROP_SRC = '/src/assets/images/hero_studio_backdrop_1798144953932.jpg';
export const EMPTY_SONGS_SRC = '/src/assets/images/empty_songs_art_1798144954232.jpg';
export const EMPTY_VIDEOS_SRC = '/src/assets/images/empty_videos_art_1798144954912.jpg';
export const APP_ICON_SRC = '/pwa-192x192.png';
