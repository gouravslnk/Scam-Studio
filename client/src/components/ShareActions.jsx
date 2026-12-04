import { useState } from 'react';
import { Copy, Check, Download, Share2 } from 'lucide-react';

export default function ShareActions({ result, activeLang }) {
  const [copied, setCopied] = useState(false);
  const [shareNotice, setShareNotice] = useState('');

  const langPack = result.analysis?.languages?.[activeLang] || Object.values(result.analysis?.languages || {})[0];
  const altText = langPack?.alt_text || '';
  const whatsappText = [
    `*EnfoldAI Scam Alert: ${langPack?.scam_label || result.analysis?.scam_type}*`,
    langPack?.hook || '',
    '',
    ...(langPack?.warning_signs || []).map((w) => `• ${w}`),
    '',
    activeLang === 'hi'
      ? 'साइबर धोखाधड़ी: 1930 पर कॉल करें या cybercrime.gov.in पर रिपोर्ट करें। संदिग्ध कॉल/SMS चक्षु पर बताएं (sancharsaathi.gov.in)।'
      : activeLang === 'ta'
        ? 'இணைய மோசடி: 1930 அழைக்கவும் அல்லது cybercrime.gov.in புகார் செய்யவும். சந்தேக அழைப்பு/SMS-ஐ சக்ஷுவில் தெரிவிக்கவும் (sancharsaathi.gov.in).'
        : 'Report cyber fraud: Call 1930 or use cybercrime.gov.in. Report suspicious calls/SMS on Chakshu (sancharsaathi.gov.in).',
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
    setShareNotice('');
    const assets = result.assets?.[activeLang] || {};
    const shareUrl = assets.poster?.phoneUrl || assets.carousel?.[0]?.url || assets.reel?.url;
    const extension = assets.poster?.phoneUrl || assets.carousel?.length ? 'png' : 'mp4';
    const mimeType = extension === 'png' ? 'image/png' : 'video/mp4';
    const fileName = `enfoldai-warning-${activeLang}.${extension}`;

    if (navigator.share && shareUrl) {
      try {
        const res = await fetch(shareUrl);
        if (!res.ok) throw new Error('Could not fetch the share image');
        const blob = await res.blob();
        const file = new File([blob], fileName, { type: blob.type || mimeType });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: 'EnfoldAI Scam Warning',
            text: whatsappText,
            files: [file],
          });
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
        // Continue with the download and text fallback below.
      }
    }

    if (shareUrl) {
      const link = document.createElement('a');
      link.href = shareUrl;
      link.download = fileName;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(whatsappText)}`, '_blank', 'noopener,noreferrer');
    setShareNotice(
      activeLang === 'hi'
        ? shareUrl
          ? 'चेतावनी की तस्वीर डाउनलोड हुई और संदेश WhatsApp में खुला है। भेजने से पहले तस्वीर संलग्न करें।'
          : 'चेतावनी का संदेश WhatsApp में खुला है। मीडिया जोड़ने के लिए ZIP डाउनलोड करें।'
        : shareUrl
          ? 'The warning image was downloaded and the caption opened in WhatsApp. Attach the downloaded image before sending.'
          : 'The warning text opened in WhatsApp. Download the ZIP to attach the media.',
    );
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
          Share Message
        </button>
      </div>

      {shareNotice && <p role="status" className="text-xs leading-relaxed text-amber-200">{shareNotice}</p>}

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
