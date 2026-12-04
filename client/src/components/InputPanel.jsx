import { useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Mic, Square, Upload, Sparkles } from 'lucide-react';

const SAMPLE_PROMPTS = [
  {
    label: 'Fake KYC SMS',
    text: 'Dear Customer, your bank account will be blocked tonight due to incomplete KYC. Click https://fake-bank-kyc.example.in immediately or call +91 9876543210 to verify your PAN and OTP.',
  },
  {
    label: 'Digital Arrest Advisory',
    text: 'Police advisory: Scammers call victims posing as CBI or narcotics officers, claiming a parcel with illegal items was seized in their name, and force them onto a Skype/WhatsApp video call under "digital arrest" demanding money via UPI to clear their name.',
  },
  {
    label: 'Task / Job Scam',
    text: 'Earn Rs 3000 daily liking YouTube videos from home! Join our Telegram group and deposit Rs 1000 as VIP task registration to unlock Rs 8500 payout.',
  },
];

export default function InputPanel({ onGenerate, loading }) {
  const [inputType, setInputType] = useState('text');
  const [text, setText] = useState(SAMPLE_PROMPTS[0].text);
  const [file, setFile] = useState(null);
  const [languages, setLanguages] = useState(['en', 'hi']);
  const [reelLanguage, setReelLanguage] = useState('hi');
  const [audience, setAudience] = useState('general');
  const [formats, setFormats] = useState(['carousel', 'poster', 'reel']);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  function toggleItem(list, setList, value, minOne = true) {
    if (list.includes(value)) {
      if (minOne && list.length === 1) return;
      const next = list.filter((v) => v !== value);
      setList(next);
      if (setList === setLanguages && !next.includes(reelLanguage)) {
        setReelLanguage(next[0]);
      }
    } else {
      setList([...list, value]);
    }
  }

  async function toggleMicRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const recordedFile = new File([blob], 'voice-note.webm', { type: blob.type });
        setFile(recordedFile);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      alert('Microphone permission unavailable here. Please upload an audio file instead.');
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const activeReelLang = languages.includes(reelLanguage) ? reelLanguage : languages[0];
    onGenerate({ inputType, text, file, languages, reelLanguage: activeReelLang, audience, formats });
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl space-y-5">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
          1. Choose Scam Input
        </span>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[
            { id: 'text', label: 'Text / News', icon: FileText },
            { id: 'image', label: 'Screenshot', icon: ImageIcon },
            { id: 'audio', label: 'Voice Note', icon: Mic },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setInputType(id);
                setFile(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                inputType === id
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {inputType === 'text' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setText(sample.text)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-amber-400 hover:text-amber-300"
              >
                Try: {sample.label}
              </button>
            ))}
          </div>
          <textarea
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste a suspicious SMS, WhatsApp forward, news article, police/RBI advisory, or victim story..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>
      ) : (
        <div className="space-y-3">
          <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-700 bg-slate-950 p-6 text-center cursor-pointer hover:border-amber-400">
            <Upload className="h-6 w-6 text-amber-400" />
            <span className="text-sm font-medium text-slate-200">
              {file
                ? `Selected: ${file.name} (${Math.round(file.size / 1024)} KB)`
                : inputType === 'image'
                  ? 'Upload scam SMS, fake site, QR, or job screenshot (max 8 MB)'
                  : 'Upload call recording or voice note MP3/WAV/M4A (max 15 MB)'}
            </span>
            <input
              type="file"
              accept={inputType === 'image' ? 'image/*' : 'audio/*,video/webm'}
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>

          {inputType === 'audio' && (
            <button
              type="button"
              onClick={toggleMicRecording}
              className={`w-full flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold ${
                recording
                  ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                  : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-amber-400'
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {recording ? 'Stop Recording' : 'Or Record Voice Note via Mic'}
            </button>
          )}

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Optional context (e.g. received on WhatsApp claiming to be courier)..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            2. Languages
          </span>
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'हिन्दी (Hindi)' },
              { id: 'ta', label: 'தமிழ் (Tamil)' },
            ].map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => toggleItem(languages, setLanguages, l.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  languages.includes(l.id)
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            3. Audience Tone
          </span>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="general">General Family WhatsApp</option>
            <option value="seniors">Senior Citizens (50–70, extra calm)</option>
            <option value="students">Students &amp; Job Seekers</option>
            <option value="shopkeepers">Shopkeepers &amp; Merchants (QR/UPI)</option>
          </select>
        </div>
      </div>

      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          4. Formats to Generate
        </span>
        <div className="mt-2 flex flex-wrap gap-2">
          {[
            { id: 'carousel', label: 'Carousel (5–8 slides)' },
            { id: 'poster', label: 'Poster (Phone + A4)' },
            { id: 'reel', label: '9:16 Reel Video (Bonus)' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => toggleItem(formats, setFormats, f.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                formats.includes(f.id)
                  ? 'border-emerald-400 bg-emerald-400/15 text-emerald-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {formats.includes('reel') && (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-400">
              Reel Voiceover Language <span className="text-slate-500">(1 at a time to save TTS quota)</span>:
            </span>
            <div className="flex gap-1.5">
              {languages.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setReelLanguage(l)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold uppercase ${
                    (languages.includes(reelLanguage) ? reelLanguage : languages[0]) === l
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-900 text-slate-300 border border-slate-700'
                  }`}
                >
                  {l === 'hi' ? 'हिन्दी' : l === 'ta' ? 'தமிழ்' : 'EN'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-60 disabled:cursor-not-allowed transition"
      >
        <Sparkles className="h-4 w-4" />
        {loading ? 'Analyzing, Sanitizing & Rendering...' : 'Generate EnfoldAI Scam Pack'}
      </button>
    </form>
  );
}
