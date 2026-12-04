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

function renderSilentVideoFromFrames(framesWithDurations, listFilePath, audioPath, finalOutPath) {
  const lines = [];
  for (const item of framesWithDurations) {
    const safePath = item.framePath.replace(/\\/g, '/').replace(/'/g, "'\\''");
    lines.push(`file '${safePath}'`);
    lines.push(`duration ${item.durationSec.toFixed(2)}`);
  }
  // ffmpeg concat demuxer requires the last file repeated once without duration
  const lastSafePath = framesWithDurations[framesWithDurations.length - 1].framePath
    .replace(/\\/g, '/')
    .replace(/'/g, "'\\''");
  lines.push(`file '${lastSafePath}'`);
  writeFileSync(listFilePath, lines.join('\n'));

  return new Promise((resolvePromise, rejectPromise) => {
    ffmpeg()
      .input(listFilePath)
      .inputOptions(['-f concat', '-safe 0'])
      .input(audioPath)
      .outputOptions([
        '-c:v libx264',
        '-pix_fmt yuv420p',
        '-r 24',
        '-c:a aac',
        '-b:a 96k',
        '-ar 24000',
        '-crf 28',
        '-preset ultrafast',
        '-shortest',
        '-movflags +faststart',
      ])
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

  try {
    // 1. Generate ONE continuous voiceover per reel (saves 5x Gemini TTS quota!)
    const fullScript = scenes.map((s) => s.narration.trim()).join(' ... ');
    const audioPath = resolve(tmpDir, `voice_${lang}.wav`);
    const tts = await synthesizeSpeechToWav({
      text: fullScript,
      lang,
      outPath: audioPath,
    });
    if (tts.durationSec < 15 || tts.durationSec > 45) {
      throw new Error(`Reel voiceover is ${tts.durationSec.toFixed(1)}s; the track requires 15–45 seconds.`);
    }

    // 2. Render all caption frames via Playwright & split total duration proportionally
    const weights = scenes.map((s) => Math.max(8, s.narration.trim().length));
    const totalWeight = weights.reduce((a, b) => a + b, 0);

    const framesWithDurations = [];
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      const frameHtml = renderReelFrameHtml({
        scene,
        index: i,
        total: scenes.length,
        scamLabel: pack.scam_label,
        lang,
        audience: pack.audience,
      });

      const framePath = resolve(tmpDir, `frame_${i}.png`);
      await page.setViewportSize({ width: 720, height: 1280 });
      await page.setContent(frameHtml, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.evaluate(async () => {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolveTimeout) => setTimeout(resolveTimeout, 1500)),
        ]);
      });
      const rawPng = await page.screenshot({ type: 'png' });
      const compressed = await sharp(rawPng).png({ palette: true, compressionLevel: 9 }).toBuffer();
      writeFileSync(framePath, compressed);

      const durationSec = Math.max(2.0, (tts.durationSec * weights[i]) / totalWeight);
      framesWithDurations.push({ framePath, durationSec });
    }

    const reelFilename = `reel_${lang}.mp4`;
    const finalPath = resolve(outDir, reelFilename);
    await renderSilentVideoFromFrames(
      framesWithDurations,
      resolve(tmpDir, 'frames.txt'),
      audioPath,
      finalPath
    );

    const bytes = statSync(finalPath).size;
    return {
      filename: reelFilename,
      path: finalPath,
      bytes,
      durationSec: tts.durationSec,
      ttsModelUsed: tts.modelUsed,
    };
  } finally {
    await context.close();
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
