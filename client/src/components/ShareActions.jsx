import { useState } from 'react';
import { Copy, Check, Download, Share2 } from 'lucide-react';

export default function ShareActions({ result, activeLang }) {
  const [copied, setCopied] = useState(false);

  const langPack = result.analysis?.languages?.[activeLang] || Object.values(result.analysis?.languages || {})[0];
  const altText = langPack?.alt_text || '';
  const whatsappText = [
    `*EnfoldAI Scam Alert: ${langPack?.scam_label || result.analysis?.scam_type}*`,
    langPack?.hook || '',
    '',
    ...(langPack?.warning_signs || []).map((w) => `• ${w}`),
    '',
    'Report cyber scams: Call 1930 | cybercrime.gov.in | Chakshu (sancharsaathi.gov.in)',
  ]
    .filter(Boolean)
    .join('\n');

  const hasDownloadableAssets = Boolean(
    result.zipUrl &&
      Object.values(result.assets || {}).some((a) => a.carousel?.length || a.poster || a.reel)
  );

  async function handleCopyAlt() {
    await navigator.clipboard.writeText(altText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleNativeOrWhatsAppShare() {
    const posterUrl = result.assets?.[activeLang]?.poster?.phoneUrl;
    if (navigator.share && posterUrl) {
      try {
        const res = await fetch(posterUrl);
        const blob = await res.blob();
        const file = new File([blob], `enfoldai-warning-${activeLang}.png`, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: 'EnfoldAI Scam Warning',
            text: whatsappText,
            files: [file],
          });
          return;
        }
      } catch {
        // fallback to wa.me link
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(whatsappText)}`, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl space-y-4">
      <div className="flex flex-wrap gap-3">
        {hasDownloadableAssets && (
          <a
            href={result.zipUrl}
            download
            className="flex-1 min-w-[160px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition"
          >
            <Download className="h-4 w-4" />
            Download All (ZIP)
          </a>
        )}

        <button
          type="button"
          onClick={handleNativeOrWhatsAppShare}
          className="flex-1 min-w-[180px] flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 transition"
        >
          <Share2 className="h-4 w-4" />
          Share to WhatsApp
        </button>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Accessible Alt Text ({activeLang.toUpperCase()})
          </span>
          <button
            type="button"
            onClick={handleCopyAlt}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-200 hover:border-amber-400"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{altText}</p>
      </div>
    </div>
  );
}
