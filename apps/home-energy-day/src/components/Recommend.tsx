import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { recommend, planUplift } from 'zitejs/api';
import { ArrowRight, Loader2, ChevronDown } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { cn } from '@project/components/lib/utils';
import { Home, Option, Pick as Rec, Prices, Recommendation, EvaluatedSystem, WARRANTY_HEALTH, Uplift, fmtKw, modeledSelfPoweredLabel } from '../lib/types';
import ControlledLoadCard from './ControlledLoad';
import { ProfileFigures } from './ProfileFigures';
import BillComparison from './BillComparison';
import { Tariff, dollars } from '../lib/sim';

type Result = Recommendation;
export const yrs = (p: number) => (p < 50 ? `${p.toFixed(1)} yrs` : '—');

function Metrics({ o, baseCost }: { o: Option; baseCost: number }) {
  const m: [string, string][] = [
    ['Upfront', dollars(o.upfront)], ['Saves / yr', dollars(o.yearlySaving)], ['Payback', yrs(o.payback)],
    ['10-yr net', dollars(o.tenYear)], ['10-yr ROI', `${Math.round(o.roi)}%`], ['Y1/Y10 solar-supplied share', modeledSelfPoweredLabel(o.selfPct)],
  ];
  return (
    <div className="grid w-full min-w-0 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2 mt-3">
      {m.map(([k, v]) => <div key={k} className="min-w-0 rounded-xl border-2 border-[#13204b]/15 bg-background/80 px-1.5 py-2 text-center flex flex-col items-center justify-center min-h-[58px]"><div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-tight">{k}</div><div className="max-w-full break-words font-bold tnum text-sm sm:text-base mt-0.5 leading-tight">{v}</div></div>)}
      <p className="col-span-full text-[11px] text-muted-foreground tnum text-center leading-relaxed mt-1">
        Today’s bill is {dollars(baseCost)}/yr; the Year 1 system bill is {dollars(o.cost)}/yr. Year 10 savings ({dollars(o.saving10)}/yr at today’s rates) are still compared with today’s bill.
        {o.cap > 0 && ` Battery ~${Math.round(o.cyclesYr)} cycles/yr → ~${Math.round(o.health10 * 100)}% capacity at year 10${o.health10 <= WARRANTY_HEALTH + 0.001 ? ' (warranty floor)' : ''}.`}
        {' '}Solar-supplied share is the lower of the Year 1/Year 10 model results; energy the grid put into the battery is not counted as solar. It is not a year-round self-sufficiency guarantee.
      </p>
    </div>
  );
}

/** What the home has now, what is being added and what it adds up to, so the existing system is never mistaken for part of the proposal. */
function SystemLines({ o, existingPv, threePhase }: { o: Option; existingPv: number; threePhase: boolean }) {
  const panels = Math.round(o.newPv / o.panelKw);
  const rows: [string, string][] = [
    ['Your existing solar', existingPv > 0 ? `${fmtKw(existingPv)} kW` : 'None'],
    ['Solar being added', o.newPv > 0 ? `${fmtKw(o.newPv)} kW · ${panels} × ${Math.round(o.panelKw * 1000)} W panels` : 'None'],
    ['Total solar after', `${fmtKw(existingPv + o.newPv)} kW`],
    ['Battery being added', o.cap > 0 ? `${fmtKw(o.cap)} kWh · ${o.inverter} kW inverter` : 'None'],
    ['Power supply', threePhase ? '3-phase · 15 kW export limit' : 'Single-phase · 5 kW export limit'],
  ];
  return (
    <dl className="mx-auto mt-1 grid w-full max-w-md grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border-2 border-[#13204b]/15 bg-background/80 px-3 py-2 text-left">
      {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-muted-foreground self-center">{k}</dt><dd className="text-sm font-semibold tnum text-right">{v}</dd></div>)}
    </dl>
  );
}

function OptionCard({ o, title, badge, blurb, baseCost, tone, onPick, profile, today, existingPv, threePhase }: { o: Option; title: string; badge: string; blurb?: string; baseCost: number; tone: string; onPick: () => void; profile?: EvaluatedSystem; today?: EvaluatedSystem['year1AnnualProfile']; existingPv: number; threePhase: boolean }) {
  return (
    <div className={cn('box-border w-full min-w-0 max-w-full rounded-2xl border-[3px] border-[#13204b] shadow-[5px_5px_0_#13204b] p-3 sm:p-4', tone)}>
      <div className="flex flex-col items-center text-center gap-3">
        <div className="min-w-0">
          <p className={cn('mx-auto mb-2 inline-flex max-w-full rounded-full border-2 border-[#13204b] px-3.5 py-1.5 font-serif text-xs font-black uppercase leading-snug tracking-wide text-primary shadow-[2px_2px_0_#13204b] sm:text-sm', badge)}>{title}</p>
          <SystemLines o={o} existingPv={existingPv} threePhase={threePhase} />
          {blurb && <p className="text-xs text-muted-foreground mt-2">{blurb}</p>}
        </div>
        <Button size="default" variant="default" className="btn-go h-12 w-full sm:w-auto shrink-0 px-6 text-base font-extrabold hover:brightness-105" onClick={onPick}>Explore <ArrowRight className="ml-1 h-5 w-5" /></Button>
      </div>
      <Metrics o={o} baseCost={baseCost} />
      {profile && today && <BillComparison today={today} system={profile.year1AnnualProfile} />}
      {profile && <details className="mt-3 rounded-xl border bg-background/80 p-3 text-left">
        <summary className="cursor-pointer text-xs font-bold">Show annual-average energy flows and TOU costs</summary>
        <div className="mt-3 space-y-2">
          <p className="text-[11px] text-muted-foreground">Year 1 and Year 10 are the average of the four seasons, and they add up to the figures on the card. Import rows use your actual rates for each interval. This is not a guarantee of year-round independence.</p>
          <ProfileFigures title="Year 1 · annual-average day" p={profile.year1AnnualProfile} installedKw={profile.year1AnnualProfile.arrayKw} />
          <ProfileFigures title="Year 10 · annual-average day" p={profile.year10AnnualProfile} installedKw={profile.year1AnnualProfile.arrayKw} />
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer text-xs font-semibold">Show exact bill-season profile ({profile.year1Profile.seasonLabel})</summary>
            <div className="mt-3 space-y-2">
              <ProfileFigures title="Year 1 · bill-season day" p={profile.year1Profile} installedKw={profile.year1Profile.arrayKw} />
              <ProfileFigures title="Year 10 · bill-season day" p={profile.year10Profile} installedKw={profile.year1Profile.arrayKw} />
            </div>
          </details>
        </div>
      </details>}
    </div>
  );
}

/**
 * The recommended systems as a short list that fits the screen: each row is a summary, and tapping it opens the full card.
 * Each recommendation type has its own soft pastel background.
 */
function pickHeading(p: Rec) {
  return p.label;
}

/** Badge colour by category. */
function pickBadgeTone(p: Rec) {
  if (p.keys.includes('overall')) return 'bg-[hsl(var(--heading-yellow))]';
  if (p.keys.includes('payback')) return 'bg-[hsl(var(--heading-orange))]';
  if (p.keys.includes('roi')) return 'bg-[hsl(var(--heading-yellow))]';
  return 'bg-[hsl(var(--heading-blue))]';
}

function pickTone(p: Rec) {
  if (p.keys.includes('overall')) return 'solution-overall';
  if (p.keys.includes('payback') || p.keys.includes('roi')) return 'solution-payback';
  return 'solution-independent';
}

function Results({ r, existingPv, threePhase, onPick }: { r: Result; existingPv: number; threePhase: boolean; onPick: (pick: Rec) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  // One card per category.
  const picks = r.picks;
  return (
    <div className="w-full min-w-0 space-y-2.5">
      {picks.length === 0 && <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No eligible upgrade systems were calculated for these inputs.</p>}
      {picks.map((p: Rec) => {
        const o = p.o;
        const key = `${p.keys.join('-')}-${o.newPv}-${o.cap}-${o.inverter}`;
        const tone = pickTone(p);
        const isOpen = open === key;
        const profile = r.evaluatedSystems.find(({ option }) => Math.abs(option.newPv - o.newPv) < 1e-6 && Math.abs(option.cap - o.cap) < 1e-6
          && option.inverter === o.inverter && option.gridCharge === o.gridCharge);
        return (
          <div key={key}>
            {isOpen ? (
              <div className="space-y-1.5">
                <OptionCard o={o} title={pickHeading(p)} badge={pickBadgeTone(p)} blurb={p.blurb} baseCost={r.baseline.cost} tone={tone} profile={profile} today={r.todayProfile} existingPv={existingPv} threePhase={threePhase} onPick={() => onPick(p)} />
                <button type="button" onClick={() => setOpen(null)} className="text-xs font-bold text-muted-foreground inline-flex items-center gap-1 px-1">
                  Show less <ChevronDown className="w-3.5 h-3.5 rotate-180" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setOpen(key)} aria-expanded={false}
                className={cn('w-full text-left rounded-2xl border-[3px] border-[#13204b] shadow-[5px_5px_0_#13204b] px-3.5 py-3 flex items-center gap-3', tone)}>
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex items-center gap-1.5 flex-wrap">
                    <span className={cn('inline-flex max-w-full rounded-full border-2 border-[#13204b] px-3.5 py-1.5 font-serif text-xs font-black uppercase leading-snug tracking-wide text-primary shadow-[2px_2px_0_#13204b]', pickBadgeTone(p))}>{pickHeading(p)}</span>
                  </div>
                  <p className="font-serif text-[15px] sm:text-lg font-bold leading-snug">
                    {`${existingPv > 0 ? `${fmtKw(existingPv)} kW existing + ` : ''}${o.newPv > 0 ? `${fmtKw(o.newPv)} kW new solar` : 'no new solar'}${o.cap > 0 ? ` · ${fmtKw(o.cap)} kWh new battery` : ' · no new battery'}`}
                  </p>
                  <p className="text-xs tnum mt-0.5"><b>{dollars(o.tenYear)}</b> 10-year net · <b>{dollars(o.upfront)}</b> upfront · saves <b>{dollars(o.yearlySaving)}</b>/yr · payback <b>{yrs(o.payback)}</b></p>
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

/**
 * What the same search finds on a battery-friendly plan, against the visitor's own plan. Both figures come straight from the
 * engine. Which plans, the batteries that connect to them and the full comparison are in the Portal.
 */
function PlanRange({ u, onUnlock }: { u: Uplift; onUnlock: () => void }) {
  const { current: c, plan: p } = u.figures;
  if (!(p.yearlySaving > c.yearlySaving)) return null;
  const sys = (f: typeof c) => `${f.newPv > 0 ? `+${fmtKw(f.newPv)} kW solar` : 'no new solar'} · ${f.cap > 0 ? `${fmtKw(f.cap)} kWh battery` : 'no battery'}`;
  return (
    <div className="rounded-2xl border-[3px] border-[#13204b] bg-[#fff0a8] shadow-[5px_5px_0_#13204b] p-3.5 sm:p-4">
      <p className="font-serif text-base sm:text-lg font-bold leading-snug">The right plan changes these numbers</p>
      <p className="text-sm mt-1 tnum">Your best system saves <b>{dollars(c.yearlySaving)}</b>/yr on your current plan, and up to <b>{dollars(p.yearlySaving)}</b>/yr on a plan built for batteries.</p>
      <p className="text-xs text-muted-foreground mt-1 tnum">On such a plan the best system is {sys(p)}, with payback in {yrs(p.payback)} against {yrs(c.payback)} today. This assumes free power in the middle of the day and a plan available where you live.</p>
      <Button size="sm" className="btn-go mt-3 font-extrabold" onClick={onUnlock}>See which plans and batteries <ArrowRight className="ml-1 h-4 w-4" /></Button>
    </div>
  );
}

/**
 * Stage 3. The systems are modelled on the visitor's own electricity plan, with the battery filled from their own panels —
 * choosing a different plan is a separate stage. Once these are in, the same search is run again on a battery-friendly plan
 * in the background, and only the size of the gap is shown (the rest sits behind the visitor's Portal).
 */
export default function Recommend({ home, threePhase, onTimer, onExplore, onPreview, onUnlock, seed }: {
  home: Home;
  /** From the bill form: sets the export limit (5 kW single-phase, 15 kW 3-phase) and the battery inverter. */
  threePhase: boolean;
  /** The visitor chose to put a controlled load on a daytime timer (or back overnight). */
  onTimer: (on: boolean) => void;
  onExplore: (pick: Rec, picks: Rec[], t: Tariff, p: Prices) => void;
  /** How much better the preview plan looks, for the explorer stage to show too. */
  onPreview: (u: Uplift | null) => void;
  /** Open the Portal sign-up, with the best system chosen. */
  onUnlock: (pick: Rec, t: Tariff, p: Prices) => void;
  /** Recommendations already calculated for the Energy Profile screen, for this home's phase. */
  seed: { result: Recommendation; prices: Prices; timerWorth: number | null } | null;
}) {
  // the planner's standard prices (after rebates) come back from the server with the results; they aren't editable by visitors
  const [prices, setPrices] = useState<Prices | null>(null);
  const [a, setA] = useState<Result | null>(null);
  const [timerWorth, setTimerWorth] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [uplift, setUplift] = useState<Uplift | null>(null);

  useEffect(() => {
    let live = true;
    setBusy(true); onPreview(null); setUplift(null);
    // Reuse the search already run for the profile; only search again if the seed isn't ready yet.
    const result = seed ? Promise.resolve(seed) : recommend({ home, threePhase });
    result
      .then((r) => {
        if (!live) return;
        setA(r.result); setPrices(r.prices); setTimerWorth(r.timerWorth); setBusy(false);
        // the better-plan preview follows once the visitor's own results are on screen
        return planUplift({ home, threePhase }).then(({ uplift: u }) => { if (live) { onPreview(u); setUplift(u); } });
      })
      .catch(() => { if (live) { setBusy(false); toast.error('Couldn’t work out your recommendations. Please try again.'); } });
    return () => { live = false; };
  }, [home, threePhase, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4 sm:space-y-5">
      {home.tariff.controlled && <ControlledLoadCard tariff={home.tariff} onChange={onTimer} yearly={busy ? null : timerWorth} />}

      <section>
        {busy || !a || !prices
          ? <div className="space-y-2"><Skeleton className="h-36 w-full rounded-2xl" /><p className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />Testing combinations across four seasons and ten years…</p></div>
          : <Results r={a} existingPv={home.existingPv} threePhase={threePhase} onPick={(pick) => onExplore(pick, a.picks, home.tariff, prices)} />}
        {!busy && a && prices && uplift && a.picks[0] && <div className="mt-3"><PlanRange u={uplift} onUnlock={() => onUnlock(a.picks[0], home.tariff, prices)} /></div>}
      </section>
    </div>
  );
}
