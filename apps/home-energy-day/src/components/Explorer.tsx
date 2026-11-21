import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, FileBarChart, Workflow, Home as HouseIcon, SlidersHorizontal, ArrowLeft, Loader2 } from 'lucide-react';
import { ChevronDown, CalendarClock } from 'lucide-react';
import CompareReport from './CompareReport';
import { Home, Pick as RecommendedPick, Prices, Uplift, panelKw } from '../lib/types';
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
import NextStep from './NextStep';
import SolutionAlternatives from './SolutionAlternatives';
import UnlockReport from './UnlockReport';
import type { Lead } from './PortalPanel';

import DetailCard, { liveSentence } from './DetailCard';
import { DT, STEPS, Settings, fmtTime, isTweaked } from '../lib/sim';

export function Section({ title, note, tone = 'chart-4', children }: { title: string; note?: string; tone?: string; children: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-card border p-3.5 sm:p-4 lg:p-5 pt-5 sm:pt-6">
      <div className="absolute inset-x-0 top-0 h-3 border-b-[3px] border-[#13204b]" style={{ background: `hsl(var(--${tone}))` }} />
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
      <div className="inline-flex rounded-full border-[3px] border-[#13204b] bg-white p-0.5 shadow-[3px_3px_0_#13204b]" role="group" aria-label="Choose how to show your day">
        {([['house', 'House view', HouseIcon], ['flow', 'Energy flow', Workflow]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k}
            className={cn('inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-extrabold transition-colors', view === k ? 'bg-[#ffc93c] text-[#13204b]' : 'text-[#13204b]/70 hover:text-[#13204b]')}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>
      <span className="text-[11px] font-semibold text-[#13204b]/70">{view === 'flow' ? 'One dot for every kWh that moves' : 'Your home, half-hour by half-hour'}</span>
    </div>
  );
}

/** Why the electricity plan matters: battery-friendly and wholesale plans, unlocked in the Portal. */
function PlanCard({ uplift, lead, onUnlock }: { uplift: Uplift | null; lead: Lead | null; onUnlock: () => void }) {
  const gain = uplift?.better && uplift.figures.planSaving > 20 ? Math.round(uplift.figures.planSaving / 10) * 10 : null;
  return (
    <div className="rounded-2xl border-[3px] border-[#13204b] bg-[#fff0a8] p-4 sm:p-5 shadow-[4px_4px_0_#13204b] space-y-2 text-center flex flex-col items-center">
      <p className="text-xs font-extrabold uppercase tracking-wide text-[#13204b]/70">Your electricity plan</p>
      <details className="group w-full flex flex-col items-center">
        <summary className="list-none cursor-pointer flex flex-col items-center gap-2 [&::-webkit-details-marker]:hidden">
          <h3 className="font-serif h-3d text-3xl sm:text-4xl leading-tight text-[#13204b]">{gain ? `The right plan could save an additional $${gain.toLocaleString()} per year` : 'The right plan matters as much as the battery'}</h3>
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#13204b] bg-white px-3 py-1 text-xs font-extrabold text-[#13204b] shadow-[2px_2px_0_#13204b]">
            <span className="group-open:hidden">Find out why</span><span className="hidden group-open:inline">Hide</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
          </span>
        </summary>
      <div className="mt-3 mx-auto space-y-2 text-sm leading-snug max-w-2xl">
        <p>The savings calculation above uses your current plan, but with a battery in place there are a number of electricity plans far more advantageous that typically can not be accessed without a battery.</p>
        <p>Wholesale plans can allow you to take advantage of opportunities to sell energy to the grid, on occasion achieving very high prices for export. There is also the option to choose a plan which allows “bi-directional” charging, effectively allowing your battery to charge from the grid during the 3-hour window of free electricity, or when cost is minimal on a wholesale plan.</p>
        <p>Factoring the most suitable plan into calculations can not only improve savings and ROI but can also impact the recommended capacity of any solar forming part of the solution, as charging the battery from the grid alleviates the requirement for production to cover all facets.</p>
      </div>
      </details>
    </div>
  );
}

type ExplorerProps = {
  s: Settings; setS: (f: (p: Settings) => Settings) => void; onReset: () => void; rec: Settings; home: Home; prices: Prices;
  onTimer: (on: boolean) => void;
  billDaily: number;
  billParts: BillParts;
  lead: Lead | null;
  uplift: Uplift | null;
  onUnlock: () => void;
  onSchedule: () => void;
  recommendations: RecommendedPick[];
  selectedPickKey: string;
  onSelectRecommendation: (pick: RecommendedPick) => void;
};

export default function Explorer(props: ExplorerProps) {
  const [settled] = useDebounce(props.s, 180);
  const requestKey = JSON.stringify(settled);
  const [result, setResult] = useState<{ key: string; data: CalculateDayOutputType } | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    calculateDay({ settings: settled }).then((data) => {
      if (active) { setResult({ key: requestKey, data }); setErrorKey(null); }
    }).catch(() => { if (active) setErrorKey(requestKey); });
    return () => { active = false; };
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!result || result.key !== requestKey) return <div className="min-h-[40vh] grid place-items-center text-sm text-muted-foreground" role={errorKey === requestKey ? 'alert' : 'status'}>
    {errorKey === requestKey ? 'Couldn’t calculate this day. Please check the system settings and try again.' : <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Calculating your energy day…</span>}
  </div>;
  return <ExplorerContent {...props} calculation={result.data} />;
}

function ExplorerContent({ s, setS, onReset, onTimer, rec, home, prices, billDaily, billParts, lead, uplift, onUnlock, onSchedule, recommendations, selectedPickKey, onSelectRecommendation, calculation }: ExplorerProps & { calculation: CalculateDayOutputType }) {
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
  const [tab, setTab] = useState<'live' | 'setup' | 'results'>('live'); // 'live' shows the day and the results on one page
  // the Energy Flow view only draws this simulated day — every number comes from the same calculator
  const [view, setView] = useState<'flow' | 'house'>('house');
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
              <EnergyFlow steps={rotated} tariff={s.tariff} hasSolar={s.existingPv + s.newPv > 0} hasBattery={s.cap > 0} cap={s.cap}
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
            {momentsOpen ? (
              <button type="button" onClick={() => setMomentsOpen(false)} aria-expanded
                className="mt-2 w-full flex items-center justify-between gap-3 rounded-xl border-[3px] border-[#13204b] bg-[#ffc93c] shadow-[4px_4px_0_#13204b] px-4 py-2.5 text-left text-base font-extrabold text-[#13204b] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#13204b] transition-transform">
                <span>Hide moments</span>
                <span className="grid place-items-center w-8 h-8 rounded-full bg-white border-2 border-[#13204b] text-lg leading-none">▴</span>
              </button>
            ) : (
              <button type="button" onClick={() => setMomentsOpen(true)} aria-expanded={false}
                className="mt-1 w-full flex items-center justify-between gap-3 rounded-xl border-[3px] border-[#13204b] bg-[#ffc93c] shadow-[4px_4px_0_#13204b] px-4 py-3 text-left text-base font-extrabold text-[#13204b] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#13204b] transition-transform">
                <span>See {stages.length} key moments of your day</span>
                <span className="grid place-items-center w-8 h-8 rounded-full bg-white border-2 border-[#13204b] text-lg leading-none">▾</span>
              </button>
            )}
          </Section></div>
          <div className={cn('space-y-4', show('live'), flow && 'hidden')}>
            <PowerDayPanel steps={rotated} tariff={s.tariff} t={elapsed} hasSolar={s.existingPv + s.newPv > 0} hasBattery={s.cap > 0}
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
            <div>
              <Section tone="chart-1" title="Your bill vs this system" note="Compare your current bill with the estimated daily cost and savings."><CostCard t={day} billDaily={billDaily} bill={billParts} yearlySaving={yearSaving?.key === projectionKey ? yearSaving.value ?? undefined : undefined} projectionLoading={yearSaving?.key !== projectionKey} cl={s.tariff.controlled ? (s.tariff.controlled.timer ? 'timer' : 'overnight') : undefined} /></Section>
            </div>
            <UnlockReport onUnlock={onUnlock} portalUrl={lead?.portalUrl ?? undefined} />
            <SolutionAlternatives picks={recommendations} selectedKey={selectedPickKey} onSelect={onSelectRecommendation} system={{ newPv: s.newPv, cap: s.cap }} />
            <PlanCard uplift={uplift} lead={lead} onUnlock={onUnlock} />
            <NextStep lead={lead} onUnlock={onUnlock} />
            {!lead && (
              <section className="rounded-2xl border-[3px] border-[#13204b] bg-white p-4 text-center shadow-[4px_4px_0_#ffc93c] sm:p-5">
                <CalendarClock className="mx-auto h-7 w-7 text-[#13204b]" strokeWidth={2.5} />
                <h2 className="mt-1 font-serif text-2xl font-bold text-[#13204b]">Schedule a 15-min chat</h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Pick a time that suits you. We’ll help you choose a battery brand, give you installer prices and answer your questions.</p>
                <Button className="btn-go mt-3 w-full sm:w-auto" onClick={onSchedule}>Schedule 15-min Chat</Button>
              </section>
            )}
            <CompareReport open={report} onOpenChange={setReport} home={home} prices={prices} rec={rec} cur={s} />
            <div className="flex flex-col items-center text-center gap-3 rounded-2xl border-2 border-primary/20 bg-card p-4">
              <div>
                <p className="font-bold">Want to try a different system?</p>
                <p className="text-sm text-muted-foreground">Adjust solar and battery size, or optimise for your goal, and compare the results.</p>
              </div>
              <Button onClick={() => setTab('setup')} className="shrink-0"><SlidersHorizontal className="w-4 h-4 mr-2" />Adjust system capacity</Button>
            </div>
          </>}
          <div className={cn('flex flex-col sm:flex-row sm:items-center justify-between gap-3', show('setup'))}>
            <div><h2 className="font-serif text-xl font-bold">Adjust system capacity</h2><p className="text-sm text-muted-foreground">Make changes, then go back to see the results.</p></div>
            <Button variant="outline" onClick={() => setTab('live')}><ArrowLeft className="w-4 h-4 mr-2" />Back to my system</Button>
          </div>
          <div className={cn('grid md:grid-cols-2 gap-4 lg:gap-6', show('setup'))}>
            <Section tone="chart-5" title="Optimise" note="Pick a goal and we’ll find the best combination. You can then fine-tune it with the sliders."><OptimisePanel home={home} s={s} set={set} /></Section>
            <Section tone="chart-4" title="System size" note="Try different solar and battery sizes.">
              <div className="space-y-4"><ChargeIndicator steps={steps} cap={s.cap} /><SystemControls s={s} set={set} panelKw={panelKw(prices)} existingBatt={home.existingBatt} /></div>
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
