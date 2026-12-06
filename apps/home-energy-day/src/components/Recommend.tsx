import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { recommend, planUplift } from 'zitejs/api';
import { Zap, ArrowRight, Loader2, ChevronDown } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { cn } from '@project/components/lib/utils';
import { Home, Option, Pick as Rec, Prices, Recommendation, EvaluatedSystem, THREE_PHASE_CAP, WARRANTY_HEALTH, Uplift, fmtKw, modeledSelfPoweredLabel } from '../lib/types';
import ControlledLoadCard from './ControlledLoad';
import CalculatedSystems, { ProfileFigures } from './CalculatedSystems';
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
        {' '}Solar-supplied share is the lower of the Year 1/Year 10 model results; unknown battery carry-in is not credited as solar. It is not a year-round self-sufficiency guarantee.
      </p>
    </div>
  );
}

function OptionCard({ o, title, blurb, baseCost, tone, onPick, profile }: { o: Option; title: string; blurb?: string; baseCost: number; tone: string; onPick: () => void; profile?: EvaluatedSystem }) {
  const panels = Math.round(o.newPv / o.panelKw);
  return (
    <div className={cn('box-border w-full min-w-0 max-w-full rounded-2xl border-[3px] border-[#13204b] shadow-[5px_5px_0_#13204b] p-3 sm:p-4', tone)}>
      <div className="flex flex-col items-center text-center gap-3">
        <div className="min-w-0">
          <p className={cn('mx-auto mb-2 inline-flex max-w-full rounded-full border-2 border-[#13204b] px-3.5 py-1.5 font-serif text-xs font-black uppercase leading-snug tracking-wide text-primary shadow-[2px_2px_0_#13204b] sm:text-sm', pickBadgeTone(title))}>{title}</p>
          <p className="font-serif text-base sm:text-lg font-bold leading-snug">
            {o.isNoUpgrade ? 'Keep your current system' : `${o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar` : 'No new solar'} · ${fmtKw(o.cap)} kWh battery${o.cap > 0 ? ` · ${o.inverter} kW inverter` : ''}`}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {o.newPv > 0 ? `${panels} × ${Math.round(o.panelKw * 1000)} W panels. ` : ''}{blurb}
          </p>
        </div>
        <Button size="default" variant="default" className="btn-go h-12 w-full sm:w-auto shrink-0 px-6 text-base font-extrabold hover:brightness-105" onClick={onPick}>{o.isNoUpgrade ? 'Explore current system' : 'Explore'} <ArrowRight className="ml-1 h-5 w-5" /></Button>
      </div>
      <Metrics o={o} baseCost={baseCost} />
      {profile && <details className="mt-3 rounded-xl border bg-background/80 p-3 text-left">
        <summary className="cursor-pointer text-xs font-bold">Show annual-average energy flows and TOU costs</summary>
        <div className="mt-3 space-y-2">
          <p className="text-[11px] text-muted-foreground">Year 1 and Year 10 use the 4.2 kWh/kW/day annual-average solar curve. Import rows include the visitor’s actual TOU rates by interval; this is not a year-round independence guarantee.</p>
          <ProfileFigures title="Year 1 · annual-average day" p={profile.year1AnnualProfile} />
          <ProfileFigures title="Year 10 · annual-average day" p={profile.year10AnnualProfile} />
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer text-xs font-semibold">Show exact bill-season profile ({profile.year1Profile.seasonLabel})</summary>
            <div className="mt-3 space-y-2">
              <ProfileFigures title="Year 1 · bill-season day" p={profile.year1Profile} />
              <ProfileFigures title="Year 10 · bill-season day" p={profile.year10Profile} />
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
  if (p.keys.includes('alternative')) return p.label;
  if (p.o.isNoUpgrade) return 'Keep current system';
  const names: string[] = [];
  if (p.keys.includes('independence')) names.push('Most solar-supplied use');
  if (p.keys.includes('payback')) names.push('Fastest Break Even');
  if (p.keys.includes('roi')) names.push('Best Return on Investment');
  if (p.keys.includes('overall')) names.push('Recommended System');
  return names.join(' & ');
}

function pickBadgeTone(title: string) {
  if (title.includes('Most solar-supplied use')) return 'bg-[hsl(var(--heading-blue))]';
  if (title.includes('Fastest Break Even')) return 'bg-[hsl(var(--heading-orange))]';
  return 'bg-[hsl(var(--heading-yellow))]';
}

function pickTone(p: Rec) {
  if (p.keys.includes('overall')) return 'solution-overall';
  if (p.keys.includes('payback') || p.keys.includes('roi')) return 'solution-payback';
  return 'solution-independent';
}

function Results({ r, onPick }: { r: Result; onPick: (pick: Rec) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const benchmark = r.picks.find((pick) => pick.keys.includes('overall'))?.o;
  const keepsCurrent = benchmark?.isNoUpgrade ?? false;
  const candidates = r.evaluatedSystems
    .filter(({ option }) => !option.isNoUpgrade)
    .sort((a, b) => b.option.tenYear - a.option.tenYear
      || a.option.upfront - b.option.upfront || a.option.cap - b.option.cap || a.option.newPv - b.option.newPv
      || Number(a.option.gridCharge) - Number(b.option.gridCharge) || a.option.inverter - b.option.inverter)
    .slice(0, 3);
  const labels = ['Highest 10-year net upgrade', '2nd-highest 10-year net upgrade', '3rd-highest 10-year net upgrade'];
  const picks: Rec[] = candidates.map(({ option: o }, index) => ({
    key: 'alternative', keys: ['alternative'], label: labels[index],
    blurb: `Projected 10-year net: ${dollars(o.tenYear)} after upfront cost.${o.tenYear < 0 ? ' This upgrade does not beat keeping your current system over ten years.' : ''}`,
    o,
  }));
  return (
    <div className="w-full min-w-0 space-y-2.5">
      <p className="rounded-xl border border-[#13204b]/20 bg-white/70 px-3 py-2 text-xs leading-relaxed text-[#13204b]/80">
        These are the three highest-ranked upgrades from the calculated systems below, using the same 10-year-net sort. {keepsCurrent ? 'Keeping your current system remains the financial benchmark; an upgrade with negative 10-year net does not beat it.' : 'Only upgrade systems are shown here; keeping your current system is not an upgrade.'}
      </p>
      {picks.length === 0 && <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No eligible upgrade systems were calculated for these inputs.</p>}
      {picks.map((p: Rec) => {
        const o = p.o;
        const key = `${p.keys.join('-')}-${o.newPv}-${o.cap}-${o.inverter}`;
        const tone = pickTone(p);
        const isOpen = open === key;
        const profile = r.evaluatedSystems.find(({ option }) => option.isNoUpgrade === o.isNoUpgrade
          && Math.abs(option.newPv - o.newPv) < 1e-6 && Math.abs(option.cap - o.cap) < 1e-6
          && option.inverter === o.inverter && option.gridCharge === o.gridCharge);
        return (
          <div key={key}>
            {isOpen ? (
              <div className="space-y-1.5">
                <OptionCard o={o} title={pickHeading(p)} blurb={p.blurb} baseCost={r.baseline.cost} tone={tone} profile={profile} onPick={() => onPick(p)} />
                <button type="button" onClick={() => setOpen(null)} className="text-xs font-bold text-muted-foreground inline-flex items-center gap-1 px-1">
                  Show less <ChevronDown className="w-3.5 h-3.5 rotate-180" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setOpen(key)} aria-expanded={false}
                className={cn('w-full text-left rounded-2xl border-[3px] border-[#13204b] shadow-[5px_5px_0_#13204b] px-3.5 py-3 flex items-center gap-3', tone)}>
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex items-center gap-1.5 flex-wrap">
                    <span className={cn('inline-flex max-w-full rounded-full border-2 border-[#13204b] px-3.5 py-1.5 font-serif text-xs font-black uppercase leading-snug tracking-wide text-primary shadow-[2px_2px_0_#13204b]', pickBadgeTone(pickHeading(p)))}>{pickHeading(p)}</span>
                  </div>
                  <p className="font-serif text-[15px] sm:text-lg font-bold leading-snug">
                    {o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar` : 'No new solar'}{o.cap > 0 ? ` · ${fmtKw(o.cap)} kWh battery` : ' · no battery'}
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
      {!busy && a && <CalculatedSystems systems={a.evaluatedSystems} />}
    </div>
  );
}
