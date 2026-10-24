import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Zap, ArrowRight, Loader2, Settings2, ChevronDown, CalendarCheck } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@project/components/ui/collapsible';
import { cn } from '@project/components/lib/utils';
import { DEFAULT_PRICES, Home, Option, Pick as Rec, Prices, THREE_PHASE_CAP, WARRANTY_HEALTH, battRate, fmtKw, optimise, timerValue } from '../lib/optimise';
import ControlledLoadCard from './ControlledLoad';
import { Uplift, previewTariff, upliftOf } from '../lib/plans';
import { Tariff, dollars } from '../lib/sim';
import { Rate } from './TariffControls';
import UpliftTeaser from './UpliftTeaser';
import type { Lead } from './PortalPanel';

type Result = ReturnType<typeof optimise>;
export const yrs = (p: number) => (p < 50 ? `${p.toFixed(1)} yrs` : '—');

function Metrics({ o, baseCost }: { o: Option; baseCost: number }) {
  const m: [string, string][] = [
    ['Upfront', dollars(o.upfront)], ['Saves / yr', dollars(o.yearlySaving)], ['Payback', yrs(o.payback)],
    ['10-yr net', dollars(o.tenYear)], ['10-yr ROI', `${Math.round(o.roi)}%`], ['Self-powered', `${Math.round(o.selfPct)}%`],
  ];
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2 mt-3">
      {m.map(([k, v]) => <div key={k} className="rounded-lg bg-background/70 px-2 py-1.5"><div className="text-[10px] uppercase tracking-wide text-muted-foreground">{k}</div><div className="font-bold tnum text-sm">{v}</div></div>)}
      <p className="col-span-full text-[11px] text-muted-foreground tnum">
        Bill drops from {dollars(baseCost)} to {dollars(o.cost)} a year. Saving grows to {dollars(o.saving10)}/yr by year 10 (today’s prices) as usage rises.
        {o.cap > 0 && ` Battery ~${Math.round(o.cyclesYr)} cycles/yr → ~${Math.round(o.health10 * 100)}% capacity at year 10${o.health10 <= WARRANTY_HEALTH + 0.001 ? ' (warranty floor)' : ''}.`}
      </p>
    </div>
  );
}

