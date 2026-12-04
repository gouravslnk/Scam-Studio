import { useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || '';

export default function App() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then((res) => res.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false }));
  }, []);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-lg w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <span className="inline-block rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold tracking-wide text-amber-300">
          EnfoldAI Scam Studio
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">
          Make the warning travel faster than the scam
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Automated Hindi &amp; English carousels, printable posters, and reels from any scam input.
        </p>
        <div className="mt-6 rounded-xl bg-slate-950/70 p-4 text-xs text-slate-300 border border-slate-800">
          API Status:{' '}
          {health === null ? (
            <span className="text-slate-400">Checking...</span>
          ) : health.ok ? (
            <span className="text-emerald-400 font-semibold">Online ({health.model})</span>
          ) : (
            <span className="text-rose-400 font-semibold">Offline</span>
          )}
        </div>
      </div>
    </main>
  );
}
