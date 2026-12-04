import { GoogleGenAI } from '@google/genai';
import { execFile } from 'node:child_process';
import { statSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function buildWavHeader(pcmLength, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmLength, 40);
  return header;
}

// Track temporarily exhausted models (15 min cooldown) so we don't repeat 429s unnecessarily
const cooldownUntil = new Map();

export function getTtsModelCandidates() {
  const primary = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  const fallbacks = (
    process.env.GEMINI_TTS_MODEL_FALLBACKS ||
    'gemini-3.1-flash-tts-preview,gemini-3.8-flash-tts'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const now = Date.now();
  return [...new Set([primary, ...fallbacks])].filter((m) => (cooldownUntil.get(m) || 0) <= now);
}

async function synthesizeWindowsFallbackWav(text, outPath) {
  if (process.platform !== 'win32') return null;
  const safeText = String(text).replace(/'/g, "''").replace(/[\r\n]+/g, ' ');
  const psScript = `
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]
    $synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
    $op = $synth.SynthesizeTextToStreamAsync('${safeText}')
    $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.IsGenericMethod })[0].MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
    $stream = $asTask.Invoke($null, @($op)).GetAwaiter().GetResult()
    $reader = New-Object System.IO.BinaryReader($stream.AsStreamForRead())
    $bytes = $reader.ReadBytes([int]$stream.Size)
    [System.IO.File]::WriteAllBytes('${outPath.replace(/'/g, "''")}', $bytes)
  `;
  await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    timeout: 20000,
  });
  const bytes = statSync(outPath).size;
  // WinRT SpeechSynthesizer outputs 16kHz 16-bit mono WAV
  const durationSec = Math.max(2.5, (bytes - 44) / (16000 * 2));
  return { path: outPath, durationSec, modelUsed: 'windows-local-tts-fallback' };
}

export async function synthesizeSpeechToWav({ text, lang = 'en', outPath }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 30000 } });
  const voiceName = lang === 'hi' ? 'Kore' : 'Aoede';
  const languageCode = lang === 'hi' ? 'hi-IN' : lang === 'ta' ? 'ta-IN' : 'en-IN';
  const promptText =
    lang === 'hi'
      ? `Read clearly and calmly in natural Indian Hindi: ${text}`
      : lang === 'ta'
        ? `Read clearly and calmly in natural Tamil: ${text}`
        : `Read clearly and calmly in natural Indian English: ${text}`;

  const candidates = getTtsModelCandidates();
  let lastError;

  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
            languageCode,
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part?.inlineData?.data) {
        throw new Error(`No audio data returned by ${model}`);
      }

      const rawBuf = Buffer.from(part.inlineData.data, 'base64');
      const mime = (part.inlineData.mimeType || '').toLowerCase();
      const rateMatch = mime.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;

      const wavBuf = mime.includes('wav')
        ? rawBuf
        : Buffer.concat([buildWavHeader(rawBuf.length, sampleRate, 1, 16), rawBuf]);

      writeFileSync(outPath, wavBuf);
      const durationSec = Math.max(2.0, (wavBuf.length - 44) / (sampleRate * 2));
      return { path: outPath, durationSec, modelUsed: model };
    } catch (err) {
      lastError = err;
      if (String(err.message).includes('GenerateRequestsPerDay') || String(err.message).includes('429')) {
        cooldownUntil.set(model, Date.now() + 15 * 60 * 1000);
      }
      console.warn(`[ttsService] model "${model}" failed: ${err.message}`);
    }
  }

  // Local Windows TTS fallback for English if Gemini TTS free-tier quota is exhausted
  if (lang === 'en') {
    try {
      const localRes = await synthesizeWindowsFallbackWav(text, outPath);
      if (localRes) return localRes;
    } catch (fallbackErr) {
      console.warn('[ttsService] local Windows fallback failed:', fallbackErr.message);
    }
  }

  throw new Error(
    lastError?.message
      ? `Gemini TTS quota/rate limit reached (${lastError.message.slice(0, 120)}...)`
      : 'Gemini TTS free-tier daily quota temporarily exhausted. Please retry in ~20 min or view pre-generated reels in Samples.'
  );
}
