export const OFFICIAL_HELP = {
  en: {
    slideTitle: 'Help',
    slideBody: 'Call 1930, cybercrime.gov.in, or Chakshu on sancharsaathi.gov.in.',
    posterLabel: 'REPORT IMMEDIATELY',
    posterLines: [
      'Call 1930 (Cyber Helpline)',
      'Report at cybercrime.gov.in',
      'Flag calls/SMS on Chakshu (sancharsaathi.gov.in)',
    ],
    reelLine: 'Stay safe. Report scam calls on Chakshu and dial 1930 or visit cybercrime.gov.in.',
    reelCaption: 'Dial 1930 | cybercrime.gov.in | Chakshu',
  },
  hi: {
    slideTitle: 'मदद',
    slideBody: '1930 कॉल करें, cybercrime.gov.in या चक्षु (sancharsaathi.gov.in) पर बताएं।',
    posterLabel: 'तुरंत शिकायत करें',
    posterLines: [
      'हेल्पलाइन 1930 पर कॉल करें',
      'cybercrime.gov.in पर रिपोर्ट करें',
      'चक्षु (sancharsaathi.gov.in) पर संदिग्ध कॉल/SMS बताएं',
    ],
    reelLine: 'सतर्क रहें। संदिग्ध कॉल की शिकायत चक्षु पर करें और तुरंत 1930 या cybercrime.gov.in पर रिपोर्ट करें।',
    reelCaption: '1930 पर कॉल करें | cybercrime.gov.in | चक्षु',
  },
  ta: {
    slideTitle: 'உதவி',
    slideBody: '1930, cybercrime.gov.in அல்லது சக்ஷு (sancharsaathi.gov.in) அணுகவும்.',
    posterLabel: 'உடனே புகாரளிக்கவும்',
    posterLines: [
      '1930 (சைபர் உதவி எண்) அழைக்கவும்',
      'cybercrime.gov.in தளத்தில் புகார் செய்யவும்',
      'சக்ஷு (sancharsaathi.gov.in) மூலம் தெரிவிக்கவும்',
    ],
    reelLine: 'பாதுகாப்பாக இருங்கள். 1930 எண்ணை அழைக்கவும் அல்லது cybercrime.gov.in மற்றும் சக்ஷுவில் புகாரளிக்கவும்.',
    reelCaption: '1930 | cybercrime.gov.in | சக்ஷு',
  },
};

const ALLOWED_DOMAINS = new Set(['cybercrime.gov.in', 'sancharsaathi.gov.in']);

const UNSAFE_HOWTO_PATTERNS = [
  /how to (?:run|execute|build|create|set up|deploy) (?:this |a )?scam/gi,
  /step[- ]by[- ]step (?:guide|instructions) to (?:scam|phish|steal|spoof)/gi,
  /(?:download|install)\s+(?:anydesk|teamviewer|quicksupport|rustdesk|apk)/gi,
];

const VICTIM_BLAMING_PATTERNS = [
  /\byou should have known\b/gi,
  /\byour fault\b/gi,
  /\bhow could you fall for\b/gi,
  /\bonly foolish people\b/gi,
];

export function countWords(text = '') {
  const cleaned = String(text).trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function enforceMaxWords(text = '', maxWords = 12) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return words.slice(0, maxWords).join(' ').replace(/[,;:\-]+$/, '');
}

