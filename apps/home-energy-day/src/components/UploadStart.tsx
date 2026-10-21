import { useState } from 'react';
import { FileUp, LineChart, Loader2, Pencil, Check, ArrowLeft, Sparkles } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import { Bill } from '../lib/bill';
import { UploadResult, useBillUpload } from './BillUpload';
import { BrandMark, Wordmark } from './Brand';

/** Soft pastel wash behind the landing page (peach, sky, butter, mint and lavender). */
export function LandingBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[820px] -z-10 overflow-hidden">
      <div className="absolute -top-28 -left-24 w-[440px] h-[440px] rounded-full bg-[hsl(var(--chart-1)/0.42)] blur-3xl" />
      <div className="absolute top-8 -right-24 w-[420px] h-[420px] rounded-full bg-[hsl(var(--chart-4)/0.4)] blur-3xl" />
      <div className="absolute top-72 left-[18%] w-[380px] h-[380px] rounded-full bg-[hsl(var(--chart-2)/0.32)] blur-3xl" />
      <div className="absolute top-96 right-[16%] w-[360px] h-[360px] rounded-full bg-[hsl(var(--chart-3)/0.4)] blur-3xl" />
      <div className="absolute top-[30rem] -left-16 w-[320px] h-[320px] rounded-full bg-[hsl(var(--chart-5)/0.34)] blur-3xl" />
    </div>
  );
}

const READS = [
  'Usage in each time bracket (kWh)',
  'Prices (c/kWh) and the daily supply charge',
  'Solar exports and your feed-in rate, if you have solar',
  'How many days the bill covers',
];

const STEPS = [
  { n: 1, icon: FileUp, title: 'Upload your bill', body: 'A PDF or photo of your latest electricity bill.', bg: '--chart-1', ink: '--chart-1-ink' },
  { n: 2, icon: LineChart, title: 'We map your energy profile', body: 'Built from your own usage and prices.', bg: '--chart-3', ink: '--chart-3-ink' },
  { n: 3, icon: Sparkles, title: 'See your best upgrade', body: 'Compare systems, savings and payback.', bg: '--chart-4', ink: '--chart-4-ink' },
];

