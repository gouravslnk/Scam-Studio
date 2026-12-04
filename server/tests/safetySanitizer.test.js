import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeText,
  defangLinks,
  enforceMaxWords,
  countWords,
  sanitizeAnalysisResult,
  OFFICIAL_HELP,
} from '../src/services/safetySanitizer.js';

test('strips Indian mobile numbers, UPI IDs, bank/card/Aadhaar/PAN numbers while keeping 1930', () => {
  const dirty =
    'Call +91 98765-43210 or 9811223344. Pay rahul.scam@okicici or A/C 12345678901234, PAN ABCDE1234F, Aadhaar 1234 5678 9012. Or call 1930.';
  const clean = sanitizeText(dirty);

  assert.doesNotMatch(clean, /98765/);
  assert.doesNotMatch(clean, /9811223344/);
  assert.doesNotMatch(clean, /@okicici/);
  assert.doesNotMatch(clean, /12345678901234/);
  assert.doesNotMatch(clean, /ABCDE1234F/);
  assert.doesNotMatch(clean, /1234 5678 9012/);
  assert.match(clean, /1930/);
});

test('removes labelled names and names attached to official roles', () => {
  const clean = sanitizeText('Officer: Ramesh Kumar called. Officer Verma demanded money.');
  assert.doesNotMatch(clean, /Ramesh|Kumar|Verma/);
  assert.match(clean, /a caller/);
  assert.match(clean, /an official/);
});

test('defangs malicious http/https URLs and bare domains while preserving official domains', () => {
  const input =
    'Click <a href="https://fake-sbi.in/kyc">https://fake-sbi.in/kyc</a> or visit http://bit.ly/free-job or fake-parcel.co.in. Official: cybercrime.gov.in and sancharsaathi.gov.in';
  const clean = sanitizeText(input);

  assert.doesNotMatch(clean, /<a\b/i);
  assert.doesNotMatch(clean, /https?:\/\//i);
  assert.match(clean, /hxxps:\/\/fake-sbi\[\.\]in\/kyc/);
  assert.match(clean, /hxxp:\/\/bit\[\.\]ly\/free-job/);
  assert.match(clean, /fake-parcel\[\.\]co\[\.\]in/);
  assert.match(clean, /cybercrime\.gov\.in/);
  assert.match(clean, /sancharsaathi\.gov\.in/);
});

test('defangLinks handles standalone bare links cleanly', () => {
  assert.equal(defangLinks('Visit scam-kyc.in/now'), 'Visit scam-kyc[.]in/now');
});

test('enforces <=12 words per carousel slide and locks final slide to official help', () => {
  const raw = {
    scam_type: 'Fake KYC SMS',
    target_audience: 'Bank customers',
    languages: {
      en: {
        hook: 'Fake bank KYC message trying to steal your money fast right now today',
        carousel_slides: [
          { title: 'Hook', body: 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen', icon: 'alert' },
          { title: 'Link', body: 'Never click https://evil-kyc.in or call +919988776655 or pay test@ybl', icon: 'link' },
        ],
        poster: {
          headline: 'This headline has way more than seven words inside it',
          warnings: ['Call 9988776655 for KYC', 'Install AnyDesk immediately', 'Never trust unknown links'],
        },
      },
    },
  };

  const out = sanitizeAnalysisResult(raw, ['en']);
  const slides = out.languages.en.carousel_slides;
  assert.ok(slides.length >= 5 && slides.length <= 8);
  for (const slide of slides) {
    assert.ok(countWords(slide.body) <= 12, `Slide exceeded 12 words: ${slide.body}`);
    assert.ok(
      countWords(slide.title) + countWords(slide.body) <= 12,
      `Title plus body exceeded 12 words: ${slide.title} / ${slide.body}`
    );
  }
  const last = slides[slides.length - 1];
  assert.equal(last.body, enforceMaxWords(OFFICIAL_HELP.en.slideBody, 12));
  assert.ok(countWords(out.languages.en.poster.headline) <= 7);
  assert.doesNotMatch(JSON.stringify(out), /9988776655|test@ybl|https:\/\/evil-kyc\.in|AnyDesk/i);
});

test('senior audience uses larger-type content with shorter carousel copy', () => {
  const raw = {
    languages: {
      hi: {
        hook: 'जल्दबाजी में OTP कभी साझा न करें',
        carousel_slides: [
          { title: 'पहचान जांचें', body: 'फोन करने वाले की बात मानने से पहले बैंक के आधिकारिक नंबर पर खुद कॉल करें।', icon: 'phone' },
        ],
      },
    },
  };
  const pack = sanitizeAnalysisResult(raw, ['hi'], 'seniors').languages.hi;
  assert.equal(pack.audience, 'seniors');
  for (const slide of pack.carousel_slides) {
    assert.ok(countWords(slide.title) + countWords(slide.body) <= 12);
  }
});
