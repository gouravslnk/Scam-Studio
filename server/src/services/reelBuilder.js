import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import sharp from 'sharp';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getBrowser } from './htmlRenderer.js';
import { renderReelFrameHtml } from '../templates/reelFrame.js';
import { synthesizeSpeechToWav } from './ttsService.js';

const ffmpegBinary = process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg';
ffmpeg.setFfmpegPath(ffmpegBinary);

function renderSegmentMp4(imagePath, audioPath, durationSec, outSegmentPath) {
  return new Promise((resolvePromise, rejectPromise) => {
    ffmpeg()
      .input(imagePath)
      .loop(durationSec)
      .input(audioPath)
      .outputOptions([
        '-c:v libx264',
        '-tune stillimage',
        '-pix_fmt yuv420p',
        '-c:a aac',
        '-b:a 96k',
        '-ar 24000',
        '-crf 28',
        '-preset veryfast',
        '-shortest',
      ])
      .save(outSegmentPath)
      .on('end', () => resolvePromise(outSegmentPath))
      .on('error', rejectPromise);
  });
}

function concatSegments(segmentPaths, listFilePath, finalOutPath) {
  const listContent = segmentPaths.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n');
  writeFileSync(listFilePath, listContent);

  return new Promise((resolvePromise, rejectPromise) => {
    ffmpeg()
      .input(listFilePath)
      .inputOptions(['-f concat', '-safe 0'])
      .outputOptions(['-c copy', '-movflags +faststart'])
      .save(finalOutPath)
      .on('end', () => resolvePromise(finalOutPath))
      .on('error', rejectPromise);
  });
}

export async function buildReel({ pack, lang, outDir }) {
  const scenes = pack.reel_scenes || [];
  if (scenes.length === 0) throw new Error('No reel scenes to render.');

  const tmpDir = resolve(outDir, `_reel_tmp_${lang}`);
  mkdirSync(tmpDir, { recursive: true });

  const browser = await getBrowser();
  const context = await browser.newContext({ viewport: { width: 720, height: 1280 } });
  const page = await context.newPage();

  const segmentPaths = [];
  let totalDuration = 0;

  try {
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      const frameHtml = renderReelFrameHtml({
        scene,
        index: i,
        total: scenes.length,
        scamLabel: pack.scam_label,
        lang,
      });

      const framePath = resolve(tmpDir, `frame_${i}.png`);
      await page.setViewportSize({ width: 720, height: 1280 });
      await page.setContent(frameHtml, { waitUntil: 'load', timeout: 15000 });
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      const rawPng = await page.screenshot({ type: 'png' });
      const compressed = await sharp(rawPng).png({ palette: true, compressionLevel: 9 }).toBuffer();
      writeFileSync(framePath, compressed);

      const audioPath = resolve(tmpDir, `voice_${i}.wav`);
      const tts = await synthesizeSpeechToWav({
        text: scene.narration,
        lang,
        outPath: audioPath,
      });
      totalDuration += tts.durationSec;

      const segmentPath = resolve(tmpDir, `seg_${i}.mp4`);
      await renderSegmentMp4(framePath, audioPath, tts.durationSec, segmentPath);
      segmentPaths.push(segmentPath);
    }

    const reelFilename = `reel_${lang}.mp4`;
    const finalPath = resolve(outDir, reelFilename);
    await concatSegments(segmentPaths, resolve(tmpDir, 'concat.txt'), finalPath);

    const bytes = statSync(finalPath).size;
    return {
      filename: reelFilename,
      path: finalPath,
      bytes,
      durationSec: totalDuration,
    };
  } finally {
    await context.close();
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