/** The first thing a visitor sees: the Watts Better welcome and a bill upload. Typing the figures in is the alternative. */
export default function UploadStart({ b, set, onResult, onManual, onBack }: {
  b: Bill; set: (b: Bill) => void; onResult: (r: UploadResult) => void; onManual: () => void; onBack?: () => void;
}) {
  const { ref, working, onFile, choose } = useBillUpload(b, set, onResult);
  const [drag, setDrag] = useState(false);
  return (
    <div className="max-w-4xl mx-auto pb-10">
      {/* brand hero */}
      <section className="text-center pt-6 sm:pt-12 pb-7 sm:pb-9">
        <span className="inline-flex items-center rounded-full bg-[hsl(var(--chart-2)/0.55)] text-[hsl(var(--chart-2-ink))] px-3.5 py-1 text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em]">Free solar &amp; battery planner</span>
        <div className="mt-5 flex items-center justify-center gap-3 sm:gap-4">
          <BrandMark className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl sm:rounded-[1.25rem]" iconClass="w-7 h-7 sm:w-9 sm:h-9" />
          <Wordmark className="text-4xl sm:text-6xl leading-none" />
        </div>
        <h1 className="font-serif text-2xl sm:text-4xl font-bold tracking-tight mt-6 sm:mt-7 leading-snug max-w-2xl mx-auto">See what solar and a battery could save you</h1>
        <p className="text-sm sm:text-lg text-muted-foreground mt-3 max-w-xl mx-auto">
          Upload your latest electricity bill. We’ll map your energy profile, then test hundreds of solar and battery combinations to find the best upgrade for your home.
        </p>
      </section>

      {/* upload */}
      <div
        className={cn('rounded-[1.75rem] sm:rounded-[2rem] border-2 border-dashed p-6 sm:p-10 text-center transition-colors max-w-2xl mx-auto bg-white/75 backdrop-blur shadow-[var(--shadow-soft)]',
          drag ? 'border-[hsl(var(--chart-1-ink))] bg-[hsl(var(--chart-1)/0.25)]' : 'border-[hsl(var(--chart-1)/0.85)]')}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}>
        <span className="mx-auto grid place-items-center w-16 h-16 rounded-2xl bg-[hsl(var(--chart-1)/0.45)] text-[hsl(var(--chart-1-ink))]"><FileUp className="w-8 h-8" /></span>
        <h2 className="font-serif text-xl sm:text-2xl font-bold mt-4 leading-tight">Upload your electricity bill</h2>
        <p className="text-sm sm:text-base text-muted-foreground mt-2 max-w-md mx-auto">
          We’ll read the figures for you — you can check and change anything before we build your energy profile.
        </p>
        <button type="button" onClick={choose} disabled={working}
          className="mt-5 inline-flex items-center justify-center h-12 px-8 rounded-full text-base font-bold bg-[hsl(var(--chart-1))] text-[hsl(16_55%_16%)] shadow-md hover:bg-[hsl(var(--chart-1)/0.82)] active:scale-[0.98] transition disabled:opacity-60">
          {working ? <><Loader2 className="w-5 h-5 mr-2 animate-spin" />Reading your bill…</> : <><FileUp className="w-5 h-5 mr-2" />Choose a file</>}
        </button>
        <p className="text-xs text-muted-foreground mt-2.5">PDF or photo · or drag and drop it here</p>
        <input ref={ref} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </div>

      {/* how it works */}
      <div className="grid sm:grid-cols-3 gap-3 mt-8 sm:mt-10">
        {STEPS.map((s) => (
          <div key={s.n} className="rounded-2xl p-4 flex sm:block items-center gap-3.5 border border-white/70 shadow-sm" style={{ background: `hsl(var(${s.bg}) / 0.28)` }}>
            <span className="grid place-items-center w-11 h-11 rounded-xl bg-white/80 shrink-0" style={{ color: `hsl(var(${s.ink}))` }}><s.icon className="w-5 h-5" /></span>
            <div className="sm:mt-3">
              <p className="font-serif font-bold leading-tight" style={{ color: `hsl(var(${s.ink}))` }}>{s.n}. {s.title}</p>
              <p className="text-sm text-foreground/70 mt-0.5">{s.body}</p>
            </div>
          </div>
        ))}
      </div>

      {/* what we need + manual entry */}
      <div className="grid sm:grid-cols-2 gap-3 mt-3">
        <div className="rounded-2xl p-4 sm:p-5 border border-white/70 shadow-sm" style={{ background: 'hsl(var(--chart-3) / 0.22)' }}>
          <p className="text-sm font-bold text-[hsl(var(--chart-3-ink))]">What we need from your bill</p>
          <ul className="mt-2 space-y-1.5">
            {READS.map((r) => <li key={r} className="flex gap-2 text-sm"><span className="grid place-items-center w-5 h-5 rounded-full bg-white/80 text-[hsl(var(--chart-3-ink))] shrink-0 mt-0.5"><Check className="w-3 h-3" /></span>{r}</li>)}
          </ul>
          <p className="text-xs text-foreground/65 mt-3">Your bill has personal details on it. We only need the figures above, so feel free to cover your name and address.</p>
        </div>
        <div className="rounded-2xl p-4 sm:p-5 border border-white/70 shadow-sm flex flex-col justify-center text-center" style={{ background: 'hsl(var(--chart-5) / 0.26)' }}>
          <p className="text-sm font-bold text-[hsl(var(--chart-5-ink))]">Don’t have your bill handy?</p>
          <p className="text-sm text-foreground/70 mt-1">You can type the figures in instead.</p>
          <div>
            <Button variant="outline" className="mt-3 rounded-full bg-white/80 border-white hover:bg-white" onClick={onManual}><Pencil className="w-4 h-4 mr-2" />Enter my figures manually</Button>
          </div>
          {onBack && <div className="mt-2"><Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="w-4 h-4 mr-1" />Back to the figures I entered</Button></div>}
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground mt-8">Watts Better · Brisbane solar &amp; battery planner</p>
    </div>
  );
}
