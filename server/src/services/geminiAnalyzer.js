import { GoogleGenAI, Type } from '@google/genai';
import { createHash } from 'node:crypto';
import { sanitizeAnalysisResult, sanitizeText } from './safetySanitizer.js';

const analysisCache = new Map();

export function getGeminiApiKeys() {
  const raw = [process.env.GEMINI_API_KEYS || '', process.env.GEMINI_API_KEY || '']
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter((k) => k && k !== 'your_gemini_api_key_here');
  return [...new Set(raw)];
}

const AUDIENCE_GUIDANCE = {
  general: 'Indian families and WhatsApp users of all ages; clear, warm, practical tone.',
  seniors: 'Older adults (50-70); calm, reassuring, zero tech jargon, emphasize pausing and calling family.',
  students: 'College students & young job seekers; highlight fake internships, task jobs, loan apps, and UPI traps.',
  shopkeepers: 'Small shopkeepers & merchants; highlight fake QR payments, fake soundbox alerts, and UPI collect requests.',
};

const LANGUAGE_INSTRUCTIONS = {
  en: 'Simple, everyday Indian English with short sentences.',
  hi: 'Plain, conversational everyday Hindi in Devanagari script (not stiff Sanskritized Hindi). Use simple words people speak at home.',
  ta: 'Plain, everyday conversational Tamil in Tamil script.',
};

function buildLanguagePackSchema(lang) {
  return {
    type: Type.OBJECT,
    properties: {
      scam_label: { type: Type.STRING, description: `Short 2-4 word scam name in ${lang}` },
      hook: { type: Type.STRING, description: `Urgent, curiosity-sparking hook under 9 words in ${lang}` },
      target_audience_label: { type: Type.STRING, description: `Who is targeted, 2-5 words in ${lang}` },
      warning_signs: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: `2 to 4 clear red flags in ${lang}`,
      },
      carousel_slides: {
        type: Type.ARRAY,
        description: `5 content slides (slide 1 = hook, slides 2-5 = warning signs and safe habit). Do NOT add a helpline slide; code appends it. Each slide body MUST be 10 words or fewer.`,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: `Short 2-word slide heading in ${lang}` },
            body: { type: Type.STRING, description: `One clear complete sentence, strictly <= 8 words in ${lang}` },
            icon: {
              type: Type.STRING,
              description: 'Pick one icon tag: alert, lock, link, phone, clock, shield, money, qr, badge',
            },
          },
          propertyOrdering: ['title', 'body', 'icon'],
        },
      },
      poster: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING, description: `Punchy poster headline <= 6 words in ${lang}` },
          subhead: { type: Type.STRING, description: `1 short line <= 9 words in ${lang}` },
          warnings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: `Exactly 3 short warning lines (each <= 10 words) in ${lang}`,
          },
        },
        propertyOrdering: ['headline', 'subhead', 'warnings'],
      },
      reel_scenes: {
        type: Type.ARRAY,
        description: `4 short video scenes (total ~20-30s spoken). Do NOT include the final helpline CTA scene; code appends it.`,
        items: {
          type: Type.OBJECT,
          properties: {
            narration: { type: Type.STRING, description: `1 natural spoken sentence (8-14 words) in ${lang}` },
            caption: { type: Type.STRING, description: `Large on-screen caption <= 8 words in ${lang}` },
            visualTag: {
              type: Type.STRING,
              description: 'Pick one visual tag: alert, lock, link, phone, clock, shield, money, qr, badge',
            },
          },
          propertyOrdering: ['narration', 'caption', 'visualTag'],
        },
      },
      alt_text: {
        type: Type.STRING,
        description: `Accessible screen-reader summary of the scam warning in ${lang}`,
      },
    },
    propertyOrdering: [
      'scam_label',
      'hook',
      'target_audience_label',
      'warning_signs',
      'carousel_slides',
      'poster',
      'reel_scenes',
      'alt_text',
    ],
  };
}

function buildResponseSchema(languages) {
  const langProperties = {};
  for (const lang of languages) {
    langProperties[lang] = buildLanguagePackSchema(lang);
  }

  return {
    type: Type.OBJECT,
    properties: {
      scam_type: { type: Type.STRING, description: 'Classified scam category (e.g., Digital Arrest, Fake KYC SMS, Courier Scam, Task/Job Scam, UPI Collect Scam, QR Scam, Investment Scam)' },
      target_audience: { type: Type.STRING, description: 'Who this scam targets' },
      warning_signs: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2 to 4 concrete warning signs in English',
      },
      languages: {
        type: Type.OBJECT,
        properties: langProperties,
        propertyOrdering: languages,
      },
    },
    propertyOrdering: ['scam_type', 'target_audience', 'warning_signs', 'languages'],
  };
}

