import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import archiver from 'archiver';
import { randomUUID } from 'node:crypto';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyzeScamInput } from './services/geminiAnalyzer.js';
import { renderCarousel, renderPosters, getBrowser, closeBrowser } from './services/htmlRenderer.js';
import { buildReel } from './services/reelBuilder.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../.env') });

const outputsDir = resolve(__dirname, '../outputs');
mkdirSync(outputsDir, { recursive: true });

const app = express();
const port = Number(process.env.PORT || 4000);
const corsOrigin = process.env.CORS_ORIGIN || '*';

app.use(cors({ origin: corsOrigin === '*' ? true : corsOrigin.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '2mb' }));
app.use('/outputs', express.static(outputsDir));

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

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'EnfoldAI Scam Studio',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'),
    model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    ttsModel: process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts',
  });
});

app.post('/api/generate', upload.single('file'), async (req, res, next) => {
  try {
    const inputType = req.body.inputType || (req.file ? (req.file.mimetype.startsWith('audio/') ? 'audio' : 'image') : 'text');
    const text = req.body.text || '';
    const audience = req.body.audience || 'general';
    const languages = parseListField(req.body.languages, ['en', 'hi']).filter((l) => ['en', 'hi', 'ta'].includes(l));
    const formats = parseListField(req.body.formats, ['carousel', 'poster']);

    if (languages.length === 0) languages.push('en', 'hi');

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

      if (formats.includes('reel')) {
        try {
          const reel = await buildReel({ pack, lang, outDir: jobDir });
          langAssets.reel = {
            url: toUrl(reel.filename),
            filename: reel.filename,
            bytes: reel.bytes,
            durationSec: reel.durationSec,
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
  getBrowser().catch((err) => console.warn('[playwright warmup warning]', err.message));
});

server.setTimeout(180000);

process.on('SIGINT', async () => {
  await closeBrowser();
  process.exit(0);
});