function OptionCard({ o, title, blurb, baseCost, main, onPick }: { o: Option; title: string; blurb?: string; baseCost: number; main?: boolean; onPick: () => void }) {
  const panels = Math.round(o.newPv / o.panelKw);
  return (
    <div className={cn('rounded-2xl border-[3px] border-[#13204b] shadow-[5px_5px_0_#13204b] p-3.5 sm:p-4 shrink-0 w-full snap-start', main ? 'bg-[#fff0a8] rec-pulse' : 'bg-white')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-accent">{title}</p>
          <p className="font-serif text-base sm:text-lg font-bold mt-0.5 leading-snug">
            {o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar` : 'No new solar'} · {fmtKw(o.cap)} kWh battery{o.cap > 0 ? ` · ${o.inverter} kW inverter` : ''}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {o.newPv > 0 ? `${panels} × ${Math.round(o.panelKw * 1000)} W panels. ` : ''}{blurb}
          </p>
        </div>
        <Button size="sm" variant={main ? 'default' : 'outline'} onClick={onPick}>Explore <ArrowRight className="w-4 h-4 ml-1" /></Button>
      </div>
      <Metrics o={o} baseCost={baseCost} />
    </div>
  );
}

function Results({ r, onPick }: { r: Result; onPick: (o: Option) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-xs rounded-lg bg-emerald-500/10 text-emerald-900 px-3 py-2">Your home uses about <b>{r.night.toFixed(1)} kWh</b> between 3pm and 7am. Every battery size is tested, and a bigger one is only recommended where it earns its place, through bigger savings or more energy independence.</p>
      <div className="flex sm:block gap-2 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 sm:mx-0 sm:px-0 sm:space-y-2 pb-1">
        {r.picks.map((p: Rec) => (
          <div key={p.keys.join('-')} className="w-[88%] sm:w-full shrink-0 snap-start">
            <OptionCard o={p.o} title={p.label} blurb={p.blurb} baseCost={r.baseline.cost} main={p.keys.includes('roi')} onPick={() => onPick(p.o)} />
          </div>
        ))}
      </div>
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
export default function Recommend({ home, lead, onTimer, onExplore, onUnlock, onSchedule, onPreview }: {
  home: Home;
  lead: Lead | null;
  /** The visitor chose to put a controlled load on a daytime timer (or back overnight). */
  onTimer: (on: boolean) => void;
  onExplore: (o: Option, t: Tariff, p: Prices) => void;
  /** The visitor tapped "Unlock my Portal"; the best system on their plan is passed so it can be saved with them. */
  onUnlock: (o: Option, t: Tariff, p: Prices) => void;
  /** The visitor tapped "Schedule 15-min Chat" without a Portal yet: their details and Portal are taken first, then the booking page opens. */
  onSchedule: (o: Option, t: Tariff, p: Prices) => void;
  /** How much better the preview plan looks, for the plan stage to show too. */
  onPreview: (u: Uplift | null) => void;
}) {
  const [prices, setPrices] = useState<Prices>(DEFAULT_PRICES);
  const [a, setA] = useState<Result | null>(null);
  const [b, setB] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [threePhase, setThreePhase] = useState<boolean | null>(null);
  const tp = threePhase === true;

  const runA = () => { const p = tp; setBusy(true); setB(null); setTimeout(() => { setA(optimise(home, prices, false, p)); setBusy(false); }, 30); };
  useEffect(runA, [home, threePhase]); // eslint-disable-line react-hooks/exhaustive-deps
  // the better-plan preview waits until the visitor's own results are on screen
  useEffect(() => {
    if (!a) return;
    let live = true;
    const id = setTimeout(() => { const r = optimise({ ...home, tariff: previewTariff(home.tariff) }, prices, true, tp); if (live) setB(r); }, 80);
    return () => { live = false; clearTimeout(id); };
  }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  const uplift = useMemo(() => (a && b ? upliftOf(a, b) : null), [a, b]);
  useEffect(() => { onPreview(uplift); }, [uplift]); // eslint-disable-line react-hooks/exhaustive-deps

  const [pending, setPending] = useState<{ o: Option; t: Tariff } | null>(null);
  const up = (p: Partial<Prices>) => setPrices({ ...prices, ...p });
  const big = (r: Result | null) => !!r && r.picks.some((p) => p.o.cap > THREE_PHASE_CAP + 1e-6);
  const askPhase = threePhase !== null || big(a);
  // what a daytime timer for the controlled load is worth with the system we'd recommend
  const timerWorth = useMemo(() => (a && !busy && home.tariff.controlled ? timerValue(home, prices, a.best, home.tariff).yearly : null), [a, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4 sm:space-y-5">
      {home.tariff.controlled && <ControlledLoadCard tariff={home.tariff} onChange={onTimer} yearly={timerWorth} />}
      <Collapsible className="rounded-2xl border bg-card p-3.5 sm:p-4">
        <CollapsibleTrigger className="flex w-full items-center gap-2 text-sm font-semibold text-left"><Settings2 className="w-4 h-4 text-accent shrink-0" />Assumptions <span className="ml-auto text-xs font-normal text-muted-foreground truncate">${prices.solarPerKw}/kW · ${Math.round(prices.battPerKwh)}→${Math.round(battRate(prices, 48))}/kWh · {prices.panelW} W panels</span><ChevronDown className="w-4 h-4 shrink-0" /></CollapsibleTrigger>
        <CollapsibleContent className="pt-4 space-y-3">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
            <Rate label="Solar installed" unit="$/kW" value={prices.solarPerKw} onChange={(v) => up({ solarPerKw: v })} />
            <Rate label="Panel size" unit="W" min={350} max={700} step={5} value={prices.panelW} onChange={(v) => up({ panelW: v })} />
            <Rate label="Battery installed (at 9 kWh, falls to 68% at 48 kWh)" unit="$/kWh" value={prices.battPerKwh} onChange={(v) => up({ battPerKwh: v })} />
            <Rate label="Inverter above 10 kW" unit="$/kW" value={prices.inverterPerKw} onChange={(v) => up({ inverterPerKw: v })} />
            <Rate label="Power price rises" unit="%/yr" value={prices.escalation} onChange={(v) => up({ escalation: v })} />
            <Rate label="Usage growth" unit="%/yr" value={prices.usageGrowth} onChange={(v) => up({ usageGrowth: v })} />
          </div>
          <p className="text-[11px] text-muted-foreground">Use prices after rebates. Battery price is for a 10 kWh battery and falls on a sliding scale to 20% less per kWh at 48 kWh. New solar is built from whole panels (475 W by default), starting at 3.6 kW; the whole array, existing plus new, is capped at 13.3 kW, or 15 kW when a battery is part of the system. Batteries are tested at 9.6–25.6 kWh in 3.2 kWh steps and 16–48 kWh in 8 kWh steps. A battery needs solar: homes with no existing solar are only offered batteries together with at least the minimum new system. Single-phase homes use a 10 kW inverter; 3-phase homes step up to 20 kW above 24 kWh. Each option is tested on an average day in every season, then projected 10 years ahead with growing usage, 0.5%/yr panel wear and battery fade that depends on how hard it cycles — 1 full cycle a day reaches the typical 70%-at-10-years warranty floor, while a bigger battery cycles less and keeps more capacity.</p>
          <Button size="sm" variant="outline" onClick={runA} disabled={busy}>Recalculate</Button>
        </CollapsibleContent>
      </Collapsible>

      <section>
        <h3 className="font-serif text-lg sm:text-xl font-bold mb-1">Recommended systems</h3>
        <p className="text-sm text-muted-foreground mb-3">On your current electricity plan, with the battery filled from your own panels.</p>
        {askPhase && <ThreePhase value={threePhase} onChange={setThreePhase} />}
        {busy || !a
          ? <div className="space-y-2"><Skeleton className="h-36 w-full rounded-2xl" /><p className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />Testing combinations across four seasons and ten years…</p></div>
          : <Results r={a} onPick={(o) => setPending({ o, t: home.tariff })} />}
      </section>

      {a && !busy && <UpliftTeaser u={uplift} pending={!uplift} lead={lead} onUnlock={() => onUnlock(a.best, home.tariff, prices)} />}

      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Before you explore</DialogTitle>
            <DialogDescription>These are starting-point recommendations.</DialogDescription>
          </DialogHeader>
          <p className="text-sm">A few things can change which system suits your home best: <b>battery brand</b>, <b>choice of installer</b>, <b>compatibility with energy plans</b> and <b>your existing set-up</b> (meter box, switchboard, inverter).</p>
          <Button className="btn-go w-full" onClick={() => { if (pending) onExplore(pending.o, pending.t, prices); setPending(null); }}>
            Continue to explore <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
          <div className="rounded-xl border-2 border-[#13204b] bg-[#fff0a8] p-3 space-y-2.5 text-[#13204b]">
            <p className="text-sm"><b>Prefer to talk it through?</b> Go through your options in detail with a 15-minute chat.</p>
            {lead
              ? <Button asChild variant="outline" className="w-full bg-white border-[#13204b] text-[#13204b] hover:bg-white/80">
                  <a href={lead.bookingUrl} target="_blank" rel="noopener noreferrer"><CalendarCheck className="w-4 h-4 mr-1.5" />Schedule 15-min Chat</a>
                </Button>
              : <Button variant="outline" className="w-full bg-white border-[#13204b] text-[#13204b] hover:bg-white/80" onClick={() => { if (pending) onSchedule(pending.o, pending.t, prices); setPending(null); }}>
                  <CalendarCheck className="w-4 h-4 mr-1.5" />Schedule 15-min Chat
                </Button>}
          </div>
        </DialogContent>
      </Dialog>
      <p className="text-[11px] text-muted-foreground">Estimates only, based on an average day in each Brisbane season and the energy profile replicated from your bill. Get real quotes before buying.</p>
    </div>
  );
}
