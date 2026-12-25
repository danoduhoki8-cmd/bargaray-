import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production';
const PORT = isProduction ? Number(process.env.PORT || 3000) : 3000;

function extractYouTubeId(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (!['youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
    return null;
  }

  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (parsed.pathname === '/watch') {
    candidate = parsed.searchParams.get('v');
  } else {
    const match = parsed.pathname.match(/^\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/);
    candidate = match ? match[1] : null;
  }

  if (!candidate || !/^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
    return null;
  }
  return candidate;
}

function parseDurationToSeconds(text: string): number {
  if (!text) return 0;
  const parts = text.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

interface YouTubeSearchVideo {
  youtubeId: string;
  title: string;
  artist: string;
  durationText: string;
  durationSeconds: number;
  viewCountText: string;
  publishedText: string;
  thumbnailUrl: string;
  watchUrl: string;
}

const searchCache = new Map<string, { expiresAt: number; items: YouTubeSearchVideo[] }>();
const SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Live in-app YouTube website search route (zero mock data)
  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const query = (rawQuery || 'سترانێن کوردی بادینی').slice(0, 120);
    const sortByDate = req.query.sort === 'date';
    const bypassCache = req.query.refresh === '1';
    const cacheKey = `${query.toLocaleLowerCase()}::${sortByDate ? 'date' : 'rel'}`;

    const cached = searchCache.get(cacheKey);
    if (!bypassCache && cached && cached.expiresAt > Date.now()) {
      res.json({ query, items: cached.items });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const spParam = sortByDate ? '&sp=CAI%3D' : '';
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${spParam}`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'ku,ar,en-US;q=0.9,en;q=0.8',
        },
      });

      if (!response.ok) {
        res.status(502).json({ error: 'پەیوەندی ب یوتوبی نەهاتە کرن، دوبارە هەوڵ بدە.' });
        return;
      }

      const html = await response.text();
      const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
      if (!match) {
        res.status(502).json({ error: 'ئەنجامێن یوتوبی نەهاتنە خواندن، لینکێ ڤیدیویێ ڕاستەوخۆ بنڤیسە.' });
        return;
      }

      const data = JSON.parse(match[1]) as Record<string, any>;
      const sections: any[] =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents ?? [];

      const items: YouTubeSearchVideo[] = [];
      const seenIds = new Set<string>();

      for (const section of sections) {
        const contents: any[] = section?.itemSectionRenderer?.contents ?? [];
        for (const entry of contents) {
          const renderer = entry?.videoRenderer;
          if (!renderer || typeof renderer.videoId !== 'string') continue;
          const id = renderer.videoId;
          if (!/^[a-zA-Z0-9_-]{11}$/.test(id) || seenIds.has(id)) continue;
          seenIds.add(id);

          const title = String(
            renderer.title?.runs?.map((r: any) => r.text).join('') ||
              renderer.title?.simpleText ||
              'بێ ناڤ'
          ).slice(0, 180);

          const artist = String(
            renderer.ownerText?.runs?.[0]?.text ||
              renderer.longBylineText?.runs?.[0]?.text ||
              'هونەرمەندێ نەناس'
          ).slice(0, 100);

          const durationText = String(renderer.lengthText?.simpleText || '').slice(0, 16);
          const durationSeconds = parseDurationToSeconds(durationText);
          const viewCountText = String(
            renderer.shortViewCountText?.simpleText ||
              renderer.viewCountText?.simpleText ||
              ''
          ).slice(0, 40);
          const publishedText = String(renderer.publishedTimeText?.simpleText || '').slice(0, 40);

          items.push({
            youtubeId: id,
            title,
            artist,
            durationText,
            durationSeconds,
            viewCountText,
            publishedText,
            thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            watchUrl: `https://www.youtube.com/watch?v=${id}`,
          });

          if (items.length >= 24) break;
        }
        if (items.length >= 24) break;
      }

      if (searchCache.size > 40) {
        const oldestKey = searchCache.keys().next().value;
        if (oldestKey) searchCache.delete(oldestKey);
      }
      searchCache.set(cacheKey, {
        expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
        items,
      });

      res.json({ query, items });
    } catch {
      res.status(502).json({ error: 'پەیوەندی ب یوتوبی نەهاتە کرن، دوبارە هەوڵ بدە.' });
    } finally {
      clearTimeout(timer);
    }
  });

  // Real YouTube metadata lookup via YouTube's public oEmbed endpoint
  app.get('/api/youtube/info', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 500) {
      res.status(400).json({ error: 'تکایە لینکەکێ دروست یێ یوتوبی بنڤیسە.' });
      return;
    }

    const youtubeId = extractYouTubeId(rawUrl);
    if (!youtubeId) {
      res.status(400).json({ error: 'ئەڤ لینکە نە لینکێ ڤیدیویەکا یوتوبی یە.' });
      return;
    }

    const canonicalWatchUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
    const oEmbedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalWatchUrl)}&format=json`;
    const defaultThumb = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(oEmbedUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        res.status(404).json({
          error: 'زانیاریێن ڤێ ڤیدیویێ نەهاتنە دیتن، دبیت تایبەت یان ژێبری بیت.',
        });
        return;
      }

      const data = (await response.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };

      res.json({
        youtubeId,
        title: (data.title || 'بێ ناڤ').slice(0, 180),
        artist: (data.author_name || 'هونەرمەندێ نەناس').slice(0, 100),
        thumbnailUrl: typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://i.ytimg.com/')
          ? data.thumbnail_url
          : defaultThumb,
        watchUrl: canonicalWatchUrl,
      });
    } catch {
      res.status(502).json({
        error: 'پەیوەندی ب یوتوبی نەهاتە کرن، دوبارە هەوڵ بدە.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Strict allowlisted YouTube thumbnail proxy for offline IndexedDB/Cache storage
  app.get('/api/media/thumbnail', async (req: Request, res: Response) => {
    const youtubeId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) {
      res.status(400).json({ error: 'Invalid video ID' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const upstream = await fetch(`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`, {
        signal: controller.signal,
      });
      if (!upstream.ok) {
        res.status(404).end();
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(400).end();
        return;
      }
      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length > 2 * 1024 * 1024) {
        res.status(413).end();
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=2592000');
      res.send(buffer);
    } catch {
      res.status(502).end();
    } finally {
      clearTimeout(timer);
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  } else {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // In Vite 8 middleware mode behind a reverse proxy, /@vite/client still
    // attempts a WebSocket connection to port 24678 even with hmr: false.
    // Neutralize only the socket connect call while preserving all exports.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(/await wsTransport\.connect\(handlers\);/g, 'return;')
          .replace(
            /ws\.send\(JSON\.stringify\(data\)\);/g,
            'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
          );
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
