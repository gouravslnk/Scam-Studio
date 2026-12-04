import { escapeHtml, getAudienceStyle, getIconSvg, SHARED_FONT_HEAD } from './icons.js';

export function renderReelFrameHtml({
  scene,
  index,
  total,
  scamLabel,
  lang = 'en',
  audience = 'general',
}) {
  const style = getAudienceStyle(audience);
  const font = (n) => `${Math.round(n * style.fontScale)}px`;
  const isFirst = index === 0;
  const isHelp = Boolean(scene.isOfficialHelp);

  const bg = isHelp ? style.ink : isFirst ? style.soft : '#FFFFFF';
  const textColor = isHelp ? '#FFFFFF' : style.ink;
  const accentBg = isHelp ? style.accent : style.ink;
  const accentText = isHelp ? style.ink : '#FFFFFF';

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8" />
  ${SHARED_FONT_HEAD}
  <style>
    body {
      width: 720px;
      height: 1280px;
      background: ${bg};
      color: ${textColor};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 48px;
      border: 14px solid ${isHelp ? style.accent : style.ink};
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand {
      background: ${accentBg};
      color: ${accentText};
      padding: 10px 22px;
      border-radius: 999px;
      font-size: ${font(24)};
      font-weight: 800;
    }
    .tag {
      border: 3px solid ${textColor};
      padding: 8px 18px;
      border-radius: 12px;
      font-size: ${font(20)};
      font-weight: 800;
      text-transform: uppercase;
    }
    .mid {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 36px;
      margin: auto 0;
    }
    .icon-wrap {
      width: 168px;
      height: 168px;
      border-radius: 40px;
      background: ${isHelp ? '#1F2937' : style.soft};
      color: ${isHelp ? style.accent : style.ink};
      border: 5px solid ${isHelp ? style.accent : style.ink};
      padding: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .icon-wrap svg {
      width: 100%;
      height: 100%;
    }
    .caption-box {
      background: ${isHelp ? '#1F2937' : '#111827'};
      color: #FFFFFF;
      border-radius: 26px;
      padding: 32px 36px;
      border: 4px solid ${isHelp ? style.accent : style.ink};
      width: 100%;
    }
    .caption {
      font-size: ${font(46)};
      line-height: 1.28;
      font-weight: 800;
      color: ${isHelp ? style.accent : '#FFFFFF'};
    }
    .progress-track {
      display: flex;
      gap: 8px;
    }
    .bar {
      flex: 1;
      height: 10px;
      border-radius: 999px;
      background: ${isHelp ? '#374151' : '#E5E7EB'};
    }
    .bar.active {
      background: ${isHelp ? style.accent : style.ink};
    }
  </style>
</head>
<body>
  <div class="top">
    <div class="brand">EnfoldAI</div>
    <div class="tag">${escapeHtml(scamLabel)}</div>
  </div>

  <div class="mid">
    <div class="icon-wrap">${getIconSvg(scene.visualTag || 'alert')}</div>
    <div class="caption-box">
      <div class="caption">${escapeHtml(scene.caption)}</div>
    </div>
  </div>

  <div class="progress-track">
    ${Array.from({ length: total })
      .map((_, i) => `<div class="bar ${i <= index ? 'active' : ''}"></div>`)
      .join('')}
  </div>
</body>
</html>`;
}
