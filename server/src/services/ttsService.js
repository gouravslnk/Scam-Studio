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

// Track temporarily rate-limited models (15 min cooldown)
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

async function synthesizeWithLiveApi({ ai, text, lang, outPath, model = 'gemini-4-live' }) {
  const voiceName = lang === 'hi' ? 'Kore' : 'Aoede';
  const langLabel = lang === 'hi' ? 'Hindi' : lang === 'ta' ? 'Tamil' : 'Indian English';

  const pcmBuffer = await new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let settled = false;
    let sessionRef = null;

    const finish = (err, data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sessionRef?.close?.();
      } catch {
        // ignore close errors
      }
      if (err) rejectPromise(err);
      else resolvePromise(data);
    };

    const timer = setTimeout(() => {
      if (chunks.length > 0) {
        finish(null, Buffer.concat(chunks));
      } else {
        finish(new Error(`Live TTS (${model}) timed out`));
      }
    }, 25000);

    ai.live
      .connect({
        model,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction: {
            parts: [
              {
                text: `You are a calm public-safety voiceover narrator. Read aloud verbatim ONLY the exact ${langLabel} script provided by the user. Do not add any greeting, intro, commentary, or extra words.`,
              },
            ],
          },
        },
        callbacks: {
          onopen: () => {},
          onmessage: (msg) => {
            const parts = msg.serverContent?.modelTurn?.parts || [];
            for (const p of parts) {
              if (p.inlineData?.data) {
                chunks.push(Buffer.from(p.inlineData.data, 'base64'));
              }
            }
            if (msg.serverContent?.turnComplete) {
              const combined = Buffer.concat(chunks);
              if (combined.length === 0) {
                finish(new Error(`Live TTS (${model}) returned empty audio`));
              } else {
                finish(null, combined);
              }
            }
          },
          onerror: (err) => finish(new Error(err?.message || `Live TTS (${model}) error`)),
          onclose: (ev) => {
            if (!settled) {
              const combined = Buffer.concat(chunks);
              if (combined.length > 0) finish(null, combined);
              else finish(new Error(ev?.reason || `Live TTS (${model}) closed early`));
            }
          },
        },
      })
      .then((session) => {
        sessionRef = session;
        session.sendRealtimeInput({ text });
      })
      .catch((err) => finish(err));
  });

  const wavBuf = Buffer.concat([buildWavHeader(pcmBuffer.length, 24000, 1, 16), pcmBuffer]);
  writeFileSync(outPath, wavBuf);
  const durationSec = Math.max(2.0, pcmBuffer.length / (24000 * 2));
  return { path: outPath, durationSec, modelUsed: model };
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

  // 1. Try dedicated Gemini TTS models first (when free-tier RPD is available)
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

  // 2. Unlimited-quota Gemini Live API audio fallback (works for EN, HI, TA!)
  for (const liveModel of ['gemini-4-live', 'gemini-3.8-live']) {
    try {
      return await synthesizeWithLiveApi({ ai, text, lang, outPath, model: liveModel });
    } catch (liveErr) {
      lastError = liveErr;
      console.warn(`[ttsService] live model "${liveModel}" failed: ${liveErr.message}`);
    }
  }

  // 3. Offline Windows SpeechSynthesizer fallback (English)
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
      ? `TTS failed (${lastError.message.slice(0, 120)})`
      : 'Voice synthesis temporarily unavailable.'
  );
}
