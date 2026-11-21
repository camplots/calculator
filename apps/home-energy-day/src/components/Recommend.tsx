import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { recommend, planUplift } from 'zitejs/api';
import { Zap, ArrowRight, Loader2, ChevronDown } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { cn } from '@project/components/lib/utils';
import { Home, Option, Pick as Rec, Prices, Recommendation, THREE_PHASE_CAP, WARRANTY_HEALTH, Uplift, fmtKw } from '../lib/types';
import ControlledLoadCard from './ControlledLoad';
import { Tariff, dollars } from '../lib/sim';

type Result = Recommendation;
export const yrs = (p: number) => (p < 50 ? `${p.toFixed(1)} yrs` : '—');

function Metrics({ o, baseCost }: { o: Option; baseCost: number }) {
  const m: [string, string][] = [
    ['Upfront', dollars(o.upfront)], ['Saves / yr', dollars(o.yearlySaving)], ['Payback', yrs(o.payback)],
    ['10-yr net', dollars(o.tenYear)], ['10-yr ROI', `${Math.round(o.roi)}%`], ['Self-powered', `${Math.round(o.selfPct)}%`],
  ];
  return (
    <div className="grid w-full min-w-0 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2 mt-3">
      {m.map(([k, v]) => <div key={k} className="min-w-0 rounded-xl border-2 border-[#13204b]/15 bg-background/80 px-1.5 py-2 text-center flex flex-col items-center justify-center min-h-[58px]"><div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-tight">{k}</div><div className="max-w-full break-words font-bold tnum text-sm sm:text-base mt-0.5 leading-tight">{v}</div></div>)}
      <p className="col-span-full text-[11px] text-muted-foreground tnum text-center leading-relaxed mt-1">
        Bill drops from {dollars(baseCost)} to {dollars(o.cost)} a year. Saving grows to {dollars(o.saving10)}/yr by year 10 (today’s prices) as usage rises.
        {o.cap > 0 && ` Battery ~${Math.round(o.cyclesYr)} cycles/yr → ~${Math.round(o.health10 * 100)}% capacity at year 10${o.health10 <= WARRANTY_HEALTH + 0.001 ? ' (warranty floor)' : ''}.`}
      </p>
    </div>
  );
}

function OptionCard({ o, title, blurb, baseCost, tone, onPick }: { o: Option; title: string; blurb?: string; baseCost: number; tone: string; onPick: () => void }) {
  const panels = Math.round(o.newPv / o.panelKw);
  return (
    <div className={cn('box-border w-full min-w-0 max-w-full rounded-2xl border-[3px] border-[#13204b] shadow-[5px_5px_0_#13204b] p-3 sm:p-4', tone)}>
      <div className="flex flex-col items-center text-center gap-3">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-accent">{title}</p>
          <p className="font-serif text-base sm:text-lg font-bold mt-0.5 leading-snug">
            {o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar` : 'No new solar'} · {fmtKw(o.cap)} kWh battery{o.cap > 0 ? ` · ${o.inverter} kW inverter` : ''}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {o.newPv > 0 ? `${panels} × ${Math.round(o.panelKw * 1000)} W panels. ` : ''}{blurb}
          </p>
        </div>
        <Button size="default" variant="default" className="btn-go h-12 w-full sm:w-auto shrink-0 px-6 text-base font-extrabold hover:brightness-105" onClick={onPick}>Explore <ArrowRight className="ml-1 h-5 w-5" /></Button>
      </div>
      <Metrics o={o} baseCost={baseCost} />
    </div>
  );
}

/**
 * The recommended systems as a short list that fits the screen: each row is a summary, and tapping it opens the full card.
 * Each recommendation type has its own soft pastel background.
 */
function pickHeading(p: Rec) {
  const names: string[] = [];
  if (p.keys.includes('overall')) names.push('Best Overall');
  if (p.keys.includes('roi')) names.push('Best Return Over 10 Years');
  if (p.keys.includes('payback')) names.push('Fastest Break Even');
  if (p.keys.includes('independence')) names.push('Most Energy Independent');
  return names.join(' & ');
}

function pickTone(p: Rec) {
  if (p.keys.includes('overall')) return 'solution-overall';
  if (p.keys.includes('payback') || p.keys.includes('roi')) return 'solution-payback';
  return 'solution-independent';
}

function TopRoiOptions({ options, baseCost, onPick }: { options: Option[]; baseCost: number; onPick: (pick: Rec) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const description = 'Ranked by accumulated bill savings over 10 years divided by upfront system cost.';
  return (
    <section className="space-y-2">
      <div className="rounded-xl border-2 border-[#13204b]/20 bg-card px-3.5 py-3">
        <p className="text-xs font-extrabold uppercase tracking-wide text-accent">Best Return on Investment · Top {options.length}</p>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      {options.map((o, index) => {
        const pick: Rec = { key: 'roi', keys: ['roi'], label: `ROI option ${index + 1}`, blurb: description, o };
        const expanded = open === index;
        return (
          <div key={`${o.newPv}-${o.cap}-${index}`}>
            {expanded ? (
              <div className="space-y-1.5">
                <OptionCard o={o} title={`ROI option ${index + 1} · ${Math.round(o.roi)}%`} blurb={description} baseCost={baseCost} tone="solution-payback" onPick={() => onPick(pick)} />
                <button type="button" onClick={() => setOpen(null)} className="inline-flex items-center gap-1 px-1 text-xs font-bold text-muted-foreground">
                  Show less <ChevronDown className="h-3.5 w-3.5 rotate-180" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setOpen(index)} aria-expanded={false}
                className="solution-payback flex w-full items-center gap-3 rounded-2xl border-[3px] border-[#13204b] px-3.5 py-3 text-left shadow-[5px_5px_0_#13204b]">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#13204b] bg-white text-sm font-extrabold">{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold uppercase tracking-wide text-accent">{Math.round(o.roi)}% 10-year ROI</span>
                  <span className="mt-0.5 block font-serif text-[15px] font-bold leading-snug sm:text-lg">{o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar` : 'No new solar'} · {o.cap > 0 ? `${fmtKw(o.cap)} kWh battery` : 'no battery'}</span>
                  <span className="mt-0.5 block text-xs tnum"><b>{dollars(o.upfront)}</b> upfront · 10-year net <b>{dollars(o.tenYear)}</b></span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#13204b] bg-white px-2.5 py-1 text-xs font-extrabold">Details <ChevronDown className="h-3.5 w-3.5" /></span>
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

function Results({ r, onPick }: { r: Result; onPick: (pick: Rec) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const picks = [...r.picks].sort((x, y) => Number(y.keys.includes('overall')) - Number(x.keys.includes('overall')));
  return (
    <div className="w-full min-w-0 space-y-2.5">
      {r.roiTop3.length > 0 && <TopRoiOptions options={r.roiTop3} baseCost={r.baseline.cost} onPick={onPick} />}
      {picks.map((p: Rec) => {
        const key = p.keys.join('-');
        const tone = pickTone(p);
        const isOpen = open === key;
        const o = p.o;
        return (
          <div key={key}>
            {isOpen ? (
              <div className="space-y-1.5">
                <OptionCard o={o} title={pickHeading(p)} blurb={p.blurb} baseCost={r.baseline.cost} tone={tone} onPick={() => onPick(p)} />
                <button type="button" onClick={() => setOpen(null)} className="text-xs font-bold text-muted-foreground inline-flex items-center gap-1 px-1">
                  Show less <ChevronDown className="w-3.5 h-3.5 rotate-180" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setOpen(key)} aria-expanded={false}
                className={cn('w-full text-left rounded-2xl border-[3px] border-[#13204b] shadow-[5px_5px_0_#13204b] px-3.5 py-3 flex items-center gap-3', tone)}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-accent">{pickHeading(p)}</span>
                  </div>
                  <p className="font-serif text-[15px] sm:text-lg font-bold leading-snug mt-0.5">
                    {o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar` : 'No new solar'}{o.cap > 0 ? ` · ${fmtKw(o.cap)} kWh battery` : ' · no battery'}
                  </p>
                  <p className="text-xs tnum mt-0.5"><b>{dollars(o.upfront)}</b> upfront · saves <b>{dollars(o.yearlySaving)}</b>/yr · payback <b>{yrs(o.payback)}</b></p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full border-2 border-[#13204b] bg-white px-2.5 py-1 text-xs font-extrabold">Details <ChevronDown className="w-3.5 h-3.5" /></span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ThreePhase({ value, onChange }: { value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <div className={cn('rounded-2xl border-2 bg-card p-3.5 sm:p-4 mb-3 animate-in fade-in slide-in-from-top-2 duration-500', value === null && 'glow-pulse')}>
      <p className="font-semibold text-sm flex items-center gap-2"><Zap className="w-4 h-4 text-accent" />Does your home have 3-phase power?</p>
      <p className="text-xs text-muted-foreground mt-1">Batteries over {THREE_PHASE_CAP} kWh can use a larger 20 kW inverter, which needs 3-phase power. Check your switchboard or ask your electrician if unsure.</p>
      <div className="flex gap-2 mt-3">
        <Button size="sm" variant={value === true ? 'default' : 'outline'} onClick={() => onChange(true)}>Yes, 3-phase</Button>
        <Button size="sm" variant={value === false ? 'default' : 'outline'} onClick={() => onChange(false)}>No / not sure</Button>
      </div>
      {value === true && <p className="text-[11px] mt-2">3-phase: 10 kW inverter up to {THREE_PHASE_CAP} kWh, stepping up to 20 kW for larger batteries.</p>}
      {value === false && <p className="text-[11px] mt-2">Single-phase (or unsure): every battery uses a 10 kW inverter.</p>}
    </div>
  );
}

/**
 * Stage 3. The systems are modelled on the visitor's own electricity plan, with the battery filled from their own panels —
 * choosing a different plan is a separate stage. Once these are in, the same search is run again on a battery-friendly plan
 * in the background, and only the size of the gap is shown (the rest sits behind the visitor's Portal).
 */
export default function Recommend({ home, onTimer, onExplore, onPreview, seed }: {
  home: Home;
  /** The visitor chose to put a controlled load on a daytime timer (or back overnight). */
  onTimer: (on: boolean) => void;
  onExplore: (pick: Rec, picks: Rec[], t: Tariff, p: Prices) => void;
  /** How much better the preview plan looks, for the explorer stage to show too. */
  onPreview: (u: Uplift | null) => void;
  /** Recommendations already calculated for the Energy Profile screen, on the default single-phase assumption. */
  seed: { result: Recommendation; prices: Prices; timerWorth: number | null } | null;
}) {
  // the planner's standard prices (after rebates) come back from the server with the results; they aren't editable by visitors
  const [prices, setPrices] = useState<Prices | null>(null);
  const [a, setA] = useState<Result | null>(null);
  const [timerWorth, setTimerWorth] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [threePhase, setThreePhase] = useState<boolean | null>(null);
  const tp = threePhase === true;

  useEffect(() => {
    let live = true;
    setBusy(true); onPreview(null);
    // Reuse the search already run for the profile; only search again if phase power changes or the seed isn't ready yet.
    const result = !tp && seed ? Promise.resolve(seed) : recommend({ home, threePhase: tp });
    result
      .then((r) => {
        if (!live) return;
        setA(r.result); setPrices(r.prices); setTimerWorth(r.timerWorth); setBusy(false);
        // the better-plan preview follows once the visitor's own results are on screen
        return planUplift({ home, threePhase: tp }).then(({ uplift: u }) => { if (live) onPreview(u); });
      })
      .catch(() => { if (live) { setBusy(false); toast.error('Couldn’t work out your recommendations. Please try again.'); } });
    return () => { live = false; };
  }, [home, threePhase, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  const big = (r: Result | null) => !!r && r.picks.some((p) => p.o.cap > THREE_PHASE_CAP + 1e-6);
  const askPhase = threePhase !== null || big(a);

  return (
    <div className="space-y-4 sm:space-y-5">
      {home.tariff.controlled && <ControlledLoadCard tariff={home.tariff} onChange={onTimer} yearly={busy ? null : timerWorth} />}

      <section>
        {askPhase && <ThreePhase value={threePhase} onChange={setThreePhase} />}
        {busy || !a || !prices
          ? <div className="space-y-2"><Skeleton className="h-36 w-full rounded-2xl" /><p className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />Testing combinations across four seasons and ten years…</p></div>
          : <Results r={a} onPick={(pick) => onExplore(pick, a.picks, home.tariff, prices)} />}
      </section>

    </div>
  );
}
