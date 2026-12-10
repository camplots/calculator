import { useState } from 'react';
import { FileText, FileUp, Loader2, Pencil, Plus, ArrowLeft, X } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import { Bill } from '../lib/bill';
import { MAX_FILES, UploadResult, useBillUpload } from './BillUpload';
import ConfirmFigures from './ConfirmFigures';

export function Marquee() {
  // enough repeats that one run is wider than any screen, so the loop never shows a gap
  const steps = ['Your bill', 'Your energy profile', 'Explore solutions', 'Explore a day', 'Save your report', 'Schedule 15-min chat', 'Go out to tender'];
  const items = [...steps, ...steps];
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
    <div className="bg-[#6fe0b0] border-y-4 border-[#13204b] py-2.5 overflow-hidden">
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
        <div className="relative max-w-3xl mx-auto px-4 py-8 sm:py-14">
          <div
            className={cn('relative nb-card bg-white p-5 sm:p-8 text-center transition-transform', drag && '-translate-y-1')}
            style={{ ['--nb-shadow' as string]: '#ff7a2f' }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}>
            <div className={cn('rounded-2xl border-[3px] border-dashed border-[#13204b] px-4 py-7 sm:py-9 transition-colors', drag ? 'bg-[#fff0a8]' : 'bg-[#fff7d1]')}>
              <span className="mx-auto grid place-items-center w-16 h-16 rounded-full bg-[#ffc93c] border-[3px] border-[#13204b] shadow-[3px_3px_0_#13204b] text-[#13204b]"><FileUp className="w-8 h-8" /></span>
              <h2 className="font-display text-3xl sm:text-4xl uppercase mt-4 text-[#13204b]">Upload your electricity bill</h2>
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
                <button type="button" onClick={choose} className="nb-btn bg-[#ff7a2f] h-12 w-full max-w-[16rem] px-5 text-base mt-5">
                  <FileUp />Choose files
                </button>
              ) : (
                <div className="mt-4 flex flex-col sm:flex-row gap-2.5 justify-center">
                  <button type="button" onClick={read} disabled={working} className="nb-btn bg-[#ffc93c] h-12 px-8 text-base disabled:opacity-60">
                    {working ? <><Loader2 className="animate-spin" />Reading your bill…</> : <><FileUp />Read my bill{files.length > 1 ? ` (${files.length} files)` : ''}</>}
                  </button>
                  {files.length < MAX_FILES && (
                    <button type="button" onClick={choose} disabled={working} className="nb-btn bg-white h-12 px-6 text-base disabled:opacity-60">
                      <Plus />Add another file or photo
                    </button>
                  )}
                </div>
              )}
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#13204b]/65 mt-3">Add up to 8 PDFs or bill photos (JPG, PNG, WebP, HEIC or HEIF). A PDF can include multiple pages.</p>
              <input ref={ref} type="file" accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
              <ConfirmFigures pending={pending} onConfirm={confirm} onSkip={skip} />
            </div>
          </div>
        </div>
      </section>

      {/* what we need + manual entry */}
      <section className="bg-[#13204b]">
        <div className="max-w-3xl mx-auto px-4 pb-12 sm:pb-16">
          <div className="nb-card bg-white p-5 sm:p-8 text-center sh-mint">
            <div className="rounded-2xl border-[3px] border-[#13204b] bg-[#fff7d1] px-4 py-7 sm:py-9">
              <span className="mx-auto grid place-items-center w-16 h-16 rounded-full bg-[#6fe0b0] border-[3px] border-[#13204b] shadow-[3px_3px_0_#13204b] text-[#13204b]"><Pencil className="w-7 h-7" /></span>
              <span className="nb-pill mt-4">No bill handy?</span>
              <h3 className="font-display text-3xl sm:text-4xl uppercase mt-3 text-[#13204b]">Enter your figures manually</h3>
              <div className="mt-5 flex flex-col sm:flex-row gap-2.5 justify-center items-center">
                <button type="button" onClick={onManual} className="nb-btn bg-[#ff7a2f] h-12 w-full max-w-[16rem] px-5 text-base"><Pencil />Create energy profile</button>
                {onBack && <Button variant="ghost" size="sm" className="h-11" onClick={onBack}><ArrowLeft className="w-4 h-4" />Back to the figures I entered</Button>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-[#13204b] text-white/80 border-t-2 border-white/10">
        <div className="w-full max-w-6xl mx-auto flex items-center justify-center gap-2 px-3 py-6 whitespace-nowrap">
          <div className="text-sm sm:text-base font-mono font-bold tracking-normal [word-spacing:-0.3em] leading-none">© 2026 Watts Better - Our Respect</div>
          <img src="https://images.fillout.com/orgid-875502/flowpublicid-hqmfh7ywn6/widgetid-default/1szqJFpGw6tKmrWfztDH1H/pasted-image-1794528298160-03jzkh31.png" alt="Aboriginal flag" className="h-4 w-6 sm:h-5 sm:w-[30px] rounded-none object-cover shrink-0" />
        </div>
      </footer>
    </div>
  );
}
