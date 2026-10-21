import { useRef, useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Period, Tariff, PERIOD_META, hourLabel, windowOf } from '../lib/sim';
import { cn } from '@project/components/lib/utils';
import SliderField from './NumberField';

const RANGES: Record<string, [number, number]> = { 'c/kWh': [80, 0.5], 'c/day': [300, 1], '$/kW': [3000, 50], '$/kWh': [2000, 25], '%/yr': [10, 0.5], W: [700, 5] };

export function Rate({ label, value, onChange, unit = 'c/kWh', min, max, step, hint }: { label: string; value: number; onChange: (v: number) => void; unit?: string; min?: number; max?: number; step?: number; hint?: React.ReactNode }) {
  const [m, s] = RANGES[unit] ?? [100, 1];
  return <SliderField label={label} value={value} onChange={onChange} unit={unit} min={min} max={max ?? m} step={step ?? s} hint={hint} />;
}

export const PRICE_MIN = 15, PRICE_MAX = 50;

/** Feed-in tariff, with an optional two-stage rate (e.g. 10c for the first 10 kWh a day, then 3c). */
export function FeedIn({ t, up }: { t: Tariff; up: (p: Partial<Tariff>) => void }) {
  const tier = t.feedInTier;
  return (
    <div className="space-y-3">
      <Rate label={tier ? 'Feed-in — first stage' : 'Feed-in tariff'} value={t.feedIn} min={2} max={20} onChange={(feedIn) => up({ feedIn })}
        hint="Exports are limited to 5 kW at any one time on single-phase homes (the export limit)." />
      <button type="button" onClick={() => up({ feedInTier: tier ? undefined : { firstKwh: 10, rate2: 3 } })}
        className={cn('w-full rounded-xl border-2 px-3 py-2 text-sm font-semibold transition', tier ? 'border-primary bg-primary/10' : 'border-dashed hover:bg-muted')}>
        {tier ? '✓ Two-stage feed-in (tap to remove)' : '+ My feed-in has two stages (e.g. 10c then 3c)'}
      </button>
      {tier && (
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3 rounded-xl bg-muted/50 p-3">
          <SliderField label="First stage applies to" unit="kWh/day" value={tier.firstKwh} max={30} step={0.5} onChange={(v) => up({ feedInTier: { ...tier, firstKwh: v } })} />
          <Rate label="Rate for the rest" value={tier.rate2} min={2} max={20} onChange={(v) => up({ feedInTier: { ...tier, rate2: v } })} />
        </div>
      )}
    </div>
  );
}

const label = hourLabel;

/** Contiguous runs of hours marked `p` (a run that crosses midnight is joined up). */
function runsOf(hours: Period[], p: Period): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let h = 0; h <= 24; h++) {
    const on = h < 24 && hours[h] === p;
    if (on && start < 0) start = h;
    if (!on && start >= 0) { runs.push([start, h]); start = -1; }
  }
  if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === 24) {
    const last = runs.pop()!;
    runs[0] = [last[0], runs[0][1]];
  }
  return runs;
}
export const hoursText = (hours: Period[], p: Period) => runsOf(hours, p).map(([a, b]) => `${label(a)}–${label(b)}`).join(', ') || 'no hours set';

const BRUSHES = ['peak', 'shoulder', 'offpeak'] as const;

