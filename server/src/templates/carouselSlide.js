import { escapeHtml, getIconSvg, SHARED_FONT_HEAD } from './icons.js';

export function renderCarouselSlideHtml({
  slide,
  index,
  total,
  scamLabel,
  lang = 'en',
}) {
  const isFirst = index === 0;
  const isHelp = Boolean(slide.isOfficialHelp);

  const bg = isHelp ? '#111827' : isFirst ? '#FEF3C7' : '#FFFFFF';
  const textColor = isHelp ? '#FFFFFF' : '#111827';
  const badgeBg = isHelp ? '#FBBF24' : '#111827';
  const badgeText = isHelp ? '#111827' : '#FFFFFF';
  const cardBorder = isHelp ? '#FBBF24' : '#111827';
  const iconBg = isHelp ? '#1F2937' : '#FDE68A';
  const iconColor = isHelp ? '#FBBF24' : '#111827';

  const swipeHint =
    index < total - 1
      ? lang === 'hi'
        ? 'आगे स्वाइप करें →'
        : lang === 'ta'
          ? 'அடுத்த பக்கம் →'
          : 'SWIPE NEXT →'
      : lang === 'hi'
        ? 'परिवार के साथ शेयर करें'
        : lang === 'ta'
          ? 'குடும்பத்துடன் பகிரவும்'
          : 'SHARE WITH FAMILY';

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8" />
  ${SHARED_FONT_HEAD}
  <style>
    body {
      width: 1080px;
      height: 1350px;
      background: ${bg};
      color: ${textColor};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 64px;
      border: 18px solid ${cardBorder};
    }
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      background: ${badgeBg};
      color: ${badgeText};
      padding: 14px 26px;
      border-radius: 999px;
      font-size: 30px;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .counter {
      font-size: 32px;
      font-weight: 800;
      border: 4px solid ${textColor};
      padding: 10px 24px;
      border-radius: 999px;
    }
    .center {
      display: flex;
      flex-direction: column;
      gap: 38px;
      margin: auto 0;
    }
    .pill {
      display: inline-block;
      align-self: flex-start;
      border: 3px solid ${textColor};
      padding: 10px 24px;
      border-radius: 14px;
      font-size: 28px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .icon-box {
      width: 152px;
      height: 152px;
      border-radius: 36px;
      background: ${iconBg};
      color: ${iconColor};
      border: 5px solid ${cardBorder};
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px;
    }
    .icon-box svg {
      width: 100%;
      height: 100%;
    }
    h1 {
      font-size: 62px;
      line-height: 1.22;
      font-weight: 800;
    }
    p.body-text {
      font-size: ${isFirst ? '68px' : '56px'};
      line-height: 1.32;
      font-weight: 700;
    }
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-top: 4px solid ${isHelp ? '#374151' : '#E5E7EB'};
      padding-top: 32px;
      font-size: 30px;
      font-weight: 800;
    }
  </style>
</head>
<body>
  <div class="top-bar">
    <div class="brand">EnfoldAI</div>
    <div class="counter">${index + 1} / ${total}</div>
  </div>

  <div class="center">
    <div class="pill">${escapeHtml(scamLabel)}</div>
    <div class="icon-box">${getIconSvg(slide.icon)}</div>
    <h1>${escapeHtml(slide.title)}</h1>
    <p class="body-text">${escapeHtml(slide.body)}</p>
  </div>

  <div class="footer">
    <span>${escapeHtml(isHelp ? 'OFFICIAL INDIA CYBER HELP' : 'SCAM AWARENESS')}</span>
    <span>${escapeHtml(swipeHint)}</span>
  </div>
</body>
</html>`;
}