export function defangLinks(text = '') {
  let out = String(text);

  // Defang full http/https URLs unless allowed official domain
  out = out.replace(/https?:\/\/([a-zA-Z0-9.-]+)(\/[^\s<>"']*)?/gi, (match, host, path = '') => {
    const cleanHost = host.toLowerCase().replace(/^www\./, '');
    if (ALLOWED_DOMAINS.has(cleanHost)) {
      return `${cleanHost}${path}`;
    }
    const proto = match.toLowerCase().startsWith('https') ? 'hxxps://' : 'hxxp://';
    const defangedHost = host.replace(/\./g, '[.]');
    return `${proto}${defangedHost}${path}`;
  });

  // Defang bare domains (e.g. fake-sbi.in, bit.ly/abc) except allowed official domains
  out = out.replace(
    /\b([a-zA-Z0-9-]{2,}(?:\.[a-zA-Z0-9-]{2,})+)\b(\/[^\s<>"']*)?/g,
    (match, domain, path = '') => {
      const lower = domain.toLowerCase().replace(/^www\./, '');
      if (ALLOWED_DOMAINS.has(lower)) return match;
      // Avoid touching decimal numbers like 1.5 or version numbers
      if (/^\d+(?:\.\d+)+$/.test(domain)) return match;
      // Require plausible TLD (letters only, >=2 chars)
      const parts = domain.split('.');
      const tld = parts[parts.length - 1];
      if (!/^[a-zA-Z]{2,10}$/.test(tld)) return match;
      return `${domain.replace(/\./g, '[.]')}${path}`;
    }
  );

  return out;
}

export function sanitizeText(raw = '') {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);

  // Strip HTML tags completely so clickable <a> tags can never appear
  text = text.replace(/<[^>]*>/g, ' ');

  // Remove UPI IDs & email addresses (before phone/domain matching)
  text = text.replace(/\b[a-zA-Z0-9._+-]{2,}@[a-zA-Z0-9.-]{2,}\b/g, '[redacted-id]');

  // Remove PAN-like identifiers (ABCDE1234F)
  text = text.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[redacted-id]');

  // Remove Aadhaar-like 12-digit grouped numbers (e.g. 1234 5678 9012 or 1234-5678-9012)
  text = text.replace(/\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, '[redacted-number]');

  // Remove 9-18 digit account/card numbers (continuous or grouped with space/hyphen)
  text = text.replace(/\b(?:\d[\s-]?){9,18}\b/g, (match) => {
    const digitsOnly = match.replace(/\D/g, '');
    if (digitsOnly === '1930' || digitsOnly === '112') return match;
    if (digitsOnly.length >= 9 && digitsOnly.length <= 18) {
      return '[redacted-number]';
    }
    return match;
  });

  // Remove Indian phone numbers (+91, 91, 0 prefix + 10-digit starting 6-9, or standalone 10-digit)
  text = text.replace(/(?:\+?91[\s.-]?|0)?[6-9]\d{4}[\s.-]?\d{5}\b/g, '[redacted-phone]');

  // Remove explicit labelled person names ("Name: Ramesh Kumar", "Mr. Sharma")
  text = text.replace(/\b(?:Name|Caller|Agent|Officer)\s*:\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/g, 'a caller');
  text = text.replace(/\b(?:Mr\.|Mrs\.|Ms\.|Shri|Smt\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/g, 'someone');
  text = text.replace(/\b(?:police officer|officer|inspector|constable|sub-inspector)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/gi, 'an official');

  // Remove unsafe scam-how-to or remote-app advice
  for (const pattern of UNSAFE_HOWTO_PATTERNS) {
    text = text.replace(pattern, 'follow safe warning signs');
  }

  // Soften victim-blaming phrasing if model slips
  for (const pattern of VICTIM_BLAMING_PATTERNS) {
    text = text.replace(pattern, 'scammers trick people by');
  }

  // Defang links and bare domains (preserving cybercrime.gov.in and sancharsaathi.gov.in)
  text = defangLinks(text);

  // Collapse excess whitespace
  return text.replace(/\s+/g, ' ').trim();
}

export function sanitizeLanguagePack(pack = {}, lang = 'en', audience = 'general') {
  const official = OFFICIAL_HELP[lang] || OFFICIAL_HELP.en;
  const slideWordLimit = audience === 'seniors' ? 9 : 12;

  const hook = enforceMaxWords(sanitizeText(pack.hook || ''), 10);

  const rawSlides = Array.isArray(pack.carousel_slides) ? pack.carousel_slides : [];
  // Keep 4-7 content slides + 1 guaranteed official help slide => 5-8 total slides
  const contentSlides = rawSlides
    .slice(0, 7)
    .map((slide, idx) => {
      const fallbackTitle = idx === 0 ? 'Scam Alert' : 'Warning Sign';
      const title = enforceMaxWords(sanitizeText(slide?.title || fallbackTitle), 5) || fallbackTitle;
      // The limit applies to the whole slide, including its heading.
      const bodyLimit = Math.max(0, slideWordLimit - countWords(title));
      const fallbackBody = lang === 'hi' ? 'रुकें और पहले जांचें।' : 'Pause and verify first.';
      const body = enforceMaxWords(sanitizeText(slide?.body || fallbackBody), bodyLimit);
      const icon = sanitizeText(slide?.icon || 'alert');
      return {
        title,
        body,
        icon,
      };
    })
    .filter((s) => s.body && !/1930|cybercrime\.gov\.in|sancharsaathi/i.test(s.body));

  // Ensure at least 4 content slides before the mandatory official help slide (minimum 5 total)
  while (contentSlides.length < 4) {
    const defaults = lang === 'hi'
      ? [
          { title: 'सावधान रहें', body: 'जल्दबाजी या डर दिखाने पर तुरंत रुकें।', icon: 'clock' },
          { title: 'OTP न बताएं', body: 'असली बैंक कभी OTP, PIN या पासवर्ड नहीं मांगते।', icon: 'lock' },
          { title: 'लिंक जांचें', body: 'अनजान लिंक या QR कोड पर भुगतान न करें।', icon: 'link' },
          { title: 'सत्यापन करें', body: 'हमेशा आधिकारिक ऐप या नंबर से खुद जांचें।', icon: 'shield' },
        ]
      : [
          { title: 'Spot the Urgency', body: 'Scammers create fake panic so you act without checking.', icon: 'clock' },
          { title: 'Guard Your PIN', body: 'Real banks never ask for OTP, PIN, or passwords.', icon: 'lock' },
          { title: 'Skip Unknown Links', body: 'Never pay or log in via random links or QR.', icon: 'link' },
          { title: 'Verify Independently', body: 'Check only through the official app or helpline.', icon: 'shield' },
        ];
    const fallback = defaults[contentSlides.length % defaults.length];
    const fallbackTitle = enforceMaxWords(fallback.title, 5);
    contentSlides.push({
      ...fallback,
      title: fallbackTitle,
      body: enforceMaxWords(fallback.body, Math.max(0, slideWordLimit - countWords(fallbackTitle))),
    });
  }

  // Enforce slide 1 is hook
  if (hook) {
    const hookTitle = lang === 'hi' ? 'सावधान!' : lang === 'ta' ? 'கவனம்!' : 'Scam Alert';
    contentSlides[0] = {
      title: hookTitle,
      body: enforceMaxWords(hook, Math.max(0, slideWordLimit - countWords(hookTitle))),
      icon: 'alert',
    };
  }

  const finalSlides = [
    ...contentSlides.slice(0, 7),
    {
      title: enforceMaxWords(official.slideTitle, 5),
    body: enforceMaxWords(official.slideBody, Math.max(0, 12 - countWords(official.slideTitle))),
      icon: 'phone',
      isOfficialHelp: true,
    },
  ];

  const poster = pack.poster || {};
  const rawPosterWarnings = Array.isArray(poster.warnings) ? poster.warnings : [];
  const warnings = rawPosterWarnings
    .slice(0, 3)
    .map((w) => enforceMaxWords(sanitizeText(w), 12))
    .filter(Boolean);
  while (warnings.length < 3) {
    warnings.push(
      lang === 'hi'
        ? 'अनजान लिंक, कॉल या OTP साझा करने से बचें'
        : 'Never share OTP, PIN, or click unverified links'
    );
  }

  const rawReel = Array.isArray(pack.reel_scenes) ? pack.reel_scenes : [];
  const reelContentScenes = rawReel
    .slice(0, 5)
    .map((scene) => ({
      narration: sanitizeText(scene?.narration || ''),
      caption: enforceMaxWords(sanitizeText(scene?.caption || ''), 10),
      visualTag: sanitizeText(scene?.visualTag || 'alert'),
    }))
    .filter((s) => s.narration && s.caption);

  const finalReelScenes = [
    ...reelContentScenes,
    {
      narration: official.reelLine,
      caption: official.reelCaption,
      visualTag: 'helpline',
      isOfficialHelp: true,
    },
  ];

  return {
    lang,
    audience,
    hook: hook || finalSlides[0].body,
    scam_label: enforceMaxWords(sanitizeText(pack.scam_label || 'Scam Warning'), 5),
    target_audience_label: sanitizeText(pack.target_audience_label || 'Everyone'),
    warning_signs: (Array.isArray(pack.warning_signs) && pack.warning_signs.length ? pack.warning_signs : warnings)
      .slice(0, 4)
      .map((w) => sanitizeText(w))
      .filter(Boolean),
    what_to_do: official.posterLines,
    carousel_slides: finalSlides,
    poster: {
      headline: enforceMaxWords(sanitizeText(poster.headline || hook || 'Watch Out for This Scam'), 7),
      subhead: enforceMaxWords(sanitizeText(poster.subhead || 'Spot the signs before you pay'), 10),
      warnings,
      official_label: official.posterLabel,
      official_lines: official.posterLines,
    },
    reel_scenes: finalReelScenes,
    alt_text: sanitizeText(
      pack.alt_text ||
        `EnfoldAI scam awareness visual warning about ${pack.scam_label || 'a scam'}. Report at 1930, cybercrime.gov.in, or Chakshu on sancharsaathi.gov.in.`
    ),
  };
}

export function sanitizeAnalysisResult(analysis = {}, languages = ['en', 'hi'], audience = 'general') {
  const safeAudience = ['general', 'seniors', 'students', 'shopkeepers'].includes(audience) ? audience : 'general';
  const sanitized = {
    scam_type: sanitizeText(analysis.scam_type || 'Suspicious Scam'),
    target_audience: sanitizeText(analysis.target_audience || 'General public'),
    warning_signs: (Array.isArray(analysis.warning_signs) ? analysis.warning_signs : [])
      .slice(0, 4)
      .map((w) => sanitizeText(w))
      .filter(Boolean),
    what_to_do: OFFICIAL_HELP.en.posterLines,
    languages: {},
  };

  for (const lang of languages) {
    const rawPack = analysis.languages?.[lang] || {};
    sanitized.languages[lang] = sanitizeLanguagePack(rawPack, lang, safeAudience);
  }

  return sanitized;
}
