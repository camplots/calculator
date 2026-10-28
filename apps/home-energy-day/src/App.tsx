import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ReceiptText, LineChart, Sparkles, Sun, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import BillForm from './components/BillForm';
import UploadStart from './components/UploadStart';
import { BrandMark, Wordmark } from './components/Brand';
import { UploadResult } from './components/BillUpload';
import ProfileView from './components/ProfileView';
import Recommend from './components/Recommend';
import Explorer from './components/Explorer';
import { PortalDialog, Lead } from './components/PortalPanel';
import { Bill, Calibration, DEFAULT_BILL, billErrors, billLines, tariffOf } from './lib/bill';
import { useDebounce } from 'use-debounce';
import { Loader2 } from 'lucide-react';
import { Settings, Tariff, withTimer } from './lib/sim';
import type { Option, Prices, Uplift } from './lib/types';
import { renderReport, leadPayload as fetchLeadPayload, calibrateBill } from 'zitejs/api';

document.title = 'Watts Better — solar & battery planner';

const STAGES = [
  { icon: ReceiptText, label: 'Your bill', title: 'Start with your current bill', note: 'Enter usage and prices for each time bracket, the supply charge and any solar exports. We add up your figures so you can check them against your bill.' },
  { icon: LineChart, label: 'Your profile', title: 'Replicating your energy profile', note: 'Built from the usage, exports and prices you entered from your electricity bill. Every recommendation is tested against this profile.' },
  { icon: Sparkles, label: 'Best upgrade', title: 'Find the upgrade with the best return', note: 'Systems are sized from whole panels and standard battery sizes, and tested on the electricity plan you’re on now, with the battery filled from your own panels.' },
  { icon: Sun, label: 'Explore a day', title: 'Watch a day with your new system', note: 'Scrub through the day to see where every kWh comes from and what it costs.' },
];

