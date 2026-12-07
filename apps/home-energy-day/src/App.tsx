import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ReceiptText, LineChart, Sparkles, Sun, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import BillForm, { SCREEN_TITLES, billScreens } from './components/BillForm';
import { useIsMobile } from '@project/components/hooks/use-mobile';
import UploadStart, { Marquee } from './components/UploadStart';
import { UploadResult } from './components/BillUpload';
import ProfileView from './components/ProfileView';
import Recommend from './components/Recommend';
import Explorer from './components/Explorer';
import { PortalDialog, Lead } from './components/PortalPanel';
import { Bill, Calibration, START_BILL, billErrors, billErrorsBy, billLines, solidBill, tariffOf } from './lib/bill';
import { useDebounce } from 'use-debounce';
import { Loader2 } from 'lucide-react';
import { Settings, Tariff, withTimer } from './lib/sim';
import type { Home, Option, Prices, Uplift } from './lib/types';
import { leadPayload as fetchLeadPayload, calibrateBill, recommend, type RecommendOutputType } from 'zitejs/api';
import { useWebMCP } from './lib/webmcp';
import CampaignPage from './components/CampaignPages';
import BillSizingArticle from './components/BillSizingArticle';

document.title = 'Watts Better — solar & battery planner';

const STAGES = [
  { icon: ReceiptText, label: 'Your bill', title: 'Start with your current bill', note: 'Tell us whether you have solar, then copy the figures from your bill. We add them up so you can check them against your bill.' },
  { icon: LineChart, label: 'Your Energy Profile', title: 'Your Energy Profile', note: 'Built from the usage, exports and prices you entered from your electricity bill. Every recommendation is tested against this profile.' },
  { icon: Sparkles, label: 'Explore solutions', title: 'Your top performing solutions', note: '' },
  { icon: Sun, label: 'Explore a day', title: 'Your Proposed System' },
];

