import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import InputPanel from './components/InputPanel.jsx';
import PreviewTabs from './components/PreviewTabs.jsx';
import ShareActions from './components/ShareActions.jsx';

const API_BASE = import.meta.env.VITE_API_URL || '';

export default function App() {
  const [health, setHealth] = useState(null);
  const [samples, setSamples] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [activeLang, setActiveLang] = useState('hi');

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
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/90 sticky top-0 z-20 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-amber-400 p-2 text-slate-950">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white">
                EnfoldAI <span className="text-amber-400">Scam Studio</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Make the warning travel faster than the scam
              </p>
            </div>
          </div>

          <div className="text-xs">
            {health?.ok ? (
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-300 font-semibold">
                API Ready
              </span>
            ) : (
              <span className="rounded-full bg-rose-500/15 px-3 py-1 text-rose-300 font-semibold">
                API Offline
              </span>
            )}
          </div>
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
          {result ? (
            <>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs uppercase tracking-wider text-amber-300 font-bold">
                    Classified Scam
                  </span>
                  <h2 className="text-lg font-bold text-white">{result.analysis?.scam_type}</h2>
                </div>
                <span className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs text-slate-400">
                  Model: {result.modelUsed}
                </span>
              </div>

              <PreviewTabs
                result={result}
                activeLang={activeLang}
                setActiveLang={setActiveLang}
              />
              <ShareActions result={result} activeLang={activeLang} />
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-slate-300">
                  Your generated Carousel, Phone &amp; A4 Posters, and Reel will appear here
                </p>
                <p className="text-xs text-slate-500">
                  All personal phone numbers, UPI IDs, and malicious links are stripped automatically. Official helplines (1930, cybercrime.gov.in, Chakshu) are enforced in code.
                </p>
              </div>
              {samples.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Or preview pre-generated samples (with Reels)
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {samples.map((s) => (
                      <button
                        key={s.slug}
                        type="button"
                        onClick={() => {
                          setResult(s);
                          setActiveLang('hi');
                        }}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400 hover:text-amber-200"
                      >
                        {s.slug.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
