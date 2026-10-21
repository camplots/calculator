import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Zap, PlugZap, ArrowRight, Loader2, Settings2, Check, ChevronDown, AlertTriangle } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@project/components/ui/collapsible';
import { cn } from '@project/components/lib/utils';
import { DEFAULT_PRICES, Home, Option, Pick as Rec, Prices, THREE_PHASE_CAP, WARRANTY_HEALTH, explainGridCharge, fmtKw, optimise } from '../lib/optimise';
import { Tariff, dollars, windowLabel, windowOf } from '../lib/sim';
import { Rate } from './TariffControls';
import { SOLAR_SHARER, WindowControls } from './WindowControls';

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
    <div className={cn('rounded-2xl border p-3.5 sm:p-4 shrink-0 w-full snap-start', main ? 'border-accent/60 bg-gradient-to-br from-accent/15 to-transparent' : 'bg-muted/40')}>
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
      <p className="text-xs rounded-lg bg-emerald-500/10 text-emerald-900 px-3 py-2">Your home uses about <b>{r.night.toFixed(1)} kWh</b> between 3pm and 7am. Batteries are sized at least <b>{Math.ceil(r.minCap)} kWh</b> (+30%) so there’s spare capacity for cloudy days, rising usage and battery fade.</p>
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

/** Eased scroll, slow enough to follow; abandons itself if the visitor scrolls or taps. */
function glideTo(y: number) {
  const from = window.scrollY, dist = y - from;
  if (Math.abs(dist) < 24) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, y); return; }
  const ms = Math.min(1200, Math.max(650, Math.abs(dist) * 0.9));
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let stopped = false;
  const stop = () => { stopped = true; };
  window.addEventListener('wheel', stop, { once: true, passive: true });
  window.addEventListener('touchstart', stop, { once: true, passive: true });
  const t0 = performance.now();
  const step = (now: number) => {
    if (stopped) return;
    const t = Math.min(1, (now - t0) / ms);
    window.scrollTo(0, from + dist * ease(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

type Gc = { window: { start: number; end: number }; gridChargeRate: number; freeCapKwh: number | undefined };
/** How the battery charges. Not chosen until the visitor decides — the rest of the page waits for it. */
type Mode = 'solar' | 'bidi';

export default function Recommend({ home, onExplore }: { home: Home; onExplore: (o: Option, t: Tariff, p: Prices) => void }) {
  const [prices, setPrices] = useState<Prices>(DEFAULT_PRICES);
  const [mode, setMode] = useState<Mode | null>(null);
  const allowGc = mode === 'bidi';
  const [gc, setGc] = useState<Gc>({ ...SOLAR_SHARER });
  const [a, setA] = useState<Result | null>(null);
  const [b, setB] = useState<Result | null>(null);
  const [busy, setBusy] = useState<'a' | 'b' | null>(null);
  const [threePhase, setThreePhase] = useState<boolean | null>(null);
  const tp = threePhase === true;
  const tariffB: Tariff = { ...home.tariff, gridChargeRate: gc.gridChargeRate, window: gc.window, freeCapKwh: gc.freeCapKwh };

  const runA = () => { const p = tp; setBusy('a'); setB(null); setTimeout(() => { setA(optimise(home, prices, false, p)); setBusy(null); }, 30); };
  const runB = () => { const p = tp, t = tariffB; setBusy('b'); setTimeout(() => { setB(optimise({ ...home, tariff: t }, prices, true, p)); setBusy(null); }, 30); };
  useEffect(runA, [home, threePhase]); // eslint-disable-line react-hooks/exhaustive-deps
  const gcKey = JSON.stringify([home.tariff, gc]);
  useEffect(() => {
    if (!allowGc || !a) return;
    const id = setTimeout(runB, 350);
    return () => clearTimeout(id);
  }, [allowGc, a, gcKey, threePhase]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pending, setPending] = useState<{ o: Option; t: Tariff } | null>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const ask = (o: Option, t: Tariff) => setPending({ o, t });
  const choose = (m: Mode) => {
    const first = mode === null;
    setMode(m);
    if (first && m === 'solar') setTimeout(() => {
      const el = resultsRef.current;
      if (el) glideTo(el.getBoundingClientRect().top + window.scrollY - 76);
    }, 420);
  };

  const up = (p: Partial<Prices>) => setPrices({ ...prices, ...p });
  const better = a && b && b.best.tenYear > a.best.tenYear;
  const big = (r: Result | null) => !!r && r.picks.some((p) => p.o.cap > THREE_PHASE_CAP + 1e-6);
  const askPhase = threePhase !== null || big(a) || big(b);
  const win = windowLabel(tariffB);
  const priceText = gc.gridChargeRate === 0 ? 'free' : `${gc.gridChargeRate}c/kWh`;
  const OPTIONS: { m: Mode; title: string; body: string; icon: typeof Zap }[] = [
    { m: 'bidi', title: 'Yes — include bi-directional charging', body: 'The battery can also top up from the grid in a cheap or free midday window.', icon: PlugZap },
    { m: 'solar', title: 'No — solar-charged only', body: 'The battery fills only from your own panels.', icon: Zap },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* step 1: a required choice — the rest of the page appears once it's made */}
      <section className={cn('rounded-2xl border-[3px] p-4 sm:p-5 lg:p-6 shadow-[var(--shadow-soft)] transition-colors', allowGc ? 'border-sky-500 bg-sky-500/10' : 'border-sky-500/70 bg-gradient-to-br from-sky-500/15 via-sky-500/5 to-transparent', mode === null && 'glow-pulse')}>
        <div className="flex gap-3">
          <span className="grid place-items-center w-11 h-11 rounded-xl bg-sky-500 text-white shrink-0 shadow-md"><PlugZap className="w-6 h-6" /></span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-700">{mode === null ? 'Choose one to see your systems' : 'How your battery charges'}</p>
            <h3 className="font-serif text-xl sm:text-2xl font-bold leading-tight">Bi-directional charging</h3>
            <p className="text-sm text-muted-foreground mt-1">Should your battery be able to charge from the grid as well as from your panels? Many plans offer free or very cheap power in the middle of the day — in South East Queensland, the Solar Sharer Offer gives up to 24 kWh of free power between 11am and 2pm. Choose below and your recommended systems are sized for it.</p>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-2.5 mt-4" role="radiogroup" aria-label="Bi-directional charging">
          {OPTIONS.map((x) => (
            <button key={x.m} type="button" role="radio" aria-checked={mode === x.m} onClick={() => choose(x.m)}
              className={cn('rounded-xl border-2 p-3.5 text-left transition-colors flex gap-3', mode === x.m ? 'border-sky-500 bg-sky-500/15 ring-1 ring-sky-500' : 'border-border bg-card hover:bg-muted')}>
              <span className={cn('grid place-items-center w-5 h-5 rounded-full border-2 shrink-0 mt-0.5', mode === x.m ? 'border-sky-500 bg-sky-500 text-white' : 'border-muted-foreground/40')}>{mode === x.m && <Check className="w-3 h-3" />}</span>
              <span><span className="block font-semibold text-sm">{x.title}</span><span className="block text-xs text-muted-foreground mt-0.5">{x.body}</span></span>
            </button>
          ))}
        </div>
        {mode === null && <p className="mt-3 text-xs font-semibold text-sky-800">Pick an option to continue.</p>}
        {allowGc && (
          <div className="mt-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-500">
            <div className="flex gap-2.5 rounded-xl border border-amber-400/60 bg-amber-500/10 p-3 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <p><b>Please note:</b> not all battery brands work with all energy plans that offer midday grid charging, and offers like Solar Sharer are optional — check what your retailer and meter support. Compatibility depends on the battery, inverter and retailer. <b>Schedule a 15-min chat</b> so we can confirm which battery and plan combination works for you before you commit.</p>
            </div>
            <WindowControls t={tariffB} set={(t) => setGc({ window: windowOf(t), gridChargeRate: t.gridChargeRate ?? 0, freeCapKwh: t.freeCapKwh })} />
            <p className="text-[11px] text-muted-foreground">The window price applies to everything you import in the window{gc.freeCapKwh ? ` (home use and battery top-ups share the ${gc.freeCapKwh} kWh daily allowance; anything above it is billed at your normal rate)` : ''}. Solar still covers the home first, then the battery; the grid only tops up what solar leaves.</p>
            {busy === 'b' || !b || !a ? <Skeleton className="h-24 w-full rounded-2xl" /> : (
              <div className="space-y-3 animate-in fade-in duration-500">
                <div className={cn('rounded-lg p-3 text-sm font-medium', better ? 'bg-emerald-500/10 text-emerald-800' : 'bg-amber-500/10 text-amber-800')}>
                  {better
                    ? `Verdict: include bi-directional charging — the best system’s 10-year value improves by ${dollars(b.best.tenYear - a.best.tenYear)}, upfront changes by ${dollars(b.best.upfront - a.best.upfront)} and payback moves from ${yrs(a.best.payback)} to ${yrs(b.best.payback)}.`
                    : `Verdict: bi-directional charging doesn’t improve the 10-year return at ${priceText} (${dollars(b.best.tenYear - a.best.tenYear)}). Solar-charged systems do as well unless a cheaper midday rate is available.`}
                </div>
                <Collapsible className="rounded-xl bg-card border p-3.5 sm:p-4">
                  <CollapsibleTrigger className="flex w-full items-center justify-between font-semibold text-sm text-left">How bi-directional charging changes the recommendation<ChevronDown className="w-4 h-4" /></CollapsibleTrigger>
                  <CollapsibleContent>
                    <ul className="space-y-1.5 text-sm mt-3">
                      {explainGridCharge(a.best, b.best, tariffB, a.baseline.cost - b.baseline.cost, prices.solarPerKw).map((x, i) => <li key={i} className="flex gap-2"><Check className="w-4 h-4 mt-0.5 text-sky-500 shrink-0" /><span>{x}</span></li>)}
                    </ul>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            )}
          </div>
        )}
      </section>

      {mode !== null && (
        <div className="space-y-4 sm:space-y-5 animate-in fade-in slide-in-from-bottom-3 duration-700">
          <Collapsible className="rounded-2xl border bg-card p-3.5 sm:p-4">
            <CollapsibleTrigger className="flex w-full items-center gap-2 text-sm font-semibold text-left"><Settings2 className="w-4 h-4 text-accent shrink-0" />Assumptions <span className="ml-auto text-xs font-normal text-muted-foreground truncate">${prices.solarPerKw}/kW · ${prices.battPerKwh}/kWh · {prices.panelW} W panels</span><ChevronDown className="w-4 h-4 shrink-0" /></CollapsibleTrigger>
            <CollapsibleContent className="pt-4 space-y-3">
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
                <Rate label="Solar installed" unit="$/kW" value={prices.solarPerKw} onChange={(v) => up({ solarPerKw: v })} />
                <Rate label="Panel size" unit="W" min={350} max={700} step={5} value={prices.panelW} onChange={(v) => up({ panelW: v })} />
                <Rate label="Battery installed (10 kWh)" unit="$/kWh" value={prices.battPerKwh} onChange={(v) => up({ battPerKwh: v })} />
                <Rate label="Inverter above 10 kW" unit="$/kW" value={prices.inverterPerKw} onChange={(v) => up({ inverterPerKw: v })} />
                <Rate label="Power price rises" unit="%/yr" value={prices.escalation} onChange={(v) => up({ escalation: v })} />
                <Rate label="Usage growth" unit="%/yr" value={prices.usageGrowth} onChange={(v) => up({ usageGrowth: v })} />
              </div>
              <p className="text-[11px] text-muted-foreground">Use prices after rebates. Battery price is for a 10 kWh battery and falls on a sliding scale to 20% less per kWh at 48 kWh. New solar is built from whole panels (475 W by default), starting at 3.6 kW; the whole array, existing plus new, is capped at 13.3 kW, or 15 kW when a battery is part of the system. Batteries are tested at 9.6–25.6 kWh in 3.2 kWh steps and 16–48 kWh in 8 kWh steps. A battery needs solar: homes with no existing solar are only offered batteries together with at least the minimum new system. Single-phase homes use a 10 kW inverter; 3-phase homes step up to 20 kW above 24 kWh. Each option is tested on sunny and overcast days in every season, then projected 10 years ahead with growing usage, 0.5%/yr panel wear and battery fade that depends on how hard it cycles — 1 full cycle a day reaches the typical 70%-at-10-years warranty floor, while a bigger battery cycles less and keeps more capacity.</p>
              <Button size="sm" variant="outline" onClick={runA} disabled={!!busy}>Recalculate</Button>
            </CollapsibleContent>
          </Collapsible>

          <section ref={resultsRef} className="scroll-mt-20">
            <h3 className="font-serif text-lg sm:text-xl font-bold mb-1">Recommended systems</h3>
            <p className="text-sm text-muted-foreground mb-3">{allowGc ? `With bi-directional charging: the battery can also top up from the grid ${win} (${priceText}${gc.freeCapKwh ? `, first ${gc.freeCapKwh} kWh a day` : ''}). These systems are sized for that.` : 'Solar-charged only: the battery fills only from your own panels.'}</p>
            {askPhase && <ThreePhase value={threePhase} onChange={setThreePhase} />}
            <div key={mode} className="animate-in fade-in duration-500">
            {allowGc
              ? (busy === 'b' || !b
                ? <div className="space-y-2"><Skeleton className="h-36 w-full rounded-2xl" /><p className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />Re-testing every combination with bi-directional charging…</p></div>
                : <Results r={b} onPick={(o) => ask(o, tariffB)} />)
              : (busy === 'a' || !a
                ? <div className="space-y-2"><Skeleton className="h-36 w-full rounded-2xl" /><p className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />Testing combinations across four seasons and ten years…</p></div>
                : <Results r={a} onPick={(o) => ask(o, home.tariff)} />)}
            </div>
          </section>
        </div>
      )}

      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Before you explore</DialogTitle>
            <DialogDescription>These are basic recommendations only.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p>There are a number of other things to weigh up before choosing a system: <b>battery brands</b>, <b>choice of installer</b>, <b>compatibility with energy plans</b>, <b>your existing set-up</b> (meter box, switchboard, inverter), and more.</p>
            <p className="rounded-xl bg-primary text-primary-foreground p-3"><b className="text-accent">Schedule a 15-min Chat</b> after exploring to go through your options in detail — it’s free, with no obligation.</p>
          </div>
          <Button className="w-full" onClick={() => { if (pending) onExplore(pending.o, pending.t, prices); setPending(null); }}>
            Continue to explore <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </DialogContent>
      </Dialog>
      <p className="text-[11px] text-muted-foreground">Estimates only, based on a blend of sunny and overcast days in each Brisbane season and the energy profile replicated from your bill. Get real quotes before buying.</p>
    </div>
  );
}