/** 24 hours as one bar. Pick a bracket, then tap or drag across the bar to mark its hours; each bracket's hours are listed underneath. */
export function HourGrid({ hours, onChange, window }: { hours: Period[]; onChange: (h: Period[]) => void; window?: { start: number; end: number } }) {
  const [brush, setBrush] = useState<Period>('peak');
  const bar = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const cur = useRef(hours);
  cur.current = hours;
  const mark = (h: number) => {
    if (cur.current[h] === brush) return;
    cur.current = cur.current.map((x, i) => (i === h ? brush : x));
    onChange(cur.current);
  };
  const markAt = (clientX: number) => {
    const el = bar.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    mark(Math.min(23, Math.max(0, Math.floor(((clientX - r.left) / r.width) * 24))));
  };
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-2">Choose a bracket, then tap or drag across the bar to mark the hours your retailer charges it.</p>
      <div className="grid grid-cols-3 gap-1.5 mb-2.5">
        {BRUSHES.map((p) => (
          <button key={p} type="button" onClick={() => setBrush(p)}
            className={cn('rounded-xl border p-2 text-left transition-colors', brush === p ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'bg-muted/40 hover:bg-muted')}>
            <span className="flex items-center gap-1.5 text-xs font-semibold"><i className={cn('inline-block w-2.5 h-2.5 rounded-full', PERIOD_META[p].cls)} />{PERIOD_META[p].label}</span>
            <span className="block text-[11px] text-muted-foreground leading-snug mt-0.5">{hoursText(hours, p)}</span>
            <span className="block text-[10px] text-muted-foreground tnum">{hours.filter((x) => x === p).length}h</span>
          </button>
        ))}
      </div>
      <div className="relative">
        <div ref={bar} className="flex h-10 rounded-lg overflow-hidden ring-1 ring-border touch-none select-none cursor-pointer"
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); markAt(e.clientX); }}
          onPointerMove={(e) => { if (dragging.current) markAt(e.clientX); }}
          onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}>
          {hours.map((p, h) => (
            <button key={h} type="button" title={`${label(h)}–${label((h + 1) % 24)}: ${PERIOD_META[p].label}`} aria-label={`${label(h)} to ${label((h + 1) % 24)}: ${PERIOD_META[p].label}. Press to mark as ${PERIOD_META[brush].label}`}
              onClick={() => mark(h)}
              className={cn('flex-1 transition hover:brightness-110', PERIOD_META[p].cls, h > 0 && hours[h - 1] === p && 'border-l border-white/25')} />
          ))}
        </div>
        {window && <div className="absolute -bottom-1 h-1 bg-sky-500 rounded pointer-events-none" style={{ left: `${(window.start / 24) * 100}%`, width: `${((window.end - window.start) / 24) * 100}%` }} />}
      </div>
      <div className="relative h-4 mt-1.5 text-[10px] text-muted-foreground tnum">
        {[0, 6, 12, 18, 24].map((h) => <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${(h / 24) * 100}%` }}>{label(h % 24)}</span>)}
      </div>
      {window && <p className="text-xs text-muted-foreground mt-1"><i className="inline-block w-2.5 h-1 rounded bg-sky-500 mr-1 align-middle" />Grid-charging window {label(window.start)}–{label(window.end)}</p>}
    </div>
  );
}

export default function TariffControls({ t, set }: { t: Tariff; set: (t: Tariff) => void }) {
  const up = (p: Partial<Tariff>) => set({ ...t, ...p });
  return (
    <div className="space-y-5">
      <Tabs value={t.mode} onValueChange={(v) => up({ mode: v as Tariff['mode'] })}>
        <TabsList className="grid grid-cols-2 w-full">
          <TabsTrigger value="flat">Flat rate</TabsTrigger>
          <TabsTrigger value="tou">Time of use</TabsTrigger>
        </TabsList>
      </Tabs>
      {t.mode === 'flat' ? (
        <Rate label="Grid electricity" min={PRICE_MIN} max={PRICE_MAX} value={t.flat} onChange={(v) => up({ flat: v })} />
      ) : (
        <div className="space-y-4">
          <Rate label="Peak" min={PRICE_MIN} max={PRICE_MAX} value={t.peak} onChange={(v) => up({ peak: v })} />
          <Rate label="Shoulder" min={PRICE_MIN} max={PRICE_MAX} value={t.shoulder} onChange={(v) => up({ shoulder: v })} />
          <Rate label="Off-peak" min={PRICE_MIN} max={PRICE_MAX} value={t.offpeak} onChange={(v) => up({ offpeak: v })} />
          <HourGrid hours={t.hours} onChange={(hours) => up({ hours })} window={t.gridChargeRate !== undefined ? windowOf(t) : undefined} />
        </div>
      )}
      <FeedIn t={t} up={up} />
      <Rate label="Daily supply" unit="c/day" value={t.supply} onChange={(v) => up({ supply: v })} />
    </div>
  );
}