function buildSystemInstruction(languages, audience) {
  const langLines = languages
    .map((l) => `- "${l}": ${LANGUAGE_INSTRUCTIONS[l] || 'Clear everyday language.'}`)
    .join('\n');

  return `You are EnfoldAI Scam Studio, an Indian public-safety educator creating WhatsApp-shareable scam warnings.

AUDIENCE PRESET (${audience}):
${AUDIENCE_GUIDANCE[audience] || AUDIENCE_GUIDANCE.general}

LANGUAGES TO GENERATE:
${langLines}

STRICT ACCURACY & SAFETY RULES:
1. Classify the scam accurately (e.g., Digital Arrest, Fake KYC SMS, Courier/Parcel Scam, UPI Collect/Refund, Task/Job Scam, Loan App, Fake Customs, QR Scam, Investment Scam).
2. If the scam is a "Digital Arrest" or fake police/CBI/ED/court video-call threat, explicitly state that NO real police, CBI, or court ever arrests or interrogates anyone over video call.
3. NEVER output real person names, phone numbers, UPI IDs, bank account numbers, Aadhaar/PAN, or brand logos. Replace them with generic terms like "a caller", "a bank", "a courier company", "a number".
4. NEVER include clickable URLs or raw scam links. If referencing a fake link pattern, describe it generically ("a fake lookalike link").
5. Explain warning signs ONLY. Never explain how to carry out or replicate a scam.
6. Zero victim-blaming and zero stereotypes. Never say "you should have known" or "foolish"; say "scammers pretend to be..." or "watch out for...".
7. Keep text ultra-short and scannable: every carousel slide body MUST be <= 10 words, poster headline <= 6 words, reel captions <= 8 words.
8. Do NOT invent your own helpline numbers; the system appends official help (1930, cybercrime.gov.in, Chakshu on sancharsaathi.gov.in).`;
}

export function getModelCandidates() {
  const primary = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
  const envFallbacks = (
    process.env.GEMINI_MODEL_FALLBACKS ||
    'gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3-flash-preview'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const builtInFallbacks = [
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
  ];

  return [...new Set([primary, ...envFallbacks, ...builtInFallbacks])].filter(
    (m) => m !== 'gemini-2.5-flash'
  );
}

export async function analyzeScamInput({
  inputType = 'text',
  text = '',
  fileBuffer = null,
  mimeType = '',
  languages = ['en', 'hi'],
  audience = 'general',
}) {
  const apiKeys = getGeminiApiKeys();
  if (apiKeys.length === 0) {
    throw new Error('GEMINI_API_KEY (or GEMINI_API_KEYS) is not configured');
  }

  const parts = [];
  const safeText = sanitizeText(text);

  if (inputType === 'image' && fileBuffer) {
    parts.push({
      text: 'Analyze this scam screenshot/image (message, fake site, QR, or job offer). Extract the scam pattern without reproducing any personal names, numbers, UPI IDs, or logos.',
    });
    parts.push({
      inlineData: {
        mimeType: mimeType || 'image/png',
        data: fileBuffer.toString('base64'),
      },
    });
    if (safeText) {
      parts.push({ text: `Additional context from user: ${safeText}` });
    }
  } else if (inputType === 'audio' && fileBuffer) {
    parts.push({
      text: 'Listen to this scam call recording or voice note. Identify the scam tactic, warning signs, and produce accessible awareness packs without any real names or phone numbers.',
    });
    parts.push({
      inlineData: {
        mimeType: mimeType || 'audio/mp3',
        data: fileBuffer.toString('base64'),
      },
    });
    if (safeText) {
      parts.push({ text: `Additional context from user: ${safeText}` });
    }
  } else {
    if (!safeText) {
      throw new Error('Please provide scam text, news/advisory content, or an image/audio file.');
    }
    parts.push({
      text: `Analyze this scam message, story, or advisory and generate the awareness packs:\n\n${safeText}`,
    });
  }

  const cacheHash = createHash('sha256')
    .update(JSON.stringify({ inputType, safeText, languages, audience }))
    .update(fileBuffer || Buffer.alloc(0))
    .digest('hex');

  if (analysisCache.has(cacheHash)) {
    return analysisCache.get(cacheHash);
  }

  const systemInstruction = buildSystemInstruction(languages, audience);
  const responseJsonSchema = buildResponseSchema(languages);
  const candidates = getModelCandidates();

  let lastError;
  for (const apiKey of apiKeys) {
    const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 30000 } });
    for (const model of candidates) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseJsonSchema,
            temperature: 0.3,
          },
        });

        const parsed = JSON.parse(response.text);
        const safe = sanitizeAnalysisResult(parsed, languages, audience);
        const result = { modelUsed: model, analysis: safe };
        if (analysisCache.size >= 50) {
          const oldestKey = analysisCache.keys().next().value;
          analysisCache.delete(oldestKey);
        }
        analysisCache.set(cacheHash, result);
        return result;
      } catch (err) {
        lastError = err;
        console.warn(`[geminiAnalyzer] model "${model}" failed: ${err.message}`);
      }
    }
  }

  throw new Error(`All Gemini models failed: ${lastError?.message || 'unknown error'}`);
}
