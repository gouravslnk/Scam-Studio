import { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Eye } from 'lucide-react';

export default function PreviewTabs({ result, activeLang, setActiveLang }) {
  const [formatTab, setFormatTab] = useState('carousel');
  const [slideIdx, setSlideIdx] = useState(0);
  const [posterVariant, setPosterVariant] = useState('phone');
  const [bwPreview, setBwPreview] = useState(false);

  const langs = Object.keys(result.assets || {});
  const currentLang = langs.includes(activeLang) ? activeLang : langs[0];
  const langAssets = result.assets?.[currentLang] || {};
  const reelLangAvailable = langs.find((l) => result.assets?.[l]?.reel || result.assets?.[l]?.reelError);
  const slides = langAssets.carousel || [];
  const safeIdx = Math.min(slideIdx, Math.max(0, slides.length - 1));

  const activeTab =
    (formatTab === 'carousel' && slides.length > 0) ||
    (formatTab === 'poster' && langAssets.poster) ||
    (formatTab === 'reel' && (langAssets.reel || langAssets.reelError || reelLangAvailable))
      ? formatTab
      : slides.length > 0
        ? 'carousel'
        : langAssets.poster
          ? 'poster'
          : 'reel';

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {langs.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => {
                setActiveLang(l);
                setSlideIdx(0);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
                currentLang === l
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-950 text-slate-300 border border-slate-700'
              }`}
            >
              {l === 'hi' ? 'हिन्दी' : l === 'ta' ? 'தமிழ்' : 'English'}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {langAssets.carousel && (
            <button
              type="button"
              onClick={() => setFormatTab('carousel')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === 'carousel'
                  ? 'bg-slate-100 text-slate-950'
                  : 'bg-slate-950 text-slate-300 border border-slate-700'
              }`}
            >
              Carousel ({slides.length})
            </button>
          )}
          {langAssets.poster && (
            <button
              type="button"
              onClick={() => setFormatTab('poster')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === 'poster'
                  ? 'bg-slate-100 text-slate-950'
                  : 'bg-slate-950 text-slate-300 border border-slate-700'
              }`}
            >
              Poster (Phone / A4)
            </button>
          )}
          {(langAssets.reel || langAssets.reelError || reelLangAvailable) && (
            <button
              type="button"
              onClick={() => {
                if (!langAssets.reel && !langAssets.reelError && reelLangAvailable) {
                  setActiveLang(reelLangAvailable);
                }
                setFormatTab('reel');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === 'reel'
                  ? 'bg-slate-100 text-slate-950'
                  : 'bg-slate-950 text-slate-300 border border-slate-700'
              }`}
            >
              Reel (9:16){!langAssets.reel && reelLangAvailable ? ` (${reelLangAvailable.toUpperCase()})` : ''}
            </button>
          )}
        </div>
      </div>

      {activeTab === 'carousel' && slides.length > 0 && (
        <div className="space-y-3">
          <div className="relative mx-auto max-w-sm overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
            <img
              src={slides[safeIdx].url}
              alt={slides[safeIdx].slide?.body || `Slide ${safeIdx + 1}`}
              className="w-full h-auto block"
            />
          </div>

          <div className="flex items-center justify-between max-w-sm mx-auto">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
              className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-slate-200 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs text-slate-400">
              Slide {safeIdx + 1} / {slides.length} • {Math.round((slides[safeIdx].bytes || 0) / 1024)} KB
            </span>
            <button
              type="button"
              disabled={safeIdx === slides.length - 1}
              onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
              className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-slate-200 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {activeTab === 'poster' && langAssets.poster && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPosterVariant('phone')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  posterVariant === 'phone' ? 'bg-amber-400 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-700'
                }`}
              >
                Phone (9:16)
              </button>
              <button
                type="button"
                onClick={() => setPosterVariant('a4')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  posterVariant === 'a4' ? 'bg-amber-400 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-700'
                }`}
              >
                A4 Print
              </button>
            </div>

            <button
              type="button"
              onClick={() => setBwPreview((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                bwPreview
                  ? 'border-white bg-white text-slate-950'
                  : 'border-slate-700 bg-slate-950 text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {bwPreview ? 'B&W Preview ON' : 'Test Black & White'}
            </button>
          </div>

          <div className="mx-auto max-w-sm overflow-hidden rounded-xl border border-slate-700 bg-white">
            <img
              src={posterVariant === 'a4' ? langAssets.poster.a4PngUrl : langAssets.poster.phoneUrl}
              alt={langAssets.alt_text}
              className={`w-full h-auto block transition ${bwPreview ? 'grayscale contrast-125' : ''}`}
            />
          </div>

          <div className="flex flex-wrap justify-center gap-3 text-xs">
            <a
              href={langAssets.poster.phoneUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 hover:border-amber-400"
            >
              <Download className="h-3.5 w-3.5" />
              Phone PNG ({Math.round((langAssets.poster.phoneBytes || 0) / 1024)} KB)
            </a>
            <a
              href={langAssets.poster.a4PdfUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 hover:border-amber-400"
            >
              <Download className="h-3.5 w-3.5" />
              Printable A4 PDF
            </a>
          </div>
        </div>
      )}

      {activeTab === 'reel' && (langAssets.reel || langAssets.reelError) && (
        <div className="space-y-3 text-center">
          {langAssets.reel ? (
            <>
              <video
                src={langAssets.reel.url}
                controls
                playsInline
                className="mx-auto max-h-[520px] rounded-xl border border-slate-700 bg-black"
              />
              <p className="text-xs text-slate-400">
                {langAssets.reel.durationSec ? `Duration: ~${langAssets.reel.durationSec.toFixed(1)}s • ` : ''}
                {langAssets.reel.bytes ? `Size: ${Math.round(langAssets.reel.bytes / 1024)} KB` : 'Pre-generated sample reel'}
                {langAssets.reel.ttsModelUsed ? ` • Voice: ${langAssets.reel.ttsModelUsed}` : ''}
              </p>
              <a
                href={langAssets.reel.url}
                download
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 hover:border-amber-400"
              >
                <Download className="h-3.5 w-3.5" />
                Download Reel MP4
              </a>
            </>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 text-left">
              <strong>Reel skipped for {currentLang.toUpperCase()}:</strong> {langAssets.reelError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
