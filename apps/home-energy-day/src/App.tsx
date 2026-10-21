import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ReceiptText, LineChart, Sparkles, Sun, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import BillForm from './components/BillForm';
import UploadStart, { LandingBackdrop } from './components/UploadStart';
import { BrandMark, Wordmark } from './components/Brand';
import { UploadResult } from './components/BillUpload';
import ProfileView from './components/ProfileView';
import Recommend from './components/Recommend';
import Explorer from './components/Explorer';
import PortalPanel, { Lead } from './components/PortalPanel';
import { Bill, DEFAULT_BILL, billErrors, billLines, calibrate } from './lib/bill';
import { Settings } from './lib/sim';
import { DEFAULT_PRICES, Prices } from './lib/optimise';
import { buildReport } from './lib/report';
import { buildLeadNotes, buildLeadEnergy } from './lib/crm';
import { renderReport } from 'zitejs/api';

document.title = 'Watts Better — solar & battery planner';

const STAGES = [
  { icon: ReceiptText, label: 'Your bill', title: 'Start with your current bill', note: 'Enter usage and prices for each time bracket, the supply charge and any solar exports. We add up your figures so you can check them against your bill.' },
  { icon: LineChart, label: 'Your profile', title: 'Replicating your energy profile', note: 'Built from the usage, exports and prices you entered from your electricity bill. Every recommendation is tested against this profile.' },
  { icon: Sparkles, label: 'Best upgrade', title: 'Find the upgrade with the best return', note: 'Systems are sized from whole panels and standard battery sizes. Switch on grid charging to re-size them for a cheap or free midday window, like Solar Sharer.' },
  { icon: Sun, label: 'Explore a day', title: 'Watch a day with your new system', note: 'Scrub through the day to see where every kWh comes from and what it costs.' },
];

