import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '100kb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

interface CachedSearchResult {
  summary: string;
  sources: Array<{ url: string; title?: string }>;
  checkedAt: string;
  expiresAt: number;
}

const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const searchCache = new Map<string, CachedSearchResult>();

function getCachedResult(key: string): Omit<CachedSearchResult, 'expiresAt'> | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(key);
    return null;
  }
  return { summary: entry.summary, sources: entry.sources, checkedAt: entry.checkedAt };
}

function setCachedResult(key: string, value: Omit<CachedSearchResult, 'expiresAt'>) {
  if (searchCache.size >= 100) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(key, { ...value, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.post('/api/market-search', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Market web search is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const queryText = cleanText(req.body?.query, 120);
  const product = cleanText(req.body?.product, 80);
  const city = cleanText(req.body?.city, 40) || 'Dhaka';
  const lang = req.body?.lang === 'bn' ? 'bn' : 'en';

  const topic = queryText || product;
  if (!topic) {
    res.status(400).json({ error: 'Please provide a product or market query.' });
    return;
  }

  const cacheKey = `${lang}:${city.toLowerCase()}:${topic.toLowerCase()}`;
  const cached = getCachedResult(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  const prompt =
    lang === 'bn'
      ? `বাংলাদেশের ${city} শহরের বর্তমান "${topic}" এর সরকারি বা খুচরা বাজার দর খুঁজুন। টিসিবি (TCB), কৃষি বিপণন অধিদপ্তর (DAM), বা সাম্প্রতিক নির্ভরযোগ্য বাংলাদেশি সংবাদ উৎস থেকে সর্বশেষ দামের পরিসীমা (বাংলাদেশি টাকা ৳) এবং সংক্ষিপ্ত মন্তব্য ৩–৪টি পরিষ্কার বাক্যে বাংলায় দিন। পুরনো বা অনিশ্চিত হলে স্পষ্টভাবে উল্লেখ করুন।`
      : `Search for the latest official or retail market price of "${topic}" in ${city}, Bangladesh. Check Trading Corporation of Bangladesh (TCB), Department of Agricultural Marketing (DAM), and recent reliable Bangladeshi news sources. Give a concise 3–4 sentence plain-text summary with the price range in Bangladeshi taka (৳), approximate date/timeframe if reported, and any note on uncertainty.`;

  try {
    let interaction;
    try {
      interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          lang === 'bn'
            ? 'আপনি একজন সংক্ষিপ্ত, তথ্যনির্ভর বাংলাদেশি বাজার দর গবেষক। শুধু নির্ভরযোগ্য ওয়েব উৎসের তথ্য দিন; কোনো কাল্পনিক দাম বলবেন না।'
            : 'You are a concise, factual Bangladesh market price researcher. Report only what recent web sources state, include approximate dates when available, and never invent prices.',
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    } catch (firstErr) {
      const status = (firstErr as { status?: number })?.status;
      if (status === 502 || status === 503) {
        await new Promise((r) => setTimeout(r, 800));
        interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction:
            lang === 'bn'
              ? 'আপনি একজন সংক্ষিপ্ত, তথ্যনির্ভর বাংলাদেশি বাজার দর গবেষক। শুধু নির্ভরযোগ্য ওয়েব উৎসের তথ্য দিন; কোনো কাল্পনিক দাম বলবেন না।'
              : 'You are a concise, factual Bangladesh market price researcher. Report only what recent web sources state, include approximate dates when available, and never invent prices.',
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        });
      } else {
        throw firstErr;
      }
    }

    const summary = interaction.output_text?.trim() || '';
    const sourcesByUrl = new Map<string, { url: string; title?: string }>();

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !sourcesByUrl.has(ann.url)) {
                sourcesByUrl.set(ann.url, { url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    if (!summary) {
      res.status(502).json({ error: 'No summary was returned from the search lookup.' });
      return;
    }

    const result = {
      summary,
      sources: Array.from(sourcesByUrl.values()).slice(0, 6),
      checkedAt: new Date().toISOString(),
    };
    setCachedResult(cacheKey, result);
    res.json(result);
  } catch (error) {
    console.error('Market search error:', error);
    const status =
      typeof (error as { status?: number })?.status === 'number'
        ? (error as { status: number }).status
        : 500;
    const msg =
      status === 429
        ? 'Search quota limit reached. Please wait a moment and try again, or select a billing-enabled API key in Settings > Secrets.'
        : status === 403 || status === 401
          ? 'Please verify GEMINI_API_KEY in Settings > Secrets.'
          : 'Could not retrieve live market prices right now.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
  }
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function start() {
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(import.meta.dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Market Rates server listening on http://localhost:${PORT}`);
  });
}

void start();