function Stepper({ stage, maxStage, go }: { stage: number; maxStage: number; go: (i: number) => void }) {
  return (
    <nav className="flex gap-1 sm:gap-2 overflow-x-auto py-1">
      {STAGES.map((s, i) => {
        const Icon = i < stage ? Check : s.icon;
        return (
          <button key={s.label} disabled={i > maxStage} onClick={() => go(i)}
            className={cn('flex items-center gap-2 rounded-full border-2 pl-1 pr-3 py-1 text-xs sm:text-sm font-extrabold whitespace-nowrap transition disabled:opacity-40',
              i === stage ? 'bg-[#ffc93c] text-[#13204b] border-[#ffc93c]' : 'border-white/25 text-white/80 hover:bg-white/10')}>
            <span className={cn('grid place-items-center w-6 h-6 rounded-full border-2 border-[#13204b]', i === stage ? 'bg-white text-[#13204b]' : i < stage ? 'bg-[#6fe0b0] text-[#13204b]' : 'bg-white/90 text-[#13204b]')}><Icon className="w-3.5 h-3.5" /></span>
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
  const [prices, setPrices] = useState<Prices | null>(null);
  const [showNote, setShowNote] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [lead, setLead] = useState<Lead | null>(null); // set once the visitor's details are saved to the CRM
  const [uplift, setUplift] = useState<Uplift | null>(null); // how much better a battery-friendly plan looks (the free visitor only sees the size of the gap)
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [intent, setIntent] = useState<'portal' | 'chat'>('portal'); // what opened the details form: unlocking the Portal, or scheduling a chat (which sets the Portal up first)
  const errors = billErrors(bill);
  // the energy profile is replicated on the server once the bill figures settle
  const [calib, setCalib] = useState<Calibration | null>(null);
  const [calibFailed, setCalibFailed] = useState(false);
  const [settledBill] = useDebounce(bill, 500);
  useEffect(() => {
    setCalib(null); setCalibFailed(false);
    if (billErrors(settledBill).length) return;
    let live = true;
    calibrateBill({ bill: settledBill }).then((r) => { if (live) setCalib(r.calib); }).catch(() => { if (live) setCalibFailed(true); });
    return () => { live = false; };
  }, [settledBill]);
  const [clTimer, setClTimer] = useState(false); // the visitor's choice for a controlled load: overnight as it is, or a daytime timer on solar
  const home = useMemo(() => calib && { existingPv: bill.existingPv, existingBatt: bill.existingBatt, loadScale: calib.loadScale, tariff: tariffOf(bill, clTimer) }, [calib, bill, clTimer]);
  const total = billLines(bill).total;
  /** Move the controlled load to a daytime timer (or back): the systems being looked at follow the choice. */
  const setTimer = (on: boolean) => {
    setClTimer(on);
    const follow = (s: Settings | null) => (s ? { ...s, tariff: withTimer(s.tariff, on) } : s);
    setChosen(follow);
    setSim(follow);
  };

  const go = (i: number) => { setStage(i); setMaxStage((m) => Math.max(m, i)); setShowNote(false); };
  // every new page opens at the very top. Done once the new page has rendered, and instantly: a smooth scroll started from the bottom
  // of the long bill form gets cut short when the shorter page swaps in, leaving the visitor part-way down.
  useEffect(() => {
    window.scrollTo(0, 0);
    const id = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => cancelAnimationFrame(id);
  }, [stage]);
  // a system as the day explorer and the report want it: on the visitor's own plan, battery filled from their own panels
  const settingsFor = (o: Option, tariff: Tariff): Settings => ({ existingPv: bill.existingPv, newPv: o.newPv, cap: o.cap, inverter: o.inverter, gridCharge: false, exportLimit: o.exportLimit, threePhase: o.threePhase, loadScale: calib!.loadScale, sunHours: calib!.settings.sunHours, season: calib!.settings.season, tariff });
  // everything saved with the visitor's Portal
  const leadPayload = () => fetchLeadPayload({ bill, calib: calib!, home: home!, prices: prices!, rec: chosen!, cur: sim ?? chosen!, uplift });
  // the report is built on the server from the visitor's figures
  const reportInput = (mode: 'pdf' | 'web') => ({ bill, calib: calib!, home: home!, prices: prices!, rec: chosen!, cur: sim!, chatUrl: lead?.bookingUrl, portalUrl: lead?.portalUrl ?? undefined, hasPortal: !!lead, mode });
  const unlock = (o: Option, tariff: Tariff, p: Prices) => {
    setPrices(p);
    if (!chosen) { const st = settingsFor(o, tariff); setChosen(st); setSim(st); }
    setIntent('portal');
    setUnlockOpen(true);
  };
  const openPortal = () => { setIntent('portal'); setUnlockOpen(true); };
  /**
   * "Schedule 15-min Chat" from anywhere: the calendar opens first. A visitor who already has a Portal just picks a time and confirms.
   * One who doesn't picks a time, then confirms their details, and the lead, the Portal and the booking are all made together, so a chat is
   * never booked with no lead or Portal behind it. The last screen confirms the time and opens the Portal.
   */
  const scheduleChat = (o?: Option, tariff?: Tariff, p?: Prices) => {
    if (p) setPrices(p);
    if (!chosen && o && tariff) { const st = settingsFor(o, tariff); setChosen(st); setSim(st); }
    setIntent('chat');
    setUnlockOpen(true);
  };
  /** Forward button: if something still needs an answer, take the visitor to it and shake it, rather than sitting there greyed out. */
  const next = () => {
    if (errors.length > 0) {
      const el = document.querySelector<HTMLElement>('[data-needs-answer]');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge');
        window.setTimeout(() => el.classList.remove('nudge'), 700);
      }
      toast(errors[0]);
      return;
    }
    go(stage + 1);
  };
  const uploading = stage === 0 && entry === 'upload';
  const toForm = (r: UploadResult | null) => { setSource(r); setEntry('manual'); setVisitedForm(true); };
  useEffect(() => {
    window.scrollTo(0, 0);
    const id = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => cancelAnimationFrame(id);
  }, [entry]);
  const cur = uploading
    ? { ...STAGES[0], title: 'Start with your electricity bill', note: 'Upload a recent bill and we’ll read the figures for you. Prefer to type them in? You can do that instead.' }
    : STAGES[stage];

  return (
    <div className="min-h-screen relative isolate">
      <Toaster />
      <header className="sticky top-0 z-30 bg-[#13204b] border-b-4 border-[#13204b] text-white">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-4">
          <div className="flex items-center gap-2.5 shrink-0"><BrandMark className="w-9 h-9" iconClass="w-5 h-5" /><Wordmark className={cn('text-2xl leading-none', !uploading && 'hidden sm:inline')} /></div>
          {!uploading && <div className="ml-auto min-w-0"><Stepper stage={stage} maxStage={errors.length ? Math.min(maxStage, 0) : maxStage} go={go} /></div>}
        </div>
      </header>

      {uploading && <UploadStart b={bill} set={setBill} onResult={(r) => toForm(r)} onManual={() => toForm(null)} onBack={visitedForm ? () => setEntry('manual') : undefined} />}

      {!uploading && <main className={cn('max-w-6xl mx-auto px-4', stage < 3 && 'pb-24 sm:pb-0')}>
        <div className="pt-5 pb-4 sm:pt-8 sm:pb-6 lg:pt-12 lg:pb-8">
          <span className="nb-pill bg-[#ffc93c]">Step {stage + 1} of {STAGES.length} · Brisbane solar + battery</span>
          <h1 className="font-serif h-3d text-3xl md:text-6xl mt-3 text-[#13204b]">{cur.title}</h1>
          <p className={cn('text-sm sm:text-lg text-[#13204b]/80 font-semibold max-w-2xl mt-2.5 sm:mt-3', !showNote && 'line-clamp-1 sm:line-clamp-none')} onClick={() => setShowNote(true)}>{cur.note}</p>
        </div>

        {stage === 0 && <BillForm b={bill} set={setBill} source={source} onUploadAgain={() => setEntry('upload')} />}
        {stage === 1 && (calib ? <ProfileView b={bill} c={calib} />
          : calibFailed ? <p className="text-sm text-destructive py-10">Couldn’t replicate your energy profile. Please go back, check your figures and try again.</p>
          : <p className="text-sm text-muted-foreground flex items-center gap-2 py-10"><Loader2 className="w-4 h-4 animate-spin" />Replicating your energy profile from your bill…</p>)}
        {stage === 2 && !home && <p className="text-sm text-muted-foreground flex items-center gap-2 py-10"><Loader2 className="w-4 h-4 animate-spin" />Replicating your energy profile from your bill…</p>}
        {stage === 2 && home && (
          <Recommend home={home} lead={lead} onTimer={setTimer} onUnlock={unlock} onSchedule={scheduleChat} onPreview={setUplift} onExplore={(o, tariff, p) => {
            const st = settingsFor(o, tariff);
            setPrices(p); setChosen(st); setSim(st); go(3); toast.success('System loaded into the day explorer');
          }} />
        )}
        {stage === 3 && sim && chosen && home && prices && (
          <Explorer s={sim} setS={(f) => setSim((p) => f(p!))} onReset={() => setSim(chosen)} onTimer={setTimer} rec={chosen} home={home} prices={prices}
            reportDone={reportDone} billDaily={total / Math.max(1, bill.days)} reportBusy={reportBusy} onSchedule={() => scheduleChat()}
            lead={lead} uplift={uplift} onUnlock={openPortal}
            onViewReport={async () => {
              // open the tab straight away (inside the tap, so it isn't blocked), then fill it with the report
              const tab = window.open('', '_blank');
              if (!tab) { toast.error('Please allow pop-ups so the report can open in a new tab.'); return; }
              tab.document.write('<!doctype html><title>Watts Better report</title><p style="font-family:sans-serif;padding:24px;color:#1d2140">Preparing your report…</p>');
              try {
                const { html } = await renderReport(reportInput('web'));
                tab.document.open(); tab.document.write(html ?? ''); tab.document.close();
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
                const { url } = await renderReport(reportInput('pdf'));
                if (!url) throw new Error('No report');
                if (tab) tab.location.href = url; else window.location.href = url;
                toast.success('Report ready — next, save your results to your Portal'); setReportDone(true);
              } catch {
                tab?.close();
                toast.error('Couldn’t create the report. Please try again.');
              } finally { setReportBusy(false); }
            }} />
        )}

        {calib && home && chosen && <PortalDialog open={unlockOpen} onOpenChange={setUnlockOpen} intent={intent} lead={lead} onLead={setLead} getPayload={leadPayload} />}

        {stage < 3 && (
          <div className="fixed sm:static inset-x-0 bottom-0 z-20 border-t-4 border-[#13204b] sm:border-0 bg-[#c9e8ff] sm:bg-transparent px-4 sm:px-0 py-3 sm:py-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-8">
            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" size="sm" className="sm:h-10 sm:px-4" onClick={() => go(stage - 1)} disabled={stage === 0}><ArrowLeft className="w-4 h-4 mr-1" />Back</Button>
              {stage === 0 && (errors.length > 0
                ? <p className="text-xs sm:text-sm font-bold text-[#b42318] text-right flex-1 line-clamp-2"><span className="uppercase tracking-wide">Still needed: </span>{errors[0]}</p>
                : <p className="sm:hidden text-xs text-muted-foreground text-center flex-1 tnum">Bill <b className="text-foreground">${total.toFixed(2)}</b></p>)}
              {stage < 2 && <Button className={cn('btn-go sm:h-11 sm:px-8', errors.length > 0 && 'btn-wait')} aria-disabled={errors.length > 0} onClick={next}><span className="sm:hidden">{stage === 0 ? 'Build my profile' : 'Best upgrade'}</span><span className="hidden sm:inline">{stage === 0 ? 'Replicate my energy profile' : 'Find my best upgrade'}</span><ArrowRight className="w-4 h-4 ml-1" /></Button>}
            </div>
          </div>
        )}
      </main>}
    </div>
  );
}
