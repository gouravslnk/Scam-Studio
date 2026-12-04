import { escapeHtml, getAudienceStyle, getIconSvg, SHARED_FONT_HEAD } from './icons.js';

export function renderPosterHtml({
  poster,
  scamLabel,
  lang = 'en',
  audience = 'general',
  variant = 'phone', // 'phone' (1080x1920) or 'a4' (1240x1754, 150-DPI A4)
}) {
  const style = getAudienceStyle(audience);
  const isA4 = variant === 'a4';
  const width = isA4 ? 1240 : 1080;
  const height = isA4 ? 1754 : 1920;
  const scale = isA4 ? 0.925 : 1;

  const px = (n) => Math.round(n * scale);
  const typePx = (n) => Math.round(n * scale * style.fontScale);
  const warnings = poster.warnings || [];
  const officialLines = poster.official_lines || [];
  const iconTags = ['alert', 'lock', 'link'];

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8" />
  ${SHARED_FONT_HEAD}
  <style>
    @page { size: A4 portrait; margin: 0; }
    body {
      width: ${width}px;
      height: ${height}px;
      background: #FFFFFF;
      color: ${style.ink};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: ${px(56)}px;
      border: ${px(16)}px solid ${style.ink};
    }
    .header {
      background: ${style.ink};
      color: #FFFFFF;
      border-radius: ${px(28)}px;
      padding: ${px(40)}px ${px(44)}px;
      display: flex;
      flex-direction: column;
      gap: ${px(20)}px;
    }
    .brand-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      background: ${style.accent};
      color: ${style.ink};
      padding: ${px(10)}px ${px(24)}px;
      border-radius: 999px;
      font-size: ${typePx(28)}px;
      font-weight: 800;
    }
    .tag {
      border: ${px(3)}px solid #FFFFFF;
      padding: ${px(8)}px ${px(20)}px;
      border-radius: ${px(12)}px;
      font-size: ${typePx(24)}px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .headline {
      font-size: ${typePx(72)}px;
      line-height: 1.18;
      font-weight: 800;
      color: #FFFFFF;
    }
    .subhead {
      font-size: ${typePx(34)}px;
      line-height: 1.35;
      font-weight: 600;
      color: ${style.accent};
    }
    .warnings {
      display: flex;
      flex-direction: column;
      gap: ${px(28)}px;
      margin: ${px(32)}px 0;
    }
    .warn-card {
      display: flex;
      align-items: center;
      gap: ${px(28)}px;
      background: ${style.soft};
      border: ${px(5)}px solid ${style.ink};
      border-radius: ${px(24)}px;
      padding: ${px(30)}px ${px(34)}px;
    }
    .warn-num {
      min-width: ${px(84)}px;
      height: ${px(84)}px;
      border-radius: ${px(20)}px;
      background: ${style.ink};
      color: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: ${px(16)}px;
    }
    .warn-num svg {
      width: 100%;
      height: 100%;
    }
    .warn-text {
      font-size: ${typePx(38)}px;
      line-height: 1.32;
      font-weight: 800;
      color: ${style.ink};
    }
    .help-box {
      background: ${style.ink};
      color: #FFFFFF;
      border-radius: ${px(28)}px;
      padding: ${px(36)}px ${px(42)}px;
      border: ${px(6)}px solid ${style.ink};
    }
    .help-title {
      font-size: ${typePx(32)}px;
      font-weight: 800;
      color: ${style.accent};
      margin-bottom: ${px(16)}px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .help-list {
      display: flex;
      flex-direction: column;
      gap: ${px(12)}px;
      font-size: ${typePx(34)}px;
      font-weight: 700;
      line-height: 1.3;
    }
    .help-item {
      display: flex;
      align-items: center;
      gap: ${px(14)}px;
    }
    .bullet {
      display: inline-block;
      width: ${px(16)}px;
      height: ${px(16)}px;
      background: ${style.accent};
      border-radius: 4px;
      flex-shrink: 0;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: ${px(20)}px;
      font-size: ${typePx(24)}px;
      font-weight: 800;
      color: #374151;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand-row">
      <div class="brand">EnfoldAI</div>
      <div class="tag">${escapeHtml(scamLabel)}</div>
    </div>
    <h1 class="headline">${escapeHtml(poster.headline)}</h1>
    <p class="subhead">${escapeHtml(poster.subhead)}</p>
  </div>

  <div class="warnings">
    ${warnings
      .slice(0, 3)
      .map(
        (w, i) => `
      <div class="warn-card">
        <div class="warn-num">${getIconSvg(iconTags[i] || 'alert')}</div>
        <div class="warn-text">${i + 1}. ${escapeHtml(w)}</div>
      </div>`
      )
      .join('')}
  </div>

  <div>
    <div class="help-box">
      <div class="help-title">${escapeHtml(poster.official_label || 'REPORT IMMEDIATELY')}</div>
      <div class="help-list">
        ${officialLines
          .map(
            (line) => `
          <div class="help-item">
            <span class="bullet"></span>
            <span>${escapeHtml(line)}</span>
          </div>`
          )
          .join('')}
      </div>
    </div>
    <div class="footer">
      <span>EnfoldAI Public Cyber Safety</span>
      <span>${isA4 ? 'PRINT & DISPLAY (B&W SAFE)' : 'SHARE ON WHATSAPP'}</span>
    </div>
  </div>
</body>
</html>`;
}
