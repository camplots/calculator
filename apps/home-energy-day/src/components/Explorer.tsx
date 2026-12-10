import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, FileBarChart, Workflow, Home as HouseIcon, ArrowLeft, Loader2, ChevronDown } from 'lucide-react';
import CompareReport from './CompareReport';
import { Home, Prices, fmtKw, panelKw } from '../lib/types';
import { useDebounce } from 'use-debounce';
import { calculateDay, compareSystems, timerWorth as fetchTimerWorth } from 'zitejs/api';
import type { CalculateDayOutputType } from 'zitejs/api';
import ControlledLoadCard, { configOf } from './ControlledLoad';
import { Slider } from './TouchSlider';
import { Button } from '@project/components/ui/button';
import Scene, { Part } from './Scene';
import EnergyFlow, { PowerDayPanel } from './EnergyFlow';
import EnergyTally from './EnergyTally';
import { cn } from '@project/components/lib/utils';
import SystemControls from './SystemControls';
import OptimisePanel, { ChargeIndicator } from './OptimisePanel';
import { Timeline, CostCard, type BillParts } from './Panels';
import LiveStats from './LiveStats';
import CompareSolutions from './CompareSolutions';
import UnlockReport from './UnlockReport';
import type { Lead } from './PortalPanel';

import DetailCard, { liveSentence } from './DetailCard';
import { DT, STEPS, Settings, fmtTime, isTweaked } from '../lib/sim';

