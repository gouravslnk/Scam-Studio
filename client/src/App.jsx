import { useEffect, useState } from 'react';
import { PhoneCall, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import InputPanel from './components/InputPanel.jsx';
import PreviewTabs from './components/PreviewTabs.jsx';
import ShareActions from './components/ShareActions.jsx';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export default function App() {
  const [health, setHealth] = useState(null);
  const [samples, setSamples] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [activeLang, setActiveLang] = useState('hi');
  const [helpOpen, setHelpOpen] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then((res) => res.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false }));
    fetch(`${API_BASE}/api/samples`)
      .then((res) => res.json())
      .then((d) => setSamples(d.samples || []))
      .catch(() => {});
  }, []);

  async function handleGenerate({ inputType, text, file, languages, reelLanguage, audience, formats }) {
    setError('');
    if (inputType === 'text' && !text.trim()) {
      setError('Please enter scam text, news, or an advisory.');
      return;
    }
    if ((inputType === 'image' || inputType === 'audio') && !file) {
      setError(`Please upload a ${inputType} file first.`);
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('inputType', inputType);
      formData.append('text', text || '');
      formData.append('audience', audience);
      formData.append('languages', JSON.stringify(languages));
      if (reelLanguage) formData.append('reelLanguage', reelLanguage);
      formData.append('formats', JSON.stringify(formats));
      if (file) formData.append('file', file);

      const res = await fetch(`${API_BASE}/api/generate`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');

      setResult(data);
      const preferredLang =
        formats.includes('reel') && reelLanguage && languages.includes(reelLanguage)
          ? reelLanguage
          : languages.includes('hi')
            ? 'hi'
            : languages[0];
      setActiveLang(preferredLang);
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20">
      <header className="border-b border-slate-800 bg-slate-950/90 sticky top-0 z-20 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/logo.svg" alt="Scam Studio logo" className="h-9 w-9 rounded-xl shadow-md" />
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white">
                Scam <span className="text-amber-400">Studio</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Make the warning travel faster than the scam
              </p>
            </div>
          </div>

          <a
            href="https://enfold.ai"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1.5 text-xs font-bold tracking-wide text-amber-300 hover:bg-amber-400/20 transition"
          >
            Enfold.AI
          </a>

          {/* <div className="flex items-center gap-2.5 text-xs">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-amber-200 font-semibold">
              <PhoneCall className="h-3.5 w-3.5" />
              1930 • cybercrime.gov.in • Chakshu
            </span>
            {health?.ok ? (
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-300 font-semibold">
                API Ready
              </span>
            ) : (
              <span className="rounded-full bg-rose-500/15 px-3 py-1 text-rose-300 font-semibold">
                API Offline
              </span>
            )}
          </div> */}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <InputPanel onGenerate={handleGenerate} loading={loading} />
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {samples.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Verified Samples (with Reels):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {samples.map((s) => (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() => {
                      setResult(s);
                      setActiveLang('hi');
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      result?.slug === s.slug
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-amber-400'
                    }`}
                  >
                    {s.slug.replace(/^\d+_/, '').replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-amber-400/30 bg-slate-900/80 p-10 text-center space-y-4">
              <Loader2 className="h-9 w-9 animate-spin text-amber-400 mx-auto" />
              <div className="space-y-1.5">
                <p className="text-base font-bold text-white">
                  Generating your Scam Awareness Pack…
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Analyzing scam patterns with Gemini, scrubbing personal details &amp; links, and rendering accessible English/Hindi visuals. First request after server sleep can take ~30 seconds.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1 text-[11px]">
                <span className="rounded-full bg-slate-950 border border-slate-800 px-3 py-1 text-amber-200">
                  1. Scam Analysis
                </span>
                <span className="rounded-full bg-slate-950 border border-slate-800 px-3 py-1 text-emerald-300">
                  2. PII &amp; Link Sanitization
                </span>
                <span className="rounded-full bg-slate-950 border border-slate-800 px-3 py-1 text-slate-300">
                  3. Visual Rendering
                </span>
              </div>
            </div>
          ) : result ? (
            <>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs uppercase tracking-wider text-amber-300 font-bold">
                    Classified Scam
                  </span>
                  <h2 className="text-lg font-bold text-white">{result.analysis?.scam_type}</h2>
                </div>
                {/* <span className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs text-slate-400">
                  Model: {result.modelUsed}
                </span> */}
              </div>

              <PreviewTabs
                result={result}
                activeLang={activeLang}
                setActiveLang={setActiveLang}
              />
              <ShareActions result={result} activeLang={activeLang} />
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">
                Your generated Carousel, Phone &amp; A4 Posters, and Reel will appear here
              </p>
              <p className="text-xs text-slate-500">
                All personal phone numbers, UPI IDs, and malicious links are stripped automatically. Official helplines (1930, cybercrime.gov.in, Chakshu) are enforced in code.
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Fixed corner Official India Cyber Help & Legal Info block */}
      <aside className="fixed bottom-4 right-4 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-amber-400/40 bg-slate-900/95 shadow-2xl backdrop-blur">
        <button
          type="button"
          onClick={() => setHelpOpen((o) => !o)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-left"
        >
          <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <PhoneCall className="h-3.5 w-3.5" />
            Official Cyber Help &amp; Legal Info
          </span>
          {helpOpen ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          )}
        </button>
        {helpOpen && (
          <div className="px-4 pb-3.5 pt-1 space-y-1.5 text-xs text-slate-300 border-t border-slate-800">
            <p>
              <strong className="text-white">Call 1930:</strong> National Cybercrime Helpline (24×7)
            </p>
            <p>
              <strong className="text-white">cybercrime.gov.in:</strong> Report online financial fraud
            </p>
            <p>
              <strong className="text-white">Chakshu (sancharsaathi.gov.in):</strong> Flag scam calls/SMS
            </p>
            <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
              Awareness only — never share OTP/PIN. All PII &amp; links are auto-scrubbed.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
