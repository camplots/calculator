import { useState } from 'react';
import { FileText, FileUp, LineChart, Loader2, Pencil, Plus, Check, ArrowLeft, Sparkles, X } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import { Bill } from '../lib/bill';
import { MAX_FILES, UploadResult, useBillUpload } from './BillUpload';
import ConfirmFigures from './ConfirmFigures';
import { SunBurst } from './Brand';

const READS = [
  'Usage in each time bracket (kWh)',
  'Prices (c/kWh) and the daily supply charge',
  'Solar exports and your feed-in rate, if you have solar',
  'How many days the bill covers',
];

const STEPS = [
  { n: '01', icon: FileUp, title: 'Upload your bill', body: 'A PDF, or photos of every page of your latest electricity bill.', bg: 'bg-[#ffd1e0]', sh: 'sh-navy' },
  { n: '02', icon: LineChart, title: 'We map your energy profile', body: 'Built from your own usage and prices — shown as a chart or as a day of energy flow.', bg: 'bg-[#c9f3dc]', sh: 'sh-navy' },
  { n: '03', icon: Sparkles, title: 'See your best upgrade', body: 'Compare systems, savings and payback.', bg: 'bg-[#ddd2ff]', sh: 'sh-navy' },
];

function Marquee() {
  // enough repeats that one run is wider than any screen, so the loop never shows a gap
  const items = Array.from({ length: 10 }, () => 'Watts Better');
  const run = (k: string) => (
    <div key={k} className="flex items-center shrink-0" aria-hidden={k === 'b' ? true : undefined}>
      {items.map((t, i) => (
        <span key={i} className="flex items-center gap-5 pr-5 font-display uppercase text-xl sm:text-2xl text-[#13204b] whitespace-nowrap">
          {t}<i className="inline-block w-3 h-3 rounded-full bg-[#13204b]" />
        </span>
      ))}
    </div>
  );
  return (
    <div className="bg-[#ffc93c] border-y-4 border-[#13204b] py-2.5 overflow-hidden">
      <div className="marquee-track">{run('a')}{run('b')}</div>
    </div>
  );
}