function Stepper({ stage, maxStage, go }: { stage: number; maxStage: number; go: (i: number) => void }) {
  return (
    <nav className="flex justify-center gap-1 sm:gap-2 overflow-x-auto">
      {STAGES.map((s, i) => {
        const Icon = i < stage ? Check : s.icon;
        return (
          <button key={s.label} disabled={i > maxStage} onClick={() => go(i)}
            className={cn('flex items-center gap-2 rounded-full border-2 pl-0.5 pr-2.5 py-0.5 text-xs sm:text-sm font-extrabold whitespace-nowrap transition disabled:opacity-40',
              i === stage ? 'bg-[#ffc93c] text-[#13204b] border-[#ffc93c]' : 'border-white/25 text-white/80 hover:bg-white/10')}>
            <span className={cn('grid place-items-center w-5 h-5 rounded-full border-2 border-[#13204b]', i === stage ? 'bg-white text-[#13204b]' : i < stage ? 'bg-[#6fe0b0] text-[#13204b]' : 'bg-white/90 text-[#13204b]')}><Icon className="w-3 h-3" /></span>
            <span className={i === stage ? '' : 'hidden sm:inline'}>{s.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function PlannerApp() {
  useWebMCP();
  // `bill` is what the form shows (blank until entered); `solid` is the same bill with blanks as 0, for the sums and the server
  const [bill, setBill] = useState<Bill>(START_BILL);
  const solid = useMemo(() => solidBill(bill), [bill]);
  const [entry, setEntry] = useState<'upload' | 'manual'>(() => new URLSearchParams(window.location.search).get('entry') === 'manual' ? 'manual' : 'upload'); // how the bill figures are captured: upload first, typing them in only if chosen
  const [source, setSource] = useState<UploadResult | null>(null);
  const [visitedForm, setVisitedForm] = useState(() => new URLSearchParams(window.location.search).get('entry') === 'manual');
  const [stage, setStage] = useState(0);
  const [maxStage, setMaxStage] = useState(0);
  const [chosen, setChosen] = useState<Settings | null>(null);
  const [sim, setSim] = useState<Settings | null>(null);
  const [prices, setPrices] = useState<Prices | null>(null);
  const [showNote, setShowNote] = useState(false);
  const [lead, setLead] = useState<Lead | null>(null); // set once the visitor's details are saved to the CRM
  const [uplift, setUplift] = useState<Uplift | null>(null); // how much better a battery-friendly plan looks (the free visitor only sees the size of the gap)
  const [unlockOpen, setUnlockOpen] = useState(false);
  const errors = billErrors(bill);
  // the energy profile is replicated on the server once the bill figures settle
  const [calib, setCalib] = useState<Calibration | null>(null);
  const [calibFailed, setCalibFailed] = useState(false);
  const [recommendation, setRecommendation] = useState<{ home: Home; data: RecommendOutputType } | null>(null);
  const [recommendationBusy, setRecommendationBusy] = useState(false);
  const [recommendationFailed, setRecommendationFailed] = useState(false);
  const [settledBill] = useDebounce(bill, 500);
  useEffect(() => {
    setCalib(null); setCalibFailed(false);
    if (billErrors(settledBill).length) return;
    let live = true;
    calibrateBill({ bill: solidBill(settledBill) }).then((r) => { if (live) setCalib(r.calib); }).catch(() => { if (live) setCalibFailed(true); });
    return () => { live = false; };
  }, [settledBill]);
  const [clTimer, setClTimer] = useState(false); // the visitor's choice for a controlled load: overnight as it is, or a daytime timer on solar
  const home = useMemo(() => calib && { existingPv: solid.existingPv, loadScale: calib.loadScale, loadProfileKw: calib.loadProfileKw, tariff: tariffOf(solid, clTimer), sunHours: calib.settings.sunHours, season: calib.settings.season }, [calib, solid, clTimer]);
  useEffect(() => {
    if (!home) return;
    let live = true;
    setRecommendation(null); setRecommendationBusy(true); setRecommendationFailed(false);
    recommend({ home, threePhase: false })
      .then((data) => { if (live) setRecommendation({ home, data }); })
      .catch(() => { if (live) setRecommendationFailed(true); })
      .finally(() => { if (live) setRecommendationBusy(false); });
    return () => { live = false; };
  }, [home]);
  const recommendationSeed = recommendation?.home === home ? recommendation.data : null;
  const total = billLines(solid).total;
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
  const settingsFor = (o: Option, tariff: Tariff): Settings => ({ existingPv: solid.existingPv, newPv: o.newPv, cap: o.cap, inverter: o.inverter, gridCharge: false, exportLimit: o.exportLimit, threePhase: o.threePhase, loadScale: calib!.loadScale, loadProfileKw: calib!.loadProfileKw, sunHours: calib!.settings.sunHours, season: calib!.settings.season, tariff });
  // everything saved with the visitor's Portal
  const plannerInputs = () => ({ bill: solid, calib: calib!, home: home!, prices: prices!, rec: chosen!, cur: sim ?? chosen!, uplift });
  const leadPayload = () => fetchLeadPayload(plannerInputs());
  const unlock = (o: Option, tariff: Tariff, p: Prices) => {
    setPrices(p);
    if (!chosen) { const st = settingsFor(o, tariff); setChosen(st); setSim(st); }
    setUnlockOpen(true);
  };
  const openPortal = () => setUnlockOpen(true);
  /** Take the visitor to what still needs an answer and shake it, rather than sitting there greyed out. */
  const nudge = (message: string) => {
    const el = document.querySelector<HTMLElement>('[data-needs-answer]');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge');
      window.setTimeout(() => el.classList.remove('nudge'), 700);
    }
    toast(message);
  };
  /** Forward button: on to the next step once the bill is complete. */
  const next = () => {
    if (errors.length > 0) { nudge(errors[0]); return; }
    if (stage === 0 && !checked) { nudge(confirmMsg); return; }
    go(stage + 1);
  };
  const uploading = stage === 0 && entry === 'upload';
  // On a phone the bill form is one part per screen. The footer's Back / Next move between the parts, then on to the energy profile.
  const isPhone = useIsMobile();
  const screens = billScreens(bill);
  const [screenIdx, setScreenIdx] = useState(0);
  const wizard = isPhone && stage === 0 && !uploading;
  const si = Math.min(screenIdx, screens.length - 1);
  const screen = screens[si];
  // the check stage only moves on once they've confirmed the totals match their bill (or chosen which figures to use)
  const checkTotal = errors.length === 0 ? billLines(bill).total : NaN;
  const checked = !!bill.invoiceChoice || (bill.invoiceTotal != null && bill.invoiceTotal > 0 && Number.isFinite(checkTotal) && Math.abs(checkTotal - bill.invoiceTotal) / bill.invoiceTotal < 0.03);
  const confirmMsg = 'Please confirm whether the total matches your bill: tap “Yes, looks right”, or check the figures.';
  const screenErrors = screen === 'check' ? (errors.length ? errors : checked ? [] : [confirmMsg]) : billErrorsBy(bill)[screen];
  const lastScreen = si === screens.length - 1;
  const nextScreen = () => {
    if (screenErrors.length > 0) { nudge(screenErrors[0]); return; }
    setScreenIdx(si + 1);
  };
  useEffect(() => {
    if (!wizard) return;
    window.scrollTo(0, 0);
    const id = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => cancelAnimationFrame(id);
  }, [si]); // eslint-disable-line react-hooks/exhaustive-deps
  const toForm = (r: UploadResult | null) => { setSource(r); setEntry('manual'); setVisitedForm(true); setScreenIdx(0); };

  // The browser's back (and forward) button moves between the planner's own steps — the upload page, each step, and each part of
  // the bill form on a phone — rather than leaving the planner. Every move adds a history entry; going back restores it.
  type Place = { entry: 'upload' | 'manual'; stage: number; screen: number };
  const placeKey = (p: Place) => `${p.entry}|${p.stage}|${p.screen}`;
  const here: Place = { entry, stage, screen: si };
  const lastPlace = useRef<string | null>(null);
  const restoring = useRef(false);
  // what a restored step needs, so going "forward" in history never lands on a step that can't be shown yet
  const ready = useRef({ billOk: false, explorer: false });
  ready.current = { billOk: errors.length === 0, explorer: !!(sim && chosen && prices) };
  useEffect(() => {
    const key = placeKey(here);
    if (lastPlace.current === null) { window.history.replaceState({ ...(window.history.state ?? {}), wbPlace: here }, ''); lastPlace.current = key; return; }
    if (key === lastPlace.current) return;
    lastPlace.current = key;
    if (restoring.current) { restoring.current = false; return; }
    window.history.pushState({ wbPlace: here }, '');
  }, [entry, stage, si]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const p = (e.state as { wbPlace?: Place } | null)?.wbPlace;
      if (!p) return;
      let stageTo = p.stage;
      if (stageTo > 0 && !ready.current.billOk) stageTo = 0;
      if (stageTo === 3 && !ready.current.explorer) stageTo = 2;
      const to: Place = { entry: p.entry, stage: stageTo, screen: p.screen };
      if (placeKey(to) === lastPlace.current) return;
      restoring.current = true;
      setEntry(to.entry); setStage(to.stage); setScreenIdx(to.screen); setShowNote(false);
      setMaxStage((m) => Math.max(m, to.stage));
      if (to.entry === 'manual') setVisitedForm(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    const id = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => cancelAnimationFrame(id);
  }, [entry]);
  // on a phone each part of the bill form gets its own heading, so the intro isn't repeated on every screen
  const PART_HEADINGS: Record<typeof screen, { title: string; note?: string }> = {
    solar: { title: 'Let’s start with an electricity bill', note: 'But first, do you have existing solar?' },
    period: { title: 'Your billing period', note: 'The dates your bill covers and its daily supply charge.' },
    usage: { title: 'Your usage', note: 'The kWh and price for each time bracket on your bill.' },
    controlled: { title: 'Controlled load', note: 'Only if your bill lists one, usually hot water on its own circuit.' },
    system: { title: 'Your solar system', note: 'Your exports, feed-in rate and the size of your system.' },
    check: { title: 'Check your total' },
  };
  const cur = uploading
    ? { ...STAGES[0], title: 'Start with your electricity bill', note: 'Upload a recent bill and we’ll read the figures for you. Prefer to type them in? You can do that instead.' }
    : wizard ? { ...STAGES[0], ...PART_HEADINGS[screen] }
    : STAGES[stage];

  return (
    <div className="min-h-screen relative isolate">
      <Toaster position="top-center" />
      <header className={cn('sticky top-0 z-30', uploading ? 'bg-[#ffc93c]' : 'bg-[#13204b] text-white')}>
        {uploading ? <Marquee /> : (
          <div className="max-w-6xl mx-auto px-4 py-1.5">
            <Stepper stage={stage} maxStage={errors.length ? Math.min(maxStage, 0) : maxStage} go={go} />
          </div>
        )}
      </header>

      {uploading && <UploadStart b={bill} set={setBill} onResult={(r) => toForm(r)} onManual={() => toForm(null)} onBack={visitedForm ? () => setEntry('manual') : undefined} />}

      {!uploading && <main className={cn('max-w-6xl mx-auto px-4', stage < 3 && 'pb-24 sm:pb-0')}>
        <div className="pt-3 pb-5 sm:pt-6 sm:pb-6 lg:pt-8">
          <h1 className={cn('font-serif h-3d text-2xl sm:text-4xl md:text-5xl tracking-wide text-[#13204b]', stage === 2 && "after:mt-2 after:block after:h-1.5 after:w-16 after:rounded-full after:bg-[hsl(var(--heading-lavender))] after:content-['']")}>{cur.title}</h1>
          {cur.note && <p className={cn('text-sm sm:text-lg text-[#13204b]/80 font-semibold max-w-2xl mt-3 sm:mt-4', !showNote && !wizard && 'line-clamp-1 sm:line-clamp-none')} onClick={() => setShowNote(true)}>{cur.note}</p>}
        </div>

        {stage === 0 && wizard && (
          <div className="mb-4" aria-label={`Part ${si + 1} of ${screens.length}: ${SCREEN_TITLES[screen]}`}>
            <div className="flex gap-1">{screens.map((s, i) => <span key={s} className={cn('h-1.5 flex-1 rounded-full', i <= si ? 'bg-[#13204b]' : 'bg-[#13204b]/15')} />)}</div>
            <p className="mt-1.5 text-xs font-bold uppercase tracking-wide text-[#13204b]/70">Part {si + 1} of {screens.length}</p>
          </div>
        )}
        {stage === 0 && <BillForm b={bill} set={setBill} source={source} onUploadAgain={() => setEntry('upload')} screen={wizard ? screen : undefined} />}
        {stage === 1 && (calib ? <ProfileView b={solid} c={calib} />
          : calibFailed ? <p className="text-sm text-destructive py-10">Couldn’t replicate your energy profile. Please go back, check your figures and try again.</p>
          : <p className="text-sm text-muted-foreground flex items-center gap-2 py-10"><Loader2 className="w-4 h-4 animate-spin" />Replicating your energy profile from your bill…</p>)}
        {stage === 2 && !home && <p className="text-sm text-muted-foreground flex items-center gap-2 py-10"><Loader2 className="w-4 h-4 animate-spin" />Replicating your energy profile from your bill…</p>}
        {stage === 2 && home && (
          <Recommend home={home} seed={recommendationSeed} onTimer={setTimer} onPreview={setUplift} onExplore={(pick, _picks, tariff, p) => {
            const st = settingsFor(pick.o, tariff);
            setPrices(p);
            setChosen(st); setSim(st); go(3); toast.success('System loaded into the day explorer');
          }} />
        )}
        {stage === 3 && sim && chosen && home && prices && (
          <Explorer s={sim} setS={(f) => setSim((p) => f(p!))} onReset={() => setSim(chosen)} onTimer={setTimer} rec={chosen} home={home} prices={prices}
            billDaily={total / Math.max(1, solid.days)} billParts={(() => { const L = billLines(solid), d = Math.max(1, solid.days); return { energy: L.energy / d, supply: L.supply / d, controlled: (L.controlled?.cost ?? 0) / d, credit: L.credit / d, energyKwh: L.kWh / d, controlledKwh: (L.controlled?.kWh ?? 0) / d, exportKwh: solid.exported / d, exportRate: solid.tariff.feedIn, exportRate2: solid.tariff.feedInTier?.rate2, exportFirstKwh: solid.tariff.feedInTier?.firstKwh }; })()}
            lead={lead} onUnlock={openPortal} />
        )}

        {calib && home && chosen && <PortalDialog open={unlockOpen} onOpenChange={setUnlockOpen} intent="portal" lead={lead} onLead={setLead} getPayload={leadPayload} plannerInputs={plannerInputs} />}

        {stage < 3 && (
          <div className="fixed sm:static inset-x-0 bottom-0 z-20 border-t-4 border-[#13204b] sm:border-0 bg-[#c9e8ff] sm:bg-transparent px-4 sm:px-0 py-3 sm:py-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-8">
            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" size="sm" className="sm:h-10 sm:px-4" onClick={() => (wizard && si > 0 ? setScreenIdx(si - 1) : go(stage - 1))} disabled={stage === 0 && !(wizard && si > 0)}><ArrowLeft className="w-4 h-4 mr-1" />Back</Button>
              {stage === 0 && !wizard && errors.length > 0 && <p className="text-xs sm:text-sm font-bold text-[#b42318] text-right flex-1 line-clamp-2"><span className="uppercase tracking-wide">Still needed: </span>{errors[0]}</p>}
              {stage === 0 && wizard && lastScreen && errors.length === 0 && <p className="text-xs text-muted-foreground text-center flex-1 tnum">Bill <b className="text-foreground">${total.toFixed(2)}</b></p>}
              {stage === 0 && wizard && !lastScreen && (
                <Button className={cn('btn-go', screenErrors.length > 0 && 'btn-wait')} aria-disabled={screenErrors.length > 0} onClick={nextScreen}>Next: {SCREEN_TITLES[screens[si + 1]]}<ArrowRight className="w-4 h-4 ml-1" /></Button>
              )}
              {stage < 2 && !(stage === 0 && wizard && !lastScreen) && <Button className={cn('sm:h-11 sm:px-8', stage === 0 && !bill.invoiceChoice ? 'bg-muted text-primary border-2 border-primary/25 shadow-none hover:bg-muted/80' : 'btn-go', !(stage === 0 && !bill.invoiceChoice) && errors.length > 0 && 'btn-wait')} aria-disabled={errors.length > 0} onClick={next}><span className="sm:hidden">{stage === 0 ? 'My Energy Profile' : 'Explore solutions'}</span><span className="hidden sm:inline">{stage === 0 ? 'My Energy Profile' : 'Explore solutions'}</span><ArrowRight className="w-4 h-4 ml-1" /></Button>}
            </div>
          </div>
        )}
      </main>}
    </div>
  );
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/solar-battery-calculator') return <CampaignPage campaignKey="core" />;
  if (path === '/add-a-battery') return <CampaignPage campaignKey="battery" />;
  if (path === '/solar-quote-comparison') return <CampaignPage campaignKey="quotes" />;
  if (path === '/blog/how-to-size-solar-and-battery-from-electricity-bill') return <BillSizingArticle />;
  return <PlannerApp />;
}
