# EnfoldAI Scam Studio

> **Make the warning travel faster than the scam.**  

**EnfoldAI Scam Studio** automatically turns any scam example or story into shareable, accessible, **EnfoldAI**-branded awareness media in **English and Hindi** (plus **Tamil** bonus) with **zero manual editing**.

---

## What Works

### Supported Inputs (Multimodal via `@google/genai`)
1. **Text / News / Advisory:** Paste any SMS, WhatsApp forward, news report, RBI/police advisory, or victim story.
2. **Image Screenshot:** Upload a screenshot of a fake message, phishing webpage, QR demand, or fake job offer (`<= 8 MB`).
3. **Audio / Voice Note:** Upload a call recording / voice note (`<= 15 MB`) or record directly from the browser mic.

### Automated Output Formats
| Format | Specs | Status |
| :--- | :--- | :--- |
| **B. Carousel** | 6 slides (`1080×1350` PNG), 1 idea & `<= 12` words per slide, Slide 1 = Hook, Final slide = Official Help, `EnfoldAI` badge + counter | **Working** |
| **C. Static Poster** | Phone (`1080×1920` PNG) + Printable A4 (`2480×3508` PNG & A4 PDF), high-contrast B&W/grayscale safe, icons + shapes + text | **Working** |
| **A. Reel (Bonus)** | `9:16` MP4 (`720×1280` H.264 + AAC), generated voiceover + matching large captions, checked at 24.7–28.7s (`~390–470 KB`) | **Working** |

### Inclusive & Accessible by Design
- **Crisp Indic Typography:** Rendered via **Playwright (Headless Chromium)** with `Noto Sans`, `Noto Sans Devanagari`, and `Noto Sans Tamil` — preventing broken Hindi matras or tofu boxes.
- **Plain Language & Audience Presets:** Supports `general`, `seniors`, `students`, and `shopkeepers`. The seniors preset uses larger type and shorter carousel copy; each audience also gets a distinct high-contrast palette and audience-specific wording. Uses conversational Hindi and non-blaming phrasing (*"scammers pretend to be..."*).
- **High Contrast & B&W Safe:** Posters use dark/amber high-contrast cards, numbered badges, and icons (never red-vs-green alone). Includes an in-UI **Black & White preview toggle**.
- **Lightweight Files for Budget Phones:** PNGs palette-quantized with `sharp` (~17–26 KB per carousel slide, ~44–98 KB per poster); reels compressed with `-crf 28 -movflags +faststart`.
- **Alt Text & Share:** Returns accessible `alt_text` with a Copy button and ZIP download. On devices that support file sharing, WhatsApp receives the selected media and generated caption together. On desktop/unsupported browsers, the app downloads the image and opens WhatsApp with the caption; attach the downloaded image before sending.

---

## Safety Architecture (`server/src/services/safetySanitizer.js`)

Every field from Gemini passes through a deterministic sanitizer before rendering (verified by `node:test`):
- **PII Removal:** Strips Indian phone numbers (`+91`, 10-digit), UPI IDs/emails, 9–18 digit bank/card numbers, Aadhaar/PAN patterns, and labelled names.
- **Link Defanging:** Rewrites `https://fake-site.in` → `hxxps://fake-site[.]in` and defangs bare domains; strips all HTML tags so no clickable `<a>` links can exist.
- **No Raw Screenshots / QR / Logos / Faces:** Never echoes uploaded user images, real brand logos, faces, or scannable QR codes—renders only clean original SVG pictograms.
- **Enforced Official Helplines:** Hardcodes and locks all final CTAs to **1930**, **cybercrime.gov.in**, and **Chakshu (`sancharsaathi.gov.in`)**.
- **Word-Count Guard:** Programmatically asserts every carousel slide stays `<= 12` words.

---

## Generated `/samples` (4 Synthetic Inputs, EN + HI)

All outputs in [`/samples`](./samples) were generated end-to-end from **100% synthetic inputs** (no real people's messages, numbers, or photos) via [`server/src/scripts/generateSamples.js`](server/src/scripts/generateSamples.js):

1. [`samples/01_fake_kyc_sms`](./samples/01_fake_kyc_sms) — **Text input:** Synthetic fake bank KYC SMS (`Fake KYC SMS`). Includes EN & HI 6-slide Carousels, Phone & A4 Posters (PNG + PDF), `reel_en.mp4`, `reel_hi.mp4`, and `metadata.json`.
2. [`samples/02_fake_courier_qr_image`](./samples/02_fake_courier_qr_image) — **Image input:** Synthetic customs/QR parcel fee screenshot (`Courier/Parcel Scam`, shopkeepers preset). Includes EN & HI Carousels, Phone & A4 Posters, `reel_en.mp4`, `reel_hi.mp4`, and `metadata.json`.
3. [`samples/03_digital_arrest_audio`](./samples/03_digital_arrest_audio) — **Audio input:** Synthetic voice note simulating a fake police video-call threat (`Digital Arrest`, seniors preset). Includes EN & HI Carousels, Phone & A4 Posters, `reel_en.mp4`, `reel_hi.mp4`, and `metadata.json`.
4. [`samples/04_fake_task_job_text`](./samples/04_fake_task_job_text) — **Text input:** Synthetic task-job offer (`students` preset). Includes EN & HI Carousels, Phone & A4 Posters, `reel_en.mp4`, `reel_hi.mp4`, and `metadata.json`.

---

## Run Locally (One Command)

### Prerequisites
- **Node.js 20+**
- **Google Gemini API Key** (`GEMINI_API_KEY`)
- Playwright Chromium (`npx --prefix server playwright install chromium`, or local Chrome/Edge)

### Setup & Start
```bash
# 1. Install server and client dependencies
npm run install:all

# 2. Configure environment
cp .env.example server/.env
# Edit server/.env and set GEMINI_API_KEY=your_key_here

# 3. Start both backend (port 4000) and frontend (port 5173)
npm run dev
```
Open `http://localhost:5173`.

### Run Tests & Regenerate Samples
```bash
# Run deterministic safety sanitizer unit tests
npm test

# Regenerate all 3 synthetic samples in /samples
npm run samples
```

---

## Deployment Architecture

- **Backend (`/server` → Render Docker Web Service):** Uses [`server/Dockerfile`](server/Dockerfile) (`mcr.microsoft.com/playwright:v1.52.0-noble` + `ffmpeg` + `fonts-noto-core` + `fonts-noto-extra`). Set `GEMINI_API_KEY` and `PUBLIC_BASE_URL`. The Render Blueprint sets `CORS_ORIGIN=*` because this API is public and does not use cookie credentials; this permits the Vercel production and preview deployments to call it.
- **Frontend (`/client` → Vercel):** Root directory `client`, framework `Vite`, set `VITE_API_URL` to the Render backend URL.
