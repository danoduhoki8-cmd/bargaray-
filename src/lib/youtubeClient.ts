import type { YouTubeSearchVideo } from '../types';
import { apiUrl } from './api';
import { extractYouTubeId } from './youtube';

interface CapacitorHttpResponse {
  status: number;
  data: unknown;
  headers?: Record<string, string>;
}

interface CapacitorHttpPlugin {
  request(options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    responseType?: 'text' | 'json' | 'blob' | 'arraybuffer';
    connectTimeout?: number;
    readTimeout?: number;
  }): Promise<CapacitorHttpResponse>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      CapacitorHttp?: CapacitorHttpPlugin;
    };
  };
}

export function isNativePlatform(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') {
    return cap.isNativePlatform();
  }
  return false;
}

function getCapacitorHttp(): CapacitorHttpPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorWindow).Capacitor;
  return cap?.Plugins?.CapacitorHttp ?? null;
}

function parseDurationToSeconds(text: string): number {
  if (!text) return 0;
  const parts = text.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function extractBalancedJson(source: string, startIndex: number): string | null {
  if (source[startIndex] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(startIndex, i + 1);
      }
    }
  }
  return null;
}

function parseYtInitialData(html: string): Record<string, any> | null {
  const markers = [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
    'ytInitialData = ',
  ];

  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const jsonStart = html.indexOf('{', idx + marker.length);
    if (jsonStart === -1) continue;
    const jsonText = extractBalancedJson(html, jsonStart);
    if (!jsonText) continue;
    try {
      return JSON.parse(jsonText) as Record<string, any>;
    } catch {
      // Try next marker
    }
  }
  return null;
}

function readTextField(field: any): string {
  if (!field) return '';
  if (typeof field === 'string') return field;
  if (typeof field.simpleText === 'string') return field.simpleText;
  if (Array.isArray(field.runs)) {
    return field.runs.map((r: any) => String(r?.text || '')).join('');
  }
  return '';
}

function collectVideoItemsFromData(data: Record<string, any>, maxItems = 24): YouTubeSearchVideo[] {
  const items: YouTubeSearchVideo[] = [];
  const seenIds = new Set<string>();
  const stack: any[] = [data];

  while (stack.length > 0 && items.length < maxItems) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push(node[i]);
      }
      continue;
    }

    const renderer = node.videoRenderer || node.compactVideoRenderer || node.videoWithContextRenderer;
    if (renderer && typeof renderer.videoId === 'string') {
      const id = renderer.videoId;
      if (/^[a-zA-Z0-9_-]{11}$/.test(id) && !seenIds.has(id)) {
        seenIds.add(id);

        const title = (readTextField(renderer.title) || readTextField(renderer.headline) || 'بێ ناڤ')
          .trim()
          .slice(0, 180);
        const artist = (
          readTextField(renderer.ownerText) ||
          readTextField(renderer.longBylineText) ||
          readTextField(renderer.shortBylineText) ||
          'هونەرمەندێ نەناس'
        )
          .trim()
          .slice(0, 100);
        const durationText = (
          readTextField(renderer.lengthText) ||
          readTextField(renderer.thumbnailOverlays?.[0]?.thumbnailOverlayTimeStatusRenderer?.text) ||
          ''
        )
          .trim()
          .slice(0, 16);
        const viewCountText = (
          readTextField(renderer.shortViewCountText) ||
          readTextField(renderer.viewCountText) ||
          ''
        )
          .trim()
          .slice(0, 40);
        const publishedText = readTextField(renderer.publishedTimeText).trim().slice(0, 40);

        items.push({
          youtubeId: id,
          title,
          artist,
          durationText,
          durationSeconds: parseDurationToSeconds(durationText),
          viewCountText,
          publishedText,
          thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          watchUrl: `https://www.youtube.com/watch?v=${id}`,
        });
      }
    }

    const values = Object.values(node);
    for (let i = values.length - 1; i >= 0; i--) {
      if (values[i] && typeof values[i] === 'object') {
        stack.push(values[i]);
      }
    }
  }

  return items;
}

