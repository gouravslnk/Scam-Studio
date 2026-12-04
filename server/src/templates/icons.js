const SVG_ICONS = {
  alert: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M32 8L58 54H6L32 8Z"/><line x1="32" y1="24" x2="32" y2="38"/><circle cx="32" cy="46" r="2.5" fill="currentColor"/></svg>`,
  lock: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="28" width="36" height="28" rx="6"/><path d="M22 28V20a10 10 0 0 1 20 0v8"/><circle cx="32" cy="42" r="3" fill="currentColor"/></svg>`,
  link: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M26 38l12-12"/><path d="M22 30l-6 6a8.5 8.5 0 0 0 12 12l6-6"/><path d="M42 34l6-6a8.5 8.5 0 0 0-12-12l-6 6"/><line x1="10" y1="10" x2="54" y2="54"/></svg>`,
  phone: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h10l4 11-6 5a32 32 0 0 0 12 12l5-6 11 4v10a5 5 0 0 1-5 5C28 51 13 36 13 15a5 5 0 0 1 5-5Z"/></svg>`,
  clock: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="22"/><polyline points="32 18 32 32 42 38"/></svg>`,
  shield: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M32 8l20 8v16c0 13-8.5 21.5-20 24-11.5-2.5-20-11-20-24V16l20-8Z"/><polyline points="23 33 30 40 43 25"/></svg>`,
  money: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="16" width="48" height="32" rx="5"/><circle cx="32" cy="32" r="7"/><line x1="10" y1="10" x2="54" y2="54"/></svg>`,
  qr: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><rect x="10" y="10" width="16" height="16" rx="2"/><rect x="38" y="10" width="16" height="16" rx="2"/><rect x="10" y="38" width="16" height="16" rx="2"/><rect x="38" y="38" width="16" height="16" rx="2" stroke-dasharray="3 3"/><line x1="8" y1="56" x2="56" y2="8" stroke-width="5"/></svg>`,
  badge: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="26" r="14"/><path d="M24 38l-4 18 12-6 12 6-4-18"/></svg>`,
};

export function getIconSvg(name = 'alert') {
  return SVG_ICONS[name] || SVG_ICONS.alert;
}

export function getAudienceStyle(audience = 'general') {
  const styles = {
    general: { ink: '#111827', accent: '#FBBF24', soft: '#FEF3C7', fontScale: 1 },
    seniors: { ink: '#10243A', accent: '#FFD166', soft: '#FFF4CC', fontScale: 1.16 },
    students: { ink: '#211A45', accent: '#67D7E8', soft: '#E5F8FB', fontScale: 1 },
    shopkeepers: { ink: '#073B3A', accent: '#75D6C3', soft: '#E4F6F1', fontScale: 1.04 },
  };
  return styles[audience] || styles.general;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const SHARED_FONT_HEAD = `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@500;700;800&family=Noto+Sans+Tamil:wght@500;700;800&family=Noto+Sans:wght@500;700;800&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Tamil", "Nirmala UI", system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
</style>
`;
