import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import archiver from 'archiver';
import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyzeScamInput } from './services/geminiAnalyzer.js';
import { renderCarousel, renderPosters, closeBrowser } from './services/htmlRenderer.js';
import { buildReel } from './services/reelBuilder.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../.env') });

const outputsDir = resolve(__dirname, '../outputs');
const samplesDir = resolve(__dirname, '../../samples');
mkdirSync(outputsDir, { recursive: true });

const app = express();
app.set('trust proxy', 1);
const port = Number(process.env.PORT || (process.env.SPACE_ID ? 7860 : 4000));
const corsOrigin = process.env.CORS_ORIGIN || '*';
const allowedOrigins = corsOrigin
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || corsOrigin === '*') return callback(null, true);
    const normalized = origin.replace(/\/+$/, '');
    if (
      allowedOrigins.includes(normalized) ||
      /^https:\/\/[a-z0-9-]+\.(?:vercel\.app|hf\.space)$/i.test(normalized) ||
      /^http:\/\/localhost(?::\d+)?$/i.test(normalized)
    ) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '2mb' }));
app.use('/outputs', express.static(outputsDir));
app.use('/samples', express.static(samplesDir));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function parseListField(val, fallback) {
  if (!val) return fallback;
  if (Array.isArray(val)) return val.filter(Boolean);
  try {
    const parsed = JSON.parse(val);
    if (Array.isArray(parsed)) return parsed.filter(Boolean);
  } catch {
    // comma-separated fallback
  }
  return String(val)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function createZipArchive(sourceDir, zipPath) {
  return new Promise((resolvePromise, rejectPromise) => {
    const output = createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    output.on('close', () => resolvePromise(zipPath));
    archive.on('error', rejectPromise);
    archive.pipe(output);
    archive.glob('**/*.{png,pdf,mp4,json,txt}', { cwd: sourceDir, ignore: ['*.zip'] });
    archive.finalize();
  });
}

app.get(['/', '/health', '/api/health'], (_req, res) => {
  res.json({
    ok: true,
    service: 'EnfoldAI Scam Studio',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'),
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
    ttsModel: process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts',
  });
});

app.get('/api/samples', (req, res) => {
  if (!existsSync(samplesDir)) return res.json({ samples: [] });
  const baseUrl = (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const dirs = readdirSync(samplesDir, { withFileTypes: true }).filter((d) => d.isDirectory());

  const samples = dirs
    .map((dir) => {
      const metaPath = resolve(samplesDir, dir.name, 'metadata.json');
      if (!existsSync(metaPath)) return null;
      const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      const assets = {};
      for (const [lang, pack] of Object.entries(meta.analysis?.languages || {})) {
        const samplePath = (file) => `${baseUrl}/samples/${dir.name}/${file}`;
        const carousel = (pack.carousel_slides || []).map((slide, i) => ({
          url: samplePath(`carousel_${lang}_slide_${String(i + 1).padStart(2, '0')}.png`),
          filename: `carousel_${lang}_slide_${String(i + 1).padStart(2, '0')}.png`,
          slide,
        }));
        const reelFile = `reel_${lang}.mp4`;
        assets[lang] = {
          alt_text: pack.alt_text,
          carousel,
          poster: {
            phoneUrl: samplePath(`poster_phone_${lang}.png`),
            a4PngUrl: samplePath(`poster_a4_${lang}.png`),
            a4PdfUrl: samplePath(`poster_a4_${lang}.pdf`),
          },
          reel: existsSync(resolve(samplesDir, dir.name, reelFile))
            ? { url: samplePath(reelFile), filename: reelFile }
            : undefined,
        };
      }
      return {
        slug: dir.name,
        inputType: meta.inputType,
        modelUsed: meta.modelUsed,
        analysis: meta.analysis,
        assets,
      };
    })
    .filter(Boolean);

  res.json({ samples });
});

app.post('/api/generate', upload.single('file'), async (req, res, next) => {
  try {
    const inputType = req.body.inputType || (req.file ? (req.file.mimetype.startsWith('audio/') ? 'audio' : 'image') : 'text');
    const text = req.body.text || '';
    const audience = req.body.audience || 'general';
    const languages = parseListField(req.body.languages, ['en', 'hi']).filter((l) => ['en', 'hi', 'ta'].includes(l));
    const formats = parseListField(req.body.formats, ['carousel', 'poster']);

    if (languages.length === 0) languages.push('en', 'hi');

    const requestedReelLang = String(req.body.reelLanguage || '').trim();
    const reelLanguage = languages.includes(requestedReelLang)
      ? requestedReelLang
      : languages.includes('hi')
        ? 'hi'
        : languages[0];

    if (req.file) {
      const isImage = req.file.mimetype.startsWith('image/');
      const isAudio = req.file.mimetype.startsWith('audio/') || req.file.mimetype === 'video/webm';
      if (!isImage && !isAudio) {
        return res.status(400).json({ error: 'Unsupported file type. Upload an image (PNG/JPG/WEBP) or audio (MP3/WAV/OGG/M4A/WEBM).' });
      }
      if (isImage && req.file.size > 8 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image must be 8 MB or smaller.' });
      }
      if (isAudio && req.file.size > 15 * 1024 * 1024) {
        return res.status(400).json({ error: 'Audio must be 15 MB or smaller.' });
      }
    }

    const { modelUsed, analysis } = await analyzeScamInput({
      inputType,
      text,
      fileBuffer: req.file?.buffer || null,
      mimeType: req.file?.mimetype || '',
      languages,
      audience,
    });

    const jobId = randomUUID().slice(0, 8);
    const jobDir = resolve(outputsDir, jobId);
    mkdirSync(jobDir, { recursive: true });

    const baseUrl = (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    const toUrl = (filename) => `${baseUrl}/outputs/${jobId}/${filename}`;

    const assetsByLang = {};
    for (const lang of languages) {
      const pack = analysis.languages[lang];
      const langAssets = { alt_text: pack.alt_text };

      if (formats.includes('carousel')) {
        const slides = await renderCarousel({ pack, lang, outDir: jobDir });
        langAssets.carousel = slides.map((s, idx) => ({
          url: toUrl(s.filename),
          filename: s.filename,
          bytes: s.bytes,
          slide: pack.carousel_slides[idx],
        }));
      }

      if (formats.includes('poster')) {
        const posters = await renderPosters({ pack, lang, outDir: jobDir });
        langAssets.poster = {
          phoneUrl: toUrl(posters.phone.filename),
          phoneBytes: posters.phone.bytes,
          a4PngUrl: toUrl(posters.a4Png.filename),
          a4PngBytes: posters.a4Png.bytes,
          a4PdfUrl: toUrl(posters.a4Pdf.filename),
        };
      }

      if (formats.includes('reel') && lang === reelLanguage) {
        try {
          const reel = await buildReel({ pack, lang, outDir: jobDir });
          langAssets.reel = {
            url: toUrl(reel.filename),
            filename: reel.filename,
            bytes: reel.bytes,
            durationSec: reel.durationSec,
            ttsModelUsed: reel.ttsModelUsed,
          };
        } catch (reelErr) {
          console.warn(`[reel ${lang} warning]`, reelErr.message);
          langAssets.reelError = reelErr.message;
        }
      }

      assetsByLang[lang] = langAssets;
    }

    writeFileSync(resolve(jobDir, 'metadata.json'), JSON.stringify({ modelUsed, audience, analysis }, null, 2));
    const zipFilename = `enfoldai-scam-pack-${jobId}.zip`;
    await createZipArchive(jobDir, resolve(jobDir, zipFilename));

    res.json({
      jobId,
      modelUsed,
      audience,
      analysis,
      assets: assetsByLang,
      zipUrl: toUrl(zipFilename),
    });
  } catch (err) {
    next(err);
  } finally {
    if (process.env.RENDER || process.env.NODE_ENV === 'production') {
      closeBrowser().catch(() => {});
    }
  }
});

app.use((err, _req, res, _next) => {
  console.error('[server error]', err);
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File too large (max 15 MB audio / 8 MB image).' });
  }
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const server = app.listen(port, () => {
  console.log(`EnfoldAI Scam Studio API running on http://localhost:${port}`);
});

server.setTimeout(180000);

process.on('SIGINT', async () => {
  await closeBrowser();
  process.exit(0);
});