function Stepper({ stage, maxStage, go }: { stage: number; maxStage: number; go: (i: number) => void }) {
  return (
    <nav className="flex gap-1 sm:gap-2 overflow-x-auto">
      {STAGES.map((s, i) => {
        const Icon = i < stage ? Check : s.icon;
        return (
          <button key={s.label} disabled={i > maxStage} onClick={() => go(i)}
            className={cn('flex items-center gap-2 rounded-full pl-1.5 pr-3 py-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition disabled:opacity-40',
              i === stage ? 'bg-primary text-primary-foreground shadow' : 'hover:bg-muted text-muted-foreground')}>
            <span className={cn('grid place-items-center w-6 h-6 rounded-full', i === stage ? 'bg-accent text-accent-foreground' : i < stage ? 'bg-emerald-500 text-white' : 'bg-muted')}><Icon className="w-3.5 h-3.5" /></span>
            <span className={i === stage ? '' : 'hidden sm:inline'}>{s.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default function App() {
  const [bill, setBill] = useState<Bill>(DEFAULT_BILL);
  const [entry, setEntry] = useState<'upload' | 'manual'>('upload'); // how the bill figures are captured: upload first, typing them in only if chosen
  const [source, setSource] = useState<UploadResult | null>(null);
  const [visitedForm, setVisitedForm] = useState(false);
  const [stage, setStage] = useState(0);
  const [maxStage, setMaxStage] = useState(0);
  const [chosen, setChosen] = useState<Settings | null>(null);
  const [sim, setSim] = useState<Settings | null>(null);
  const [prices, setPrices] = useState<Prices>(DEFAULT_PRICES);
  const [showNote, setShowNote] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [lead, setLead] = useState<Lead | null>(null); // set once the visitor's details are saved to the CRM
  const errors = billErrors(bill);
  const calib = useMemo(() => (errors.length ? null : calibrate(bill)), [bill, errors.length]);
  const home = useMemo(() => calib && { existingPv: bill.existingPv, existingBatt: bill.existingBatt, loadScale: calib.loadScale, tariff: bill.tariff }, [calib, bill]);
  const total = billLines(bill).total;

  const go = (i: number) => { setStage(i); setMaxStage((m) => Math.max(m, i)); setShowNote(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const uploading = stage === 0 && entry === 'upload';
  const toForm = (r: UploadResult | null) => { setSource(r); setEntry('manual'); setVisitedForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const cur = uploading
    ? { ...STAGES[0], title: 'Start with your electricity bill', note: 'Upload a recent bill and we’ll read the figures for you. Prefer to type them in? You can do that instead.' }
    : STAGES[stage];

  return (
    <div className="min-h-screen relative isolate">
      <Toaster />
      {uploading
        ? <LandingBackdrop />
        : <div className="absolute inset-x-0 top-0 h-[420px] -z-10 bg-[radial-gradient(ellipse_at_top_right,hsl(var(--accent)/0.22),transparent_60%),radial-gradient(ellipse_at_top_left,hsl(var(--chart-4)/0.25),transparent_55%)]" />}
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-4">
          <div className="flex items-center gap-2 shrink-0"><BrandMark className="w-8 h-8" iconClass="w-4 h-4" /><Wordmark className={cn('text-lg', !uploading && 'hidden sm:inline')} /></div>
          {!uploading && <div className="ml-auto min-w-0"><Stepper stage={stage} maxStage={errors.length ? Math.min(maxStage, 0) : maxStage} go={go} /></div>}
        </div>
      </header>

      <main className={cn('max-w-6xl mx-auto px-4', stage < 3 && !uploading && 'pb-24 sm:pb-0')}>
        {!uploading && <div className="pt-4 pb-3 sm:pt-6 sm:pb-5 lg:pt-10 lg:pb-7">
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.18em] text-accent">Step {stage + 1} of 4 · Brisbane solar + battery</p>
          <h1 className="font-serif text-2xl md:text-5xl font-extrabold tracking-tight mt-1 leading-tight">{cur.title}</h1>
          <p className={cn('text-sm sm:text-base text-muted-foreground max-w-2xl mt-1.5 sm:mt-2', !showNote && 'line-clamp-1 sm:line-clamp-none')} onClick={() => setShowNote(true)}>{cur.note}</p>
        </div>}

        {uploading && <UploadStart b={bill} set={setBill} onResult={(r) => toForm(r)} onManual={() => toForm(null)} onBack={visitedForm ? () => setEntry('manual') : undefined} />}
        {stage === 0 && !uploading && <BillForm b={bill} set={setBill} source={source} onUploadAgain={() => setEntry('upload')} />}
        {stage === 1 && calib && <ProfileView b={bill} c={calib} />}
        {stage === 2 && home && (
          <Recommend home={home} onExplore={(o, tariff, p) => {
            const st: Settings = { existingPv: bill.existingPv, newPv: o.newPv, cap: o.cap, inverter: o.inverter, gridCharge: o.gridCharge, exportLimit: o.exportLimit, threePhase: o.threePhase, cloud: 0, loadScale: calib!.loadScale, sunHours: calib!.settings.sunHours, tariff };
            setPrices(p); setChosen(st); setSim(st); go(3); toast.success('System loaded into the day explorer');
          }} />
        )}
        {stage === 3 && sim && chosen && home && (
          <Explorer s={sim} setS={(f) => setSim((p) => f(p!))} onReset={() => setSim(chosen)} rec={chosen} home={home} prices={prices}
            reportDone={reportDone} billDaily={total / Math.max(1, bill.days)} reportBusy={reportBusy} bookingUrl={lead?.bookingUrl}
            portal={<PortalPanel lead={lead} onLead={setLead} getPayload={() => ({
              notes: buildLeadNotes({ bill, calib: calib!, home, prices, rec: chosen, cur: sim }),
              energy: buildLeadEnergy({ bill, calib: calib!, rec: chosen, cur: sim }),
              reportHtml: buildReport({ bill, calib: calib!, home, prices, rec: chosen, cur: sim }),
            })} />}
            onViewReport={() => {
              // open the tab straight away (inside the tap, so it isn't blocked), then fill it with the report
              const tab = window.open('', '_blank');
              if (!tab) { toast.error('Please allow pop-ups so the report can open in a new tab.'); return; }
              tab.document.write('<!doctype html><title>Watts Better report</title><p style="font-family:sans-serif;padding:24px;color:#1d2140">Preparing your report…</p>');
              try {
                const html = buildReport({ bill, calib: calib!, home, prices, rec: chosen, cur: sim }, 'web');
                tab.document.open(); tab.document.write(html); tab.document.close();
                setReportDone(true);
              } catch {
                tab.close();
                toast.error('Couldn’t open the report. Please try again.');
              }
            }}
            onFullReport={async () => {
              setReportBusy(true);
              const tab = window.open('', '_blank');
              try {
                await new Promise((r) => setTimeout(r, 30));
                const html = buildReport({ bill, calib: calib!, home, prices, rec: chosen, cur: sim });
                const { url } = await renderReport({ html });
                if (tab) tab.location.href = url; else window.location.href = url;
                toast.success('Report ready — next, book your free 15-min chat'); setReportDone(true);
              } catch {
                tab?.close();
                toast.error('Couldn’t generate the report. Please try again.');
              } finally { setReportBusy(false); }
            }} />
        )}

        {stage < 3 && !uploading && (
          <div className="fixed sm:static inset-x-0 bottom-0 z-20 border-t sm:border-0 bg-background/95 sm:bg-transparent backdrop-blur sm:backdrop-blur-none px-4 sm:px-0 py-3 sm:py-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-8">
            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" size="sm" className="sm:h-10 sm:px-4" onClick={() => go(stage - 1)} disabled={stage === 0}><ArrowLeft className="w-4 h-4 mr-1" />Back</Button>
              {stage === 0 && (errors.length > 0
                ? <p className="text-xs text-destructive text-right flex-1 line-clamp-2">{errors[0]}</p>
                : <p className="sm:hidden text-xs text-muted-foreground text-center flex-1 tnum">Bill <b className="text-foreground">${total.toFixed(2)}</b></p>)}
              {stage < 2 && <Button className="sm:h-11 sm:px-8" onClick={() => go(stage + 1)} disabled={errors.length > 0}>{stage === 0 ? 'Replicate my energy profile' : 'Find my best upgrade'}<ArrowRight className="w-4 h-4 ml-1" /></Button>}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
