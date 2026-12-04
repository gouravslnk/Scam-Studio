import { chromium } from 'playwright';
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderCarouselSlideHtml } from '../templates/carouselSlide.js';
import { renderPosterHtml } from '../templates/poster.js';

sharp.cache(false);
sharp.concurrency(1);

let browserInstance = null;

export async function getBrowser() {
  if (!browserInstance || !browserInstance.isConnected()) {
    const launchArgs = [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-extensions',
      '--renderer-process-limit=1',
      '--js-flags=--max-old-space-size=192',
    ];
    try {
      browserInstance = await chromium.launch({ headless: true, args: launchArgs });
    } catch {
      try {
        browserInstance = await chromium.launch({ headless: true, channel: 'chrome', args: launchArgs });
      } catch {
        browserInstance = await chromium.launch({ headless: true, channel: 'msedge', args: launchArgs });
      }
    }
  }
  return browserInstance;
}

export async function closeBrowser() {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}

async function loadHtmlReady(page, html, width, height) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.evaluate(async () => {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolveTimeout) => setTimeout(resolveTimeout, 1500)),
    ]);
  });
}

async function renderHtmlToPng(page, html, width, height, outPath) {
  await loadHtmlReady(page, html, width, height);
  const rawBuffer = await page.screenshot({ type: 'png' });
  // Palette quantization (libimagequant) is memory-heavy on 2480x3508 A4; use fast zlib on large canvases
  const pngOpts =
    width >= 2000
      ? { compressionLevel: 9 }
      : { palette: true, quality: 85, compressionLevel: 9 };
  const compressed = await sharp(rawBuffer).png(pngOpts).toBuffer();
  writeFileSync(outPath, compressed);
  return { path: outPath, bytes: compressed.length };
}

export async function renderCarousel({ pack, lang, outDir }) {
  const browser = await getBrowser();
  const context = await browser.newContext({ viewport: { width: 1080, height: 1350 } });
  const page = await context.newPage();
  const slides = pack.carousel_slides || [];
  const results = [];

  try {
    for (let i = 0; i < slides.length; i++) {
      const html = renderCarouselSlideHtml({
        slide: slides[i],
        index: i,
        total: slides.length,
        scamLabel: pack.scam_label,
        lang,
        audience: pack.audience,
      });
      const filename = `carousel_${lang}_slide_${String(i + 1).padStart(2, '0')}.png`;
      const outPath = resolve(outDir, filename);
      const info = await renderHtmlToPng(page, html, 1080, 1350, outPath);
      results.push({ filename, ...info });
    }
  } finally {
    await context.close();
  }

  return results;
}

export async function renderPosters({ pack, lang, outDir }) {
  const browser = await getBrowser();
  const context = await browser.newContext();
  const page = await context.newPage();
  const outputs = {};

  try {
    // Phone poster (1080x1920)
    const phoneHtml = renderPosterHtml({
      poster: pack.poster,
      scamLabel: pack.scam_label,
      lang,
      audience: pack.audience,
      variant: 'phone',
    });
    const phoneFilename = `poster_phone_${lang}.png`;
    outputs.phone = {
      filename: phoneFilename,
      ...(await renderHtmlToPng(page, phoneHtml, 1080, 1920, resolve(outDir, phoneFilename))),
    };

    // A4 poster (1240x1754 PNG for low-RAM hosting + full-resolution vector A4 PDF)
    const a4Html = renderPosterHtml({
      poster: pack.poster,
      scamLabel: pack.scam_label,
      lang,
      audience: pack.audience,
      variant: 'a4',
    });
    const a4PngFilename = `poster_a4_${lang}.png`;
    outputs.a4Png = {
      filename: a4PngFilename,
      ...(await renderHtmlToPng(page, a4Html, 1240, 1754, resolve(outDir, a4PngFilename))),
    };

    const a4PdfFilename = `poster_a4_${lang}.pdf`;
    const a4PdfPath = resolve(outDir, a4PdfFilename);
    await page.pdf({
      path: a4PdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      scale: 0.64,
    });
    outputs.a4Pdf = { filename: a4PdfFilename, path: a4PdfPath };
  } finally {
    await context.close();
  }

  return outputs;
}