export function Section({ title, note, tone = 'chart-4', children }: { title: string; note?: string; tone?: string; children: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-card border p-3.5 sm:p-4 lg:p-5 pt-5 sm:pt-6">
      <div className="absolute inset-x-0 top-0 h-3 border-b-[3px] border-[#4f316a]" style={{ background: `hsl(var(--${tone}))` }} />
      <h2 className="font-serif text-lg sm:text-xl font-bold">{title}</h2>
      {note ? <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 mb-3 sm:mb-4">{note}</p> : <div className="mb-3 sm:mb-4" />}
      {children}
    </section>
  );
}

function PlayBtn({ playing, toggle, className }: { playing: boolean; toggle: () => void; className?: string }) {
  return (
    <Button size="icon" className={`rounded-full shrink-0 ${className ?? ''}`} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
      {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
    </Button>
  );
}

function ViewToggle({ view, setView }: { view: 'flow' | 'house'; setView: (v: 'flow' | 'house') => void }) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <span className="text-[10px] font-black uppercase tracking-[0.12em] text-muted-foreground">Choose a view</span>
      <div className="inline-flex gap-1 rounded-2xl border-2 border-[#4f316a] bg-[#f3eff8] p-1 shadow-[2px_2px_0_#4f316a]" role="group" aria-label="Choose how to show your day">
        {([['flow', 'Energy flow', Workflow], ['house', 'House view', HouseIcon]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k}
            className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f316a] focus-visible:ring-offset-2', view === k ? 'border-[#4f316a]/20 bg-[#6fe0b0] text-[#4f316a] shadow-sm' : 'border-transparent bg-white/70 text-[#4f316a]/75 hover:bg-white hover:text-[#4f316a]')}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>
      <span className="text-[11px] font-semibold text-[#4f316a]/70">{view === 'flow' ? 'One dot for every kWh that moves' : 'Your home, half-hour by half-hour'}</span>
    </div>
  );
}

function SystemSummary({ s, prices, recalculating }: { s: Settings; prices: Prices; recalculating: boolean }) {
  const totalSolar = s.existingPv + s.newPv;
  const panelSize = panelKw(prices);
  const specs = [
    { label: 'Solar array', value: `${fmtKw(totalSolar)} kW`, detail: s.existingPv > 0 ? `${fmtKw(s.existingPv)} existing · ${fmtKw(s.newPv)} new` : s.newPv > 0 ? `${Math.round(s.newPv / panelSize)} × ${Math.round(panelSize * 1000)} W panels` : 'No solar' },
    { label: 'Usable battery', value: s.cap > 0 ? `${fmtKw(s.cap)} kWh` : 'None', detail: s.cap > 0 ? 'Storage capacity' : 'Solar-only system' },
    { label: 'Inverter', value: `${fmtKw(s.inverter)} kW`, detail: 'Rated capacity' },
    { label: 'Power supply', value: s.threePhase ? '3-phase' : 'Single-phase', detail: 'Home connection' },
  ];
  return (
    <section className="mb-2.5 rounded-2xl border-[3px] border-[#4f316a] bg-card px-3 py-2.5 shadow-[3px_3px_0_#4f316a] sm:mb-4 sm:p-3" aria-label="Proposed system">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] font-black uppercase tracking-[0.14em] text-muted-foreground">System you’re exploring</p>
          <p className="truncate text-sm font-extrabold leading-snug tnum">{fmtKw(totalSolar)} kW solar · {fmtKw(s.cap)} kWh battery</p>
          <p className="text-[11px] leading-snug text-muted-foreground">{fmtKw(s.inverter)} kW inverter · {s.threePhase ? '3-phase' : 'Single-phase'}</p>
        </div>
        {recalculating && <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-muted-foreground" role="status"><Loader2 className="h-3.5 w-3.5 animate-spin" /><span className="hidden sm:inline">Updating</span></span>}
      </div>
      <details className="group mt-2 border-t border-border/70 pt-1.5">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-[11px] font-bold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          Show full specifications<ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {specs.map((spec) => <div key={spec.label} className="min-w-0 rounded-lg border border-border/70 bg-background/70 px-2 py-1.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{spec.label}</p>
            <p className="break-words text-sm font-extrabold leading-tight tnum">{spec.value}</p>
            <p className="text-[10px] leading-snug text-muted-foreground">{spec.detail}</p>
          </div>)}
        </div>
      </details>
    </section>
  );
}

type ExplorerTab = 'live' | 'setup' | 'results';
type ExplorerView = 'flow' | 'house';

type ExplorerProps = {
  s: Settings; setS: (f: (p: Settings) => Settings) => void; onReset: () => void; rec: Settings; home: Home; prices: Prices;
  onTimer: (on: boolean) => void;
  billDaily: number;
  billParts: BillParts;
  lead: Lead | null;
  onUnlock: () => void;
};

export default function Explorer(props: ExplorerProps) {
  const [settled] = useDebounce(props.s, 180);
  const requestKey = JSON.stringify(settled);
  const [result, setResult] = useState<{ key: string; data: CalculateDayOutputType } | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [tab, setTab] = useState<ExplorerTab>('live');
  const [view, setView] = useState<ExplorerView>('flow');
  useEffect(() => {
    let active = true;
    calculateDay({ settings: settled }).then((data) => {
      if (active) { setResult({ key: requestKey, data }); setErrorKey(null); }
    }).catch(() => { if (active) setErrorKey(requestKey); });
    return () => { active = false; };
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const recalculating = !result || result.key !== requestKey;
  if (recalculating && (!result || tab !== 'setup')) return <div className="min-h-[40vh] grid place-items-center text-sm text-muted-foreground" role={errorKey === requestKey ? 'alert' : 'status'}>
    {errorKey === requestKey ? 'Couldn’t calculate this day. Please check the system settings and try again.' : <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Calculating your energy day…</span>}
  </div>;
  return <ExplorerContent {...props} calculation={result!.data} tab={tab} setTab={setTab} view={view} setView={setView} recalculating={recalculating} calculationError={errorKey === requestKey} />;
}

function ExplorerContent({ s, setS, onReset, onTimer, rec, home, prices, billDaily, billParts, lead, onUnlock, calculation, tab, setTab, view, setView, recalculating, calculationError }: ExplorerProps & {
  calculation: CalculateDayOutputType;
  tab: ExplorerTab;
  setTab: React.Dispatch<React.SetStateAction<ExplorerTab>>;
  view: ExplorerView;
  setView: React.Dispatch<React.SetStateAction<ExplorerView>>;
  recalculating: boolean;
  calculationError: boolean;
}) {
  const [report, setReport] = useState(false);
  const tweaked = isTweaked(rec, s);
  const START = Math.round(7 / DT); // 7:00 am
  const [idx, setIdx] = useState(START);
  const [playing, setPlaying] = useState(true);
  const [played, setPlayed] = useState(0); // steps advanced in this run
  const ended = !playing && played >= STEPS;
  const [momentsOpen, setMomentsOpen] = useState(true);
  useEffect(() => { if (playing) setMomentsOpen(true); else if (ended) setMomentsOpen(false); }, [playing, ended]);
  const [part, setPart] = useState<Part>('home');
  useEffect(() => { if (s.cap <= 0) setPart((p) => (p === 'battery' ? 'home' : p)); }, [s.cap]);
  // the Energy Flow view only draws this simulated day — every number comes from the same calculator
  const flow = view === 'flow';
  const [jump, setJump] = useState<{ h: number; k: number }>();
  const [compactChart, setCompactChart] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setCompactChart(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  const show = (t: string) => (tab === t ? '' : 'hidden');
  const set = (p: Partial<Settings>) => setS((prev) => ({ ...prev, ...p }));
  const toggle = () => { if (ended) { setIdx(START); setPlayed(0); } setPlaying((p) => !p); };
  const replay = () => { setIdx(START); setPlayed(0); setPlaying(true); };

  const steps = calculation.steps;
  const step = steps[idx];
  const clockHour = ended ? START * DT : step.hour;
  // The server returns the same 7am → 7am playback sequence and cumulative totals used by both views.
  const rotated = useMemo(() => [...steps.slice(START), ...steps.slice(0, START)], [steps]);
  const pos = (idx - START + STEPS) % STEPS;
  const elapsed = played >= STEPS ? 24 : pos * DT;
  const sofar = calculation.playbackTotals[ended ? STEPS : pos];
  const day = calculation.daily;
  const stages = calculation.milestones;
  // what a daytime timer for the controlled load is worth with the system on screen
  const [timerWorth, setTimerWorth] = useState<number | null>(null);
  const [yearSaving, setYearSaving] = useState<{ key: string; value: number | null } | null>(null);
  const [settled] = useDebounce(s, 400);
  const projectionKey = JSON.stringify(settled);
  useEffect(() => {
    if (!settled.tariff.controlled) { setTimerWorth(null); return; }
    let live = true;
    setTimerWorth(null);
    fetchTimerWorth({ home, prices, system: configOf(settled), tariff: settled.tariff }).then((r) => { if (live) setTimerWorth(r.yearly); }).catch(() => {});
    return () => { live = false; };
  }, [settled, home, prices]);
  useEffect(() => {
    let live = true;
    setYearSaving(null);
    compareSystems({ home, prices, rec, cur: settled })
      .then(({ b }) => { if (live) setYearSaving({ key: projectionKey, value: b.yearlySaving }); })
      .catch(() => { if (live) setYearSaving({ key: projectionKey, value: null }); });
    return () => { live = false; };
  }, [projectionKey, home, prices, rec, settled]);

  useEffect(() => {
    if (!playing || flow) return;
    if (played >= STEPS) { setPlaying(false); return; }
    const id = setTimeout(() => {
      if (played < STEPS - 1) setIdx((i) => (i + 1) % STEPS);
      setPlayed((n) => n + 1);
    }, (450 * 48) / STEPS); // the whole day still plays in about 22 seconds
    return () => clearTimeout(id);
  }, [playing, played, flow]);

  const scrub = <div className="flex-1 min-w-0">
    <Slider min={0} max={STEPS - 1} step={1} value={[pos]} onValueChange={([v]) => { setIdx((v + START) % STEPS); setPlaying(false); setPlayed(0); }} aria-label="Time of day" />
    <div className="hidden sm:flex justify-between text-[10px] text-muted-foreground mt-1 tnum"><span>7am</span><span>1pm</span><span>7pm</span><span>1am</span><span>7am</span></div>
  </div>;

  return (
    <>
      <SystemSummary s={s} prices={prices} recalculating={recalculating} />
      <div className={cn('grid gap-2 lg:gap-6 items-start pb-6 lg:pb-24 [&>*]:min-w-0', tab === 'live' && !flow && 'lg:grid-cols-[minmax(0,440px)_1fr]')}>
        <div className={cn('contents lg:space-y-4', tab === 'live' && 'lg:block', tab !== 'live' && 'hidden', !flow && 'lg:sticky lg:top-24')}>
          {!flow && <p className="hidden lg:block font-serif text-base md:text-lg font-semibold leading-snug md:min-h-[3.5em]" aria-live="polite">{liveSentence(step)}</p>}
          <div className="sticky top-14 z-20 -mx-4 px-4 py-1 bg-background/95 backdrop-blur lg:static lg:mx-0 lg:px-0 lg:py-0 lg:bg-transparent">
            {!flow && <div className="flex items-center gap-2 lg:hidden">
              <PlayBtn playing={playing} toggle={toggle} className="h-7 w-7" />
              {scrub}
              <span className="tnum font-bold text-xs w-14 text-right">{fmtTime(clockHour)}</span>
            </div>}
          </div>
          <div className={show('live')}><ViewToggle view={view} setView={setView} /></div>
          {flow && (
            <div className={show('live')}>
              <EnergyFlow steps={rotated} tariff={s.tariff} hasSolar={s.existingPv + s.newPv > 0} hasBattery={s.cap > 0} cap={s.cap} exportLimit={s.exportLimit ?? (s.threePhase ? 15 : 5)}
                initialHour={elapsed} startHour={START * DT} jumpTo={jump} onStep={(i) => setIdx((i + START) % STEPS)} onPlayingChange={(p, end) => { if (p) { setMomentsOpen(true); setPlayed(0); } else if (end) { setMomentsOpen(false); setPlayed(STEPS); } }} />
            </div>
          )}
          {!flow && <>
          <div className={`flex items-stretch gap-2 sm:gap-3 max-w-[560px] w-full mx-auto ${show('live')}`}>
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <div className="relative">
            <Scene step={step} cap={s.cap} existingPv={s.existingPv} newPv={s.newPv} selected={part} onSelect={setPart} />
            {ended && (
              <div className="absolute inset-0 grid place-items-center bg-background/40 backdrop-blur-[2px] rounded-2xl">
                <div className="text-center space-y-2">
                  <Button onClick={replay} className="rounded-full shadow-lg"><RotateCcw className="w-4 h-4 mr-1.5" />Play again</Button>
                  <p className="text-xs font-medium bg-background/90 rounded-full px-3 py-1">Or drag the timeline to jump to any time</p>
                </div>
              </div>
            )}
          </div>
          <LiveStats step={step} t={sofar} cap={s.cap} part="self" tariff={s.tariff} />
          </div>
          <div className="w-[36%] max-w-[170px] shrink-0"><LiveStats step={step} t={sofar} cap={s.cap} vertical part="rest" /></div>
          </div>

          <div className={show('live')}><DetailCard part={part} s={step} t={sofar} cap={s.cap} /></div>
          </>}
        </div>

        <div className="space-y-4 lg:space-y-6">
          {s.tariff.controlled && (tab === 'live' || tab === 'setup') && (
            <ControlledLoadCard tariff={s.tariff} onChange={onTimer} yearly={timerWorth} />
          )}
          <div className={show('live')}><Section tone="chart-5" title="Key moments today" note="Tap a moment to jump there.">
            {momentsOpen && <Timeline items={stages} hour={step.hour} onJump={(h) => { if (flow) { setJump({ h: (h - START * DT + 24) % 24, k: Date.now() }); return; } setIdx(Math.min(STEPS - 1, Math.max(0, Math.round(h / DT)))); setPlaying(false); setPlayed(0); }} />}
            <button type="button" onClick={() => setMomentsOpen((open) => !open)} aria-expanded={momentsOpen}
              className="mx-auto mt-2 flex w-fit items-center justify-center gap-2 rounded-lg border border-[#4f316a]/35 bg-transparent px-3 py-1.5 text-xs font-semibold text-[#4f316a] transition-colors hover:bg-muted/60">
              <span>{momentsOpen ? 'Hide key moments' : `See ${stages.length} key moments`}</span>
              <ChevronDown className={cn('h-4 w-4 transition-transform', momentsOpen && 'rotate-180')} />
            </button>
          </Section></div>
          <div className={cn('space-y-4', show('live'), flow && 'hidden')}>
            <PowerDayPanel steps={rotated} tariff={s.tariff} t={elapsed} hasSolar={s.existingPv + s.newPv > 0} hasBattery={s.cap > 0} exportLimit={s.exportLimit ?? (s.threePhase ? 15 : 5)}
              onSeek={(h) => {
                setIdx((START + Math.min(STEPS - 1, Math.floor(h / DT))) % STEPS);
                setPlaying(false); setPlayed(h >= 24 ? STEPS : 0);
              }} compact={compactChart} startHour={START * DT} />
            <EnergyTally steps={rotated} elapsed={elapsed} hasBattery={s.cap > 0} />
          </div>
          {tab === 'live' && <>
            {tweaked && (
            <div className="flex items-center gap-3 rounded-2xl border border-accent/50 bg-accent/10 p-3">
              <FileBarChart className="w-5 h-5 text-accent shrink-0" />
              <p className="text-sm flex-1 leading-snug">You’ve changed the system. See how savings and ROI compare.</p>
              <Button size="sm" onClick={() => setReport(true)}>Compare</Button>
            </div>
          )}
            <section className="rounded-xl border bg-card p-3 sm:p-4">
              <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h2 className="font-serif text-base font-bold sm:text-lg">Your bill vs this system</h2>
                <p className="text-[11px] text-muted-foreground">Estimated daily cost</p>
              </div>
              <CostCard t={day} billDaily={billDaily} bill={billParts} yearlySaving={yearSaving?.key === projectionKey ? yearSaving.value ?? undefined : undefined} projectionLoading={yearSaving?.key !== projectionKey} cl={s.tariff.controlled ? (s.tariff.controlled.timer ? 'timer' : 'overnight') : undefined} />
            </section>
            <CompareSolutions onCustomize={() => setTab('setup')} />
            <UnlockReport onUnlock={onUnlock} />
            <CompareReport open={report} onOpenChange={setReport} home={home} prices={prices} rec={rec} cur={s} />
          </>}
          <div className={cn('flex flex-col sm:flex-row sm:items-center justify-between gap-3', show('setup'))}>
            <div><h2 className="font-serif text-xl font-bold">Adjust system capacity</h2><p className="text-sm text-muted-foreground">Make changes, then go back to see the results.</p></div>
            <Button variant="outline" onClick={() => setTab('live')}><ArrowLeft className="w-4 h-4 mr-2" />Back to my system</Button>
          </div>
          <div className={cn('grid md:grid-cols-2 gap-4 lg:gap-6', show('setup'))}>
            <Section tone="chart-5" title="Optimise" note="Pick a goal and we’ll find the best combination. You can then fine-tune it with the sliders."><OptimisePanel home={home} s={s} set={set} /></Section>
            <Section tone="chart-4" title="System size" note="Try different solar and battery sizes.">
              <div className="space-y-4">
                {recalculating ? <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">{calculationError ? 'Couldn’t refresh the energy estimate. Try another adjustment.' : <><Loader2 className="h-3.5 w-3.5 animate-spin" />Updating energy estimate…</>}</p> : <ChargeIndicator steps={steps} cap={s.cap} />}
                <SystemControls s={s} set={set} panelKw={panelKw(prices)} />
              </div>
            </Section>
          </div>
          <div className={cn('flex justify-end', show('setup'))}><Button variant="outline" onClick={onReset}>Reset to recommended</Button></div>
        </div>
      </div>

      {tab === 'live' && !flow && <div className="hidden lg:block fixed inset-x-0 bottom-0 border-t bg-background/90 backdrop-blur px-4 py-3 z-10">
        <div className="max-w-6xl mx-auto flex items-center gap-4">
          <PlayBtn playing={playing} toggle={toggle} />
          {scrub}
          <span className="tnum font-bold w-20 text-right">{fmtTime(clockHour)}</span>
        </div>
      </div>}
    </>
  );
}
