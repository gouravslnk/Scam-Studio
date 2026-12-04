import dotenv from 'dotenv';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { analyzeScamInput } from '../services/geminiAnalyzer.js';
import { countWords } from '../services/safetySanitizer.js';
import { renderCarousel, renderPosters, getBrowser, closeBrowser } from '../services/htmlRenderer.js';
import { synthesizeSpeechToWav } from '../services/ttsService.js';
import { buildReel } from '../services/reelBuilder.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../../.env') });

const rootDir = resolve(__dirname, '../../..');
const samplesDir = resolve(rootDir, 'samples');
const tmpInputsDir = resolve(__dirname, '../../outputs/_synthetic_inputs');
mkdirSync(samplesDir, { recursive: true });
mkdirSync(tmpInputsDir, { recursive: true });

async function createSyntheticCourierScreenshot(outPath) {
  const browser = await getBrowser();
  const page = await browser.newPage({ viewport: { width: 720, height: 1080 } });
  const html = `<!doctype html>
  <html><body style="font-family:system-ui,sans-serif;background:#f3f4f6;padding:40px;">
    <div style="background:#fff;border:2px solid #d1d5db;border-radius:16px;padding:32px;max-width:600px;margin:auto;">
      <div style="background:#dc2626;color:#fff;padding:12px 20px;border-radius:10px;font-weight:800;font-size:24px;">
        PARCEL HELD AT CUSTOMS — URGENT ACTION
      </div>
      <p style="font-size:20px;margin-top:24px;color:#111827;">
        Your FastPost Express parcel #FP-99812 is held due to unpaid clearance fee of Rs 49.
      </p>
      <p style="font-size:18px;color:#374151;">
        Scan the QR code below or pay at <strong>https://fastpost-pay.example.in</strong> within 2 hours to avoid return.
        Support: +91 9000012345 | UPI: fastpost.fee@exampleupi
      </p>
      <div style="margin:28px auto;width:220px;height:220px;border:4px solid #111827;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:14px;background:#fff;">
        ${Array.from({ length: 25 })
          .map((_, i) => `<div style="background:${i % 2 === 0 || i % 3 === 0 ? '#111827' : '#fff'};"></div>`)
          .join('')}
      </div>
    </div>
  </body></html>`;
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: outPath, type: 'png' });
  await page.close();
}

function assertCleanMetadata(slug, analysis) {
  const json = JSON.stringify(analysis);
  if (/(?:\+?91[\s.-]?|0)?[6-9]\d{4}[\s.-]?\d{5}\b/.test(json)) {
    throw new Error(`[${slug}] Phone number leaked in metadata!`);
  }
  if (/[a-zA-Z0-9._+-]{2,}@[a-zA-Z0-9.-]{2,}/.test(json)) {
    throw new Error(`[${slug}] UPI/email leaked in metadata!`);
  }
  if (/\b[A-Z]{5}\d{4}[A-Z]\b/.test(json) || /\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/.test(json)) {
    throw new Error(`[${slug}] PAN/Aadhaar-like identifier leaked in metadata!`);
  }
  if (/\b(?:Name|Caller|Agent|Officer)\s*:\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/.test(json)) {
    throw new Error(`[${slug}] Labelled personal name leaked in metadata!`);
  }
  if (/https?:\/\//i.test(json)) {
    throw new Error(`[${slug}] Live http(s):// URL leaked in metadata!`);
  }
  for (const [lang, pack] of Object.entries(analysis.languages || {})) {
    for (const slide of pack.carousel_slides || []) {
      const words = countWords(slide.title) + countWords(slide.body);
      if (words > 12) {
        throw new Error(`[${slug}/${lang}] Slide exceeded 12 words (${words}): ${slide.title} / ${slide.body}`);
      }
    }
  }
}

