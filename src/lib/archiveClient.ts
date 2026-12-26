import { isNativePlatform } from './youtubeClient';

export interface ArchiveSearchItem {
  identifier: string;
  title: string;
  artist: string;
  downloads: number;
  thumbnailUrl: string;
}

export interface ArchiveMp3Track {
  fileName: string;
  title: string;
  artist: string;
  mp3Url: string;
  durationSeconds: number;
  sizeBytes: number;
}

interface CapacitorHttpPlugin {
  request(options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    responseType?: 'text' | 'json' | 'blob' | 'arraybuffer';
    connectTimeout?: number;
    readTimeout?: number;
  }): Promise<{ status: number; data: unknown }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    Plugins?: {
      CapacitorHttp?: CapacitorHttpPlugin;
    };
  };
}

function getCapacitorHttp(): CapacitorHttpPlugin | null {
  if (typeof window === 'undefined') return null;
  return (window as CapacitorWindow).Capacitor?.Plugins?.CapacitorHttp ?? null;
}

async function fetchJson<T>(url: string): Promise<T> {
  const capHttp = getCapacitorHttp();
  if (isNativePlatform() && capHttp) {
    const res = await capHttp.request({
      url,
      method: 'GET',
      responseType: 'json',
      connectTimeout: 12000,
      readTimeout: 15000,
      headers: { Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error('پەیوەندی ب سەرچاوەیێ MP3 نەهاتە کرن، دوبارە هەوڵ بدە.');
    }
    return (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as T;
  }

  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error('پەیوەندی ب سەرچاوەیێ MP3 نەهاتە کرن، دوبارە هەوڵ بدە.');
  }
  return (await res.json()) as T;
}

function normalizeCreator(raw: unknown): string {
  if (Array.isArray(raw)) {
    const first = raw.find((item) => typeof item === 'string' && item.trim());
    return typeof first === 'string' ? first.trim().slice(0, 100) : 'هونەرمەندێ نەناس';
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim().slice(0, 100);
  }
  return 'هونەرمەندێ نەناس';
}

function parseLengthSeconds(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Math.round(Number(trimmed));
  }
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + Math.round(parts[2]);
  if (parts.length === 2) return parts[0] * 60 + Math.round(parts[1]);
  return 0;
}

function cleanTrackTitle(fileName: string, metaTitle?: string): string {
  if (metaTitle && metaTitle.trim()) return metaTitle.trim().slice(0, 160);
  const withoutExt = fileName.split('/').pop()?.replace(/\.mp3$/i, '') || fileName;
  return withoutExt.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'سترانا MP3';
}

export async function searchArchiveAudio(
  queryText: string,
  options?: { rawLucene?: boolean }
): Promise<ArchiveSearchItem[]> {
  const cleaned = queryText.trim() || '"kurdish song" OR "kurdish music" OR "dengbej"';
  const queryBody = options?.rawLucene
    ? cleaned
    : cleaned.replace(/["\\]/g, ' ').trim();
  const lucene = `(${queryBody}) AND mediatype:audio AND format:("VBR MP3" OR "MP3")`;
  const params = new URLSearchParams({
    q: lucene,
    'sort[]': 'downloads desc',
    rows: '20',
    output: 'json',
  });
  params.append('fl[]', 'identifier');
  params.append('fl[]', 'title');
  params.append('fl[]', 'creator');
  params.append('fl[]', 'downloads');

  const url = `https://archive.org/advancedsearch.php?${params.toString()}`;
  const data = await fetchJson<{
    response?: {
      docs?: Array<{
        identifier?: string;
        title?: string;
        creator?: string | string[];
        downloads?: number;
      }>;
    };
  }>(url);

  const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
  return docs
    .filter((doc) => typeof doc.identifier === 'string' && doc.identifier.length > 0)
    .map((doc) => {
      const identifier = String(doc.identifier);
      return {
        identifier,
        title: (typeof doc.title === 'string' ? doc.title.trim() : identifier).slice(0, 180),
        artist: normalizeCreator(doc.creator),
        downloads: typeof doc.downloads === 'number' ? doc.downloads : 0,
        thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
      };
    });
}

export async function resolveArchiveMp3Tracks(
  item: ArchiveSearchItem
): Promise<ArchiveMp3Track[]> {
  const url = `https://archive.org/metadata/${encodeURIComponent(item.identifier)}`;
  const data = await fetchJson<{
    files?: Array<{
      name?: string;
      format?: string;
      title?: string;
      artist?: string;
      creator?: string;
      length?: string | number;
      size?: string | number;
    }>;
  }>(url);

  const files = Array.isArray(data?.files) ? data.files : [];
  const mp3Files = files.filter((file) => {
    const name = String(file.name || '').toLowerCase();
    return name.endsWith('.mp3');
  });

  // Sort original MP3 files first and limit to 20 tracks so UI stays fast
  mp3Files.sort((a, b) => {
    const aOrig = String(a.format || '').includes('VBR MP3') || String(a.format || '').includes('MP3') ? 0 : 1;
    const bOrig = String(b.format || '').includes('VBR MP3') || String(b.format || '').includes('MP3') ? 0 : 1;
    return aOrig - bOrig;
  });

  return mp3Files.slice(0, 20).map((file) => {
    const fileName = String(file.name || '');
    const encodedPath = fileName
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/');
    const sizeRaw = typeof file.size === 'string' ? Number(file.size) : Number(file.size || 0);
    return {
      fileName,
      title: cleanTrackTitle(fileName, file.title),
      artist: (file.artist || file.creator || item.artist || 'هونەرمەندێ نەناس').trim().slice(0, 100),
      mp3Url: `https://archive.org/download/${encodeURIComponent(item.identifier)}/${encodedPath}`,
      durationSeconds: parseLengthSeconds(file.length),
      sizeBytes: Number.isFinite(sizeRaw) ? sizeRaw : 0,
    };
  });
}
