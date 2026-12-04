import { GoogleGenAI } from '@google/genai';
import { writeFileSync } from 'node:fs';

function buildWavHeader(pcmLength, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmLength, 40);
  return header;
}

const exhaustedDailyModels = new Set();

export function getTtsModelCandidates() {
  const primary = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  const fallbacks = (
    process.env.GEMINI_TTS_MODEL_FALLBACKS ||
    'gemini-3.1-flash-tts-preview,gemini-3.8-flash-tts'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([primary, ...fallbacks])].filter((m) => !exhaustedDailyModels.has(m));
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
      ? `${text}`
      : lang === 'ta'
        ? `${text}`
        : `${text}`;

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

      let wavBuf;
      if (mime.includes('wav')) {
        wavBuf = rawBuf;
      } else {
        // Default Gemini TTS inline audio is raw 16-bit signed LE PCM
        wavBuf = Buffer.concat([buildWavHeader(rawBuf.length, sampleRate, 1, 16), rawBuf]);
      }

      writeFileSync(outPath, wavBuf);
      const durationSec = Math.max(2.0, (wavBuf.length - 44) / (sampleRate * 2));
      return { path: outPath, durationSec, modelUsed: model };
    } catch (err) {
      lastError = err;
      if (String(err.message).includes('GenerateRequestsPerDay')) {
        exhaustedDailyModels.add(model);
      }
      console.warn(`[ttsService] model "${model}" failed: ${err.message}`);
    }
  }

  throw new Error(`All Gemini TTS models failed: ${lastError?.message || 'unknown error'}`);
}