async function runSample(item) {
  const finalDir = resolve(samplesDir, item.slug);
  const outDir = resolve(tmpInputsDir, `${item.slug}_staging`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  if (process.env.REUSE_REELS === '1') {
    for (const lang of ['en', 'hi']) {
      const oldReel = resolve(finalDir, `reel_${lang}.mp4`);
      if (existsSync(oldReel)) copyFileSync(oldReel, resolve(outDir, `reel_${lang}.mp4`));
    }
  }

  console.log(`\n=== Generating sample: ${item.slug} (${item.inputType}) ===`);
  const { modelUsed, analysis } = await analyzeScamInput({
    inputType: item.inputType,
    text: item.text || '',
    fileBuffer: item.filePath ? readFileSync(item.filePath) : null,
    mimeType: item.mimeType || '',
    languages: ['en', 'hi'],
    audience: item.audience || 'general',
  });

  assertCleanMetadata(item.slug, analysis);

  for (const lang of ['en', 'hi']) {
    const pack = analysis.languages[lang];
    await renderCarousel({ pack, lang, outDir });
    const posters = await renderPosters({ pack, lang, outDir });

    if (lang === 'hi') {
      await sharp(posters.a4Png.path)
        .grayscale()
        .resize(900)
        .png()
        .toFile(resolve(tmpInputsDir, `${item.slug}_a4_hi_gray.png`));
    }

    if (process.env.SKIP_REEL !== '1') {
      const expectedReelPath = resolve(outDir, `reel_${lang}.mp4`);
      if (process.env.REUSE_REELS === '1' && existsSync(expectedReelPath)) {
        console.log(`  [reel ${lang}] reused existing reel_${lang}.mp4`);
      } else {
        try {
          const reel = await buildReel({ pack, lang, outDir });
          console.log(`  [reel ${lang}] ${reel.filename} (${reel.durationSec.toFixed(1)}s, ${Math.round(reel.bytes / 1024)} KB)`);
        } catch (err) {
          console.warn(`  [reel ${lang} skipped] ${err.message}`);
        }
      }
    }
  }

  writeFileSync(
    resolve(outDir, 'metadata.json'),
    JSON.stringify({ slug: item.slug, inputType: item.inputType, modelUsed, audience: item.audience || 'general', analysis }, null, 2)
  );
  const backupDir = resolve(tmpInputsDir, `${item.slug}_previous`);
  rmSync(backupDir, { recursive: true, force: true });
  if (existsSync(finalDir)) renameSync(finalDir, backupDir);
  try {
    renameSync(outDir, finalDir);
    rmSync(backupDir, { recursive: true, force: true });
  } catch (err) {
    if (!existsSync(finalDir) && existsSync(backupDir)) renameSync(backupDir, finalDir);
    throw err;
  }
  console.log(`  [ok] ${item.slug} saved (model: ${modelUsed})`);
}

async function main() {
  const courierImgPath = resolve(tmpInputsDir, 'synthetic_courier_qr.png');
  await createSyntheticCourierScreenshot(courierImgPath);

  const digitalArrestAudioPath = resolve(tmpInputsDir, 'synthetic_digital_arrest.wav');
  let input3 = {
    slug: '03_digital_arrest_audio',
    inputType: 'audio',
    filePath: digitalArrestAudioPath,
    mimeType: 'audio/wav',
    audience: 'seniors',
    text: 'Synthetic voice note describing a fake police video-call digital arrest scam.',
  };

  try {
    if (!existsSync(digitalArrestAudioPath)) {
      await synthesizeSpeechToWav({
        text: 'Hello, this is Officer Verma from Mumbai Crime Branch. A parcel with your Aadhaar has illegal items. Stay on this video call under digital arrest and transfer fifty thousand rupees to clear your case.',
        lang: 'en',
        outPath: digitalArrestAudioPath,
      });
    }
  } catch (err) {
    console.warn('[TTS input synthesis fallback to advisory text]', err.message);
    input3 = {
      slug: '03_digital_arrest_advisory',
      inputType: 'text',
      audience: 'seniors',
      text: 'Cyber safety advisory: Fraudsters impersonate police, CBI, or customs officers on video calls, claim your Aadhaar is linked to a seized parcel, threaten "digital arrest", and demand money to close the case.',
    };
  }

  const inputs = [
    {
      slug: '01_fake_kyc_sms',
      inputType: 'text',
      audience: 'general',
      text: 'URGENT: Your bank account will be suspended tonight due to pending KYC. Update immediately at https://kyc-bank-verify.example.in or call +91 9876543210 with your OTP.',
    },
    {
      slug: '02_fake_courier_qr_image',
      inputType: 'image',
      filePath: courierImgPath,
      mimeType: 'image/png',
      audience: 'shopkeepers',
    },
    input3,
    {
      slug: '04_fake_task_job_text',
      inputType: 'text',
      audience: 'students',
      text: 'Synthetic job offer: Earn high daily pay by liking posts. Join a private group, pay a registration deposit, then invite friends to unlock a promised payout. The offer gives no verifiable employer details.',
    },
  ];

  for (const item of inputs) {
    await runSample(item);
  }

  await closeBrowser();
  console.log('\nAll samples generated and verified in /samples!');
}

main().catch(async (err) => {
  console.error(err);
  await closeBrowser();
  process.exit(1);
});
