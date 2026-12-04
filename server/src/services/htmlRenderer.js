import { chromium } from 'playwright';
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderCarouselSlideHtml } from '../templates/carouselSlide.js';
import { renderPosterHtml } from '../templates/poster.js';

let browserInstance = null;

export async function getBrowser() {
  if (!browserInstance || !browserInstance.isConnected()) {
    const launchArgs = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'];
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

async function renderHtmlToPng(page, html, width, height, outPath) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const rawBuffer = await page.screenshot({ type: 'png' });
  const compressed = await sharp(rawBuffer)
    .png({ palette: true, quality: 85, compressionLevel: 9 })
    .toBuffer();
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

    // A4 poster (2480x3508 PNG + printable A4 PDF)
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
      ...(await renderHtmlToPng(page, a4Html, 2480, 3508, resolve(outDir, a4PngFilename))),
    };

    // Also render A4 grayscale preview check
    const a4PdfFilename = `poster_a4_${lang}.pdf`;
    const a4PdfPath = resolve(outDir, a4PdfFilename);
    await page.setViewportSize({ width: 2480, height: 3508 });
    await page.setContent(a4Html, { waitUntil: 'load', timeout: 15000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.pdf({
      path: a4PdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      scale: 0.32,
    });
    outputs.a4Pdf = { filename: a4PdfFilename, path: a4PdfPath };
  } finally {
    await context.close();
  }

  return outputs;
}