/** The first thing a visitor sees: the Watts Better welcome and a bill upload. Typing the figures in is the alternative. */
export default function UploadStart({ b, set, onResult, onManual, onBack }: {
  b: Bill; set: (b: Bill) => void; onResult: (r: UploadResult) => void; onManual: () => void; onBack?: () => void;
}) {
  const { ref, files, add, remove, read, working, choose, pending, confirm, skip, notice } = useBillUpload(b, set, onResult);
  const [drag, setDrag] = useState(false);
  return (
    <div>
      {/* hero */}
      <section className="relative overflow-hidden bg-[#13204b] text-white">
        <SunBurst className="hidden lg:block pointer-events-none absolute -right-28 -top-24 w-[620px] max-w-none" />
        <div className="relative max-w-6xl mx-auto px-4 pt-8 pb-14 sm:pt-14 sm:pb-24 grid lg:grid-cols-[1.05fr_1fr] gap-9 lg:gap-12 items-center">
          <div>
            <span className="nb-pill bg-[#ffc93c]">Solar &amp; battery planner</span>
            <h1 className="font-display h-3d on-navy text-[2.9rem] leading-[0.98] sm:text-7xl mt-4 text-white" style={{ ['--h3d' as string]: '#ff8fb1' }}>
              See what solar and a battery could <span className="text-[#ffc93c]">save you</span>
            </h1>
            <p className="text-base sm:text-xl text-white/85 font-semibold mt-5 max-w-xl">
              Upload your latest electricity bill. We’ll map your energy profile, then test hundreds of solar and battery combinations to find the best upgrade for your home.
            </p>
          </div>

          <div
            className={cn('relative nb-card bg-white p-5 sm:p-8 text-center transition-transform', drag && '-translate-y-1')}
            style={{ ['--nb-shadow' as string]: '#ffc93c' }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}>
            <div className={cn('rounded-2xl border-[3px] border-dashed border-[#13204b] px-4 py-7 sm:py-9 transition-colors', drag ? 'bg-[#fff0a8]' : 'bg-[#fff7d1]')}>
              <span className="mx-auto grid place-items-center w-16 h-16 rounded-full bg-[#ffc93c] border-[3px] border-[#13204b] shadow-[3px_3px_0_#13204b] text-[#13204b]"><FileUp className="w-8 h-8" /></span>
              <h2 className="font-display text-3xl sm:text-4xl uppercase mt-4 text-[#13204b]">Upload your electricity bill</h2>
              <p className="text-sm sm:text-base text-[#13204b]/80 font-semibold mt-2 max-w-sm mx-auto">
                We’ll read the figures for you — you can check and change anything before we build your energy profile.
              </p>
              {files.length > 0 && (
                <ul className="mt-5 grid gap-2 text-left">
                  {files.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 rounded-xl border-[3px] border-[#13204b] bg-white px-2.5 py-2">
                      {s.preview
                        ? <img src={s.preview} alt="" className="w-10 h-10 rounded-lg object-cover border-2 border-[#13204b] shrink-0" />
                        : <span className="grid place-items-center w-10 h-10 rounded-lg bg-[#ffd1e0] border-2 border-[#13204b] text-[#13204b] shrink-0"><FileText className="w-5 h-5" /></span>}
                      <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#13204b]">{s.file.name}</span>
                      <button type="button" aria-label={`Remove ${s.file.name}`} onClick={() => remove(s.id)} disabled={working}
                        className="grid place-items-center w-8 h-8 rounded-full border-2 border-[#13204b] bg-[#fff0a8] text-[#13204b] disabled:opacity-40 shrink-0"><X className="w-4 h-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
              {notice && (
                <div role="alert" className="mt-4 rounded-xl border-[3px] border-[#13204b] bg-[#ffd1e0] p-3 text-left">
                  <p className="text-sm font-bold text-[#13204b]">{notice}</p>
                  <button type="button" onClick={onManual} className="mt-1.5 text-sm font-bold underline text-[#13204b]">Enter my figures manually instead</button>
                </div>
              )}
              {files.length === 0 ? (
                <button type="button" onClick={choose} className="nb-btn bg-[#ffc93c] h-12 px-8 text-base mt-5">
                  <FileUp />Choose files
                </button>
              ) : (
                <div className="mt-4 flex flex-col sm:flex-row gap-2.5 justify-center">
                  <button type="button" onClick={read} disabled={working} className="nb-btn bg-[#ffc93c] h-12 px-8 text-base disabled:opacity-60">
                    {working ? <><Loader2 className="animate-spin" />Reading your bill…</> : <><FileUp />Read my bill{files.length > 1 ? ` (${files.length} pages)` : ''}</>}
                  </button>
                  {files.length < MAX_FILES && (
                    <button type="button" onClick={choose} disabled={working} className="nb-btn bg-white h-12 px-6 text-base disabled:opacity-60">
                      <Plus />Add another page or photo
                    </button>
                  )}
                </div>
              )}
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#13204b]/65 mt-3">PDF or photos · add every page · or drag and drop here</p>
              <input ref={ref} type="file" accept="application/pdf,image/*" multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
              <ConfirmFigures pending={pending} onConfirm={confirm} onSkip={skip} />
            </div>
          </div>
        </div>
      </section>

      <Marquee />

      {/* how it works */}
      <section className="bg-[#c9e8ff]">
        <div className="max-w-6xl mx-auto px-4 py-12 sm:py-16">
          <span className="nb-pill">How it works</span>
          <h2 className="font-display h-3d text-4xl sm:text-6xl mt-3 text-[#13204b]">Three steps to your best upgrade</h2>
          <div className="grid md:grid-cols-3 gap-5 sm:gap-6 mt-8">
            {STEPS.map((s) => (
              <div key={s.n} className={cn('nb-card p-5 sm:p-6', s.bg, s.sh)}>
                <div className="flex items-start justify-between gap-3">
                  <p className="font-display text-7xl sm:text-8xl leading-none text-[#13204b]">{s.n}</p>
                  <span className="grid place-items-center w-12 h-12 rounded-full bg-white border-[3px] border-[#13204b] text-[#13204b]"><s.icon className="w-6 h-6" /></span>
                </div>
                <div className="border-t-4 border-[#13204b] mt-3 pt-3">
                  <p className="font-display text-2xl sm:text-3xl uppercase text-[#13204b]">{s.title}</p>
                  <p className="text-sm sm:text-base font-semibold text-[#13204b]/80 mt-1.5">{s.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* what we need + manual entry */}
      <section className="bg-[#ffd1e0] border-t-4 border-[#13204b]">
        <div className="max-w-6xl mx-auto px-4 py-12 sm:py-16 grid md:grid-cols-2 gap-5 sm:gap-6">
          <div className="nb-card bg-white p-5 sm:p-7 sh-navy">
            <span className="nb-pill bg-[#c9f3dc]">What we need</span>
            <h3 className="font-display text-3xl sm:text-4xl uppercase mt-3 text-[#13204b]">From your bill</h3>
            <ul className="mt-4 space-y-2.5">
              {READS.map((r) => <li key={r} className="flex gap-3 text-sm sm:text-base font-semibold"><span className="grid place-items-center w-6 h-6 rounded-full bg-[#6fe0b0] border-2 border-[#13204b] text-[#13204b] shrink-0 mt-0.5"><Check className="w-3.5 h-3.5" strokeWidth={3} /></span>{r}</li>)}
            </ul>
            <p className="text-xs sm:text-sm text-[#13204b]/70 font-semibold mt-4">Your bill has personal details on it. We only need the figures above, so you’re welcome to cover your name and address.</p>
          </div>
          <div className="nb-card bg-[#ffc93c] p-5 sm:p-7 sh-navy flex flex-col justify-center text-center md:text-left">
            <span className="nb-pill bg-white self-center md:self-start">No bill handy?</span>
            <h3 className="font-display text-3xl sm:text-4xl uppercase mt-3 text-[#13204b]">Type the figures in instead</h3>
            <p className="text-sm sm:text-base font-semibold text-[#13204b]/85 mt-2">Takes a couple of minutes — you only need the numbers from the usage section of a recent bill.</p>
            <div className="mt-5 flex flex-wrap gap-3 justify-center md:justify-start">
              <Button variant="outline" size="lg" className="h-11" onClick={onManual}><Pencil className="w-4 h-4" />Enter my figures manually</Button>
              {onBack && <Button variant="ghost" size="sm" className="h-11" onClick={onBack}><ArrowLeft className="w-4 h-4" />Back to the figures I entered</Button>}
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-[#13204b] text-white/80">
        <div className="max-w-6xl mx-auto px-4 py-6 text-center text-xs sm:text-sm font-mono font-bold uppercase tracking-widest">Watts Better · Brisbane solar &amp; battery planner</div>
      </footer>
    </div>
  );
}