const nativeSearchCache = new Map<string, { expiresAt: number; items: YouTubeSearchVideo[] }>();
const SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;

async function searchYouTubeDirectlyOnDevice(
  query: string,
  sortByDate: boolean,
  bypassCache: boolean
): Promise<YouTubeSearchVideo[]> {
  const capHttp = getCapacitorHttp();
  if (!capHttp) {
    throw new Error('پەیوەندی ب یوتوبی نەهاتە کرن.');
  }

  const cacheKey = `${query.toLocaleLowerCase()}::${sortByDate ? 'date' : 'rel'}`;
  const cached = nativeSearchCache.get(cacheKey);
  if (!bypassCache && cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const spParam = sortByDate ? '&sp=CAI%3D' : '';
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${spParam}`;

  const res = await capHttp.request({
    url,
    method: 'GET',
    responseType: 'text',
    connectTimeout: 12000,
    readTimeout: 15000,
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'ku,ar,en-US;q=0.9,en;q=0.8',
      Accept: 'text/html,application/xhtml+xml',
    },
  });

  if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string') {
    throw new Error('پەیوەندی ب یوتوبی نەهاتە کرن، دوبارە هەوڵ بدە.');
  }

  const data = parseYtInitialData(res.data);
  if (!data) {
    throw new Error('ئەنجامێن یوتوبی نەهاتنە خواندن، لینکێ ڤیدیویێ ڕاستەوخۆ بنڤیسە.');
  }

  const items = collectVideoItemsFromData(data, 24);
  if (nativeSearchCache.size > 30) {
    const oldest = nativeSearchCache.keys().next().value;
    if (oldest) nativeSearchCache.delete(oldest);
  }
  nativeSearchCache.set(cacheKey, {
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    items,
  });

  return items;
}

export async function searchYouTubeVideos(
  queryText: string,
  options?: { latest?: boolean; refresh?: boolean }
): Promise<YouTubeSearchVideo[]> {
  const cleaned = queryText.trim() || 'سترانێن کوردی بادینی';
  const sortByDate = Boolean(options?.latest);
  const bypassCache = Boolean(options?.refresh);

  // Inside the standalone Android APK, query YouTube natively via CapacitorHttp
  // so search works directly without relying on an external proxy server.
  if (isNativePlatform() && getCapacitorHttp()) {
    return searchYouTubeDirectlyOnDevice(cleaned, sortByDate, bypassCache);
  }

  const params = new URLSearchParams({ q: cleaned });
  if (sortByDate) params.set('sort', 'date');
  if (bypassCache) params.set('refresh', '1');

  const res = await fetch(apiUrl(`/api/youtube/search?${params.toString()}`));
  const data = (await res.json()) as { items?: YouTubeSearchVideo[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'ئەنجام نەهاتنە دیتن، دوبارە هەوڵ بدە.');
  }
  return Array.isArray(data.items) ? data.items : [];
}

export interface YouTubeVideoInfoResult {
  youtubeId: string;
  title: string;
  artist: string;
  thumbnailUrl: string;
  watchUrl: string;
}

async function fetchOEmbedDirect(youtubeId: string): Promise<YouTubeVideoInfoResult> {
  const canonicalWatchUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
  const oEmbedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalWatchUrl)}&format=json`;
  const defaultThumb = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;

  const capHttp = getCapacitorHttp();
  let parsed: { title?: string; author_name?: string; thumbnail_url?: string } | null = null;

  if (isNativePlatform() && capHttp) {
    const res = await capHttp.request({
      url: oEmbedUrl,
      method: 'GET',
      responseType: 'json',
      connectTimeout: 10000,
      readTimeout: 10000,
      headers: { Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error('زانیاریێن ڤێ ڤیدیویێ نەهاتنە دیتن، دبیت تایبەت یان ژێبری بیت.');
    }
    parsed = typeof res.data === 'string' ? JSON.parse(res.data) : (res.data as any);
  } else {
    const res = await fetch(oEmbedUrl, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error('زانیاریێن ڤێ ڤیدیویێ نەهاتنە دیتن، دبیت تایبەت یان ژێبری بیت.');
    }
    parsed = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
  }

  return {
    youtubeId,
    title: (parsed?.title || 'بێ ناڤ').slice(0, 180),
    artist: (parsed?.author_name || 'هونەرمەندێ نەناس').slice(0, 100),
    thumbnailUrl:
      typeof parsed?.thumbnail_url === 'string' && parsed.thumbnail_url.startsWith('https://i.ytimg.com/')
        ? parsed.thumbnail_url
        : defaultThumb,
    watchUrl: canonicalWatchUrl,
  };
}

export async function fetchYouTubeVideoInfo(rawUrl: string): Promise<YouTubeVideoInfoResult> {
  const youtubeId = extractYouTubeId(rawUrl);
  if (!youtubeId) {
    throw new Error('ئەڤ لینکە نە لینکێ ڤیدیویەکا یوتوبی یە.');
  }

  if (isNativePlatform() && getCapacitorHttp()) {
    return fetchOEmbedDirect(youtubeId);
  }

  try {
    const res = await fetch(apiUrl(`/api/youtube/info?url=${encodeURIComponent(rawUrl)}`));
    const data = (await res.json()) as Partial<YouTubeVideoInfoResult> & { error?: string };
    if (!res.ok) {
      return await fetchOEmbedDirect(youtubeId);
    }
    return {
      youtubeId: data.youtubeId || youtubeId,
      title: data.title || 'ڤیدیویا یوتوبی',
      artist: data.artist || 'هوزانڤانێ نەناس',
      thumbnailUrl: data.thumbnailUrl || `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
      watchUrl: data.watchUrl || `https://www.youtube.com/watch?v=${youtubeId}`,
    };
  } catch {
    return fetchOEmbedDirect(youtubeId);
  }
}

export async function fetchThumbnailBlobForCache(youtubeId: string): Promise<Blob | null> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) return null;
  const directUrl = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;

  if (isNativePlatform()) {
    const capHttp = getCapacitorHttp();
    if (capHttp) {
      try {
        const res = await capHttp.request({
          url: directUrl,
          method: 'GET',
          responseType: 'blob',
          connectTimeout: 8000,
          readTimeout: 8000,
        });
        if (res.status >= 200 && res.status < 300 && typeof res.data === 'string' && res.data.length > 0) {
          const dataUrl = `data:image/jpeg;base64,${res.data}`;
          const converted = await fetch(dataUrl);
          return await converted.blob();
        }
      } catch {
        return null;
      }
    }
  }

  try {
    const res = await fetch(apiUrl(`/api/media/thumbnail?id=${encodeURIComponent(youtubeId)}`));
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 && blob.type.startsWith('image/') ? blob : null;
  } catch {
    return null;
  }
}

export async function downloadDirectMediaBlob(
  url: string,
  fallbackMime: string
): Promise<Blob | null> {
  const MAX_BYTES = 80 * 1024 * 1024;
  if (!/^https?:\/\//i.test(url)) return null;

  if (isNativePlatform()) {
    const capHttp = getCapacitorHttp();
    if (capHttp) {
      try {
        const res = await capHttp.request({
          url,
          method: 'GET',
          responseType: 'blob',
          connectTimeout: 15000,
          readTimeout: 60000,
        });
        if (res.status >= 200 && res.status < 300 && typeof res.data === 'string' && res.data.length > 0) {
          const ctHeader =
            res.headers?.['content-type'] ||
            res.headers?.['Content-Type'] ||
            fallbackMime;
          const mime = ctHeader.split(';')[0].trim() || fallbackMime;
          const dataUrl = `data:${mime};base64,${res.data}`;
          const converted = await fetch(dataUrl);
          const blob = await converted.blob();
          return blob.size > 0 && blob.size <= MAX_BYTES ? blob : null;
        }
      } catch {
        // Fallback to standard fetch below
      }
    }
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 && blob.size <= MAX_BYTES ? blob : null;
  } catch {
    return null;
  }
}

