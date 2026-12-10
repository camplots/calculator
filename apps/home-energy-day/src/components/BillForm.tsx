import { Calendar } from '@project/components/ui/calendar';
import { createContext, useContext, useState } from 'react';
import { ReceiptText, SunMedium, CalendarDays, Clock, Info, FileUp, CheckCircle2, Flame, HelpCircle, MessageCircle } from 'lucide-react';
import { Input } from '@project/components/ui/input';
import { Button } from '@project/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { cn } from '@project/components/lib/utils';
import { Bill, BillSection, PATTERNS, SOLAR_CHAT_KW, SOLAR_SIZES, billLines, daysBetween, feedInCredit, pvFromExports, rangeFor, seasonOfPeriod, useKeys } from '../lib/bill';
import { MAX_PV_BATT, PERIOD_META, SEASONS, SeasonKey, Tariff } from '../lib/sim';
import { FeedIn, HourGrid, PRICE_MAX, Rate } from './TariffControls';
import { NumberBox, StepperField } from './NumberField';
import { UploadResult } from './BillUpload';
import ThreePhase from './ThreePhase';

const has = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const money = (v: number) => (Number.isFinite(v) ? `$${v.toFixed(2)}` : '—');

/** On a phone each part has its own page heading, so the card doesn't repeat its title. */
const OnePartScreen = createContext(false);

function Block({ icon: Icon, title, note, tone = 'chart-1', children }: { icon: typeof Clock; title: string; note?: string; tone?: string; children: React.ReactNode }) {
  const onePart = useContext(OnePartScreen);
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-card p-3.5 sm:p-4 lg:p-5 shadow-[var(--shadow-soft)]">
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: `hsl(var(--${tone}))` }} />
      {!onePart && <div className="flex items-start gap-3 mb-3 sm:mb-4">
        <span className="grid place-items-center w-10 h-10 rounded-xl shrink-0" style={{ background: `hsl(var(--${tone}) / 0.18)`, color: `hsl(var(--${tone}-ink, var(--foreground)))` }}><Icon className="w-5 h-5" /></span>
        <div><h3 className="font-serif text-lg font-bold leading-tight">{title}</h3>{note && <p className="text-xs text-muted-foreground mt-0.5">{note}</p>}</div>
      </div>}
      {onePart && <div className="h-1" />}
      {children}
    </div>
  );
}

function PerDay({ kWh, cost, label = 'Per day' }: { kWh: number; cost?: number; label?: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-[hsl(var(--chart-1)/0.2)] border border-[hsl(var(--chart-1)/0.5)] px-3 py-2">
      <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
      <span className="ml-auto font-serif text-lg font-bold tnum">{has(kWh) ? `${kWh.toFixed(1)} kWh` : '—'}</span>
      {cost !== undefined && has(cost) && <span className="text-sm font-semibold tnum opacity-80">· ${cost.toFixed(2)}</span>}
    </div>
  );
}

// ---------- "Where do I find this?": a sample bill with the line(s) to copy highlighted ----------

type BillLine = 'period' | 'supply' | 'usage' | 'controlled' | 'feedin';
const SAMPLE: { key: BillLine; label: string; qty: string; rate: string; amount: string }[] = [
  { key: 'usage', label: 'Peak usage', qty: '640 kWh', rate: '45.00 c/kWh', amount: '$288.00' },
  { key: 'usage', label: 'Shoulder usage', qty: '760 kWh', rate: '30.00 c/kWh', amount: '$228.00' },
  { key: 'usage', label: 'Off-peak usage', qty: '420 kWh', rate: '22.00 c/kWh', amount: '$92.40' },
  { key: 'supply', label: 'Daily supply charge', qty: '92 days', rate: '133.00 c/day', amount: '$122.36' },
  { key: 'controlled', label: 'Controlled load (Tariff 31)', qty: '550 kWh', rate: '25.00 c/kWh', amount: '$137.50' },
  { key: 'feedin', label: 'Solar feed-in credit', qty: '310 kWh', rate: '5.00 c/kWh', amount: '−$15.50' },
];
const WHERE_TEXT: Record<BillLine, string> = {
  period: 'The dates are near the top of the bill, usually as “Billing period” or “Supply period”.',
  supply: 'Use the price per day, not the total for the period.',
  usage: 'Each time bracket has its own line: copy the kWh and the price. A single-rate bill has one usage line.',
  controlled: 'Often labelled “Controlled load”, “Off-peak 2”, CL1/CL2 or Tariff 31/33, with its own daily supply charge.',
  feedin: 'Shown as a credit: copy the kWh (exported) and the rate.',
};

function WhereToFind({ line }: { line: BillLine }) {
  return (
    <details className="group mt-3 rounded-xl border border-dashed bg-muted/30 px-3 py-2 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-[#13204b]"><HelpCircle className="w-4 h-4" />Where do I find this on my bill?</summary>
      <p className="mt-2 text-xs text-muted-foreground">{WHERE_TEXT[line]}</p>
      <div className="mt-2 overflow-hidden rounded-lg border-2 border-[#13204b] bg-white text-[11px] sm:text-xs" aria-hidden="true">
        <div className={cn('flex justify-between gap-2 border-b px-2.5 py-1.5', line === 'period' && 'bg-[#ffc93c]/60 font-bold')}>
          <span>Billing period</span><span className="tnum">1 Jul 2026 – 30 Sep 2026 (92 days)</span>
        </div>
        {SAMPLE.map((r) => (
          <div key={r.label} className={cn('grid grid-cols-[1fr_auto_auto] gap-x-2 px-2.5 py-1 border-b last:border-0 tnum', r.key === line && 'bg-[#ffc93c]/60 font-bold')}>
            <span className="truncate">{r.label}</span><span>{r.qty} × {r.rate}</span><span className="text-right w-14">{r.amount}</span>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground">An example bill. Your retailer’s layout may look different.</p>
    </details>
  );
}

// ---------- the solar question ----------

function House({ panels, unsure }: { panels?: boolean; unsure?: boolean }) {
  return (
    <svg viewBox="0 0 120 90" className="w-full h-auto" aria-hidden="true">
      <circle cx="100" cy="16" r="9" fill="#ffc93c" stroke="#13204b" strokeWidth="2" />
      <rect x="22" y="44" width="70" height="38" rx="2" fill="#fff7e1" stroke="#13204b" strokeWidth="2.5" />
      <polygon points="14,46 57,14 100,46" fill="#ffd1e0" stroke="#13204b" strokeWidth="2.5" strokeLinejoin="round" />
      {panels && [0, 1, 2].map((i) => [0, 1].map((j) => (
        <polygon key={`${i}-${j}`} transform={`translate(${i * 9.5 + j * 6.2}, ${-j * 6.6 - i * 0})`}
          points="44,40 52,40 57.5,34 49.5,34" fill="#13204b" stroke="#c9e8ff" strokeWidth="0.8" />
      )))}
      <rect x="49" y="60" width="16" height="22" fill="#13204b" />
      <rect x="28" y="54" width="13" height="11" fill="#c9e8ff" stroke="#13204b" strokeWidth="2" />
      <rect x="72" y="54" width="13" height="11" fill="#c9e8ff" stroke="#13204b" strokeWidth="2" />
      {unsure && <text x="57" y="40" textAnchor="middle" fontSize="20" fontWeight="800" fill="#13204b">?</text>}
    </svg>
  );
}

function SolarQuestion({ b, up }: { b: Bill; up: (p: Partial<Bill>) => void }) {
  const [unsure, setUnsure] = useState(false);
  // an uploaded bill that shows solar exports has already answered this
  if (b.solarFromBill === 'found' && b.hasSolar) {
    return (
      <div className="rounded-2xl border-[3px] border-emerald-600/50 bg-emerald-500/10 p-4 flex gap-3 items-start">
        <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
        <div className="text-sm">
          <p className="font-bold">We found solar exports on your bill, so you have solar panels.</p>
          <p className="mt-0.5 text-muted-foreground">Just tell us how big your system is below.</p>
          <button type="button" className="mt-1.5 text-xs font-semibold underline" onClick={() => up({ hasSolar: false, existingPv: 0, exported: 0, pvSizeEstimated: false })}>That’s not right, I don’t have solar</button>
        </div>
      </div>
    );
  }
  const card = (on: boolean) => cn('rounded-2xl border-[3px] border-[#13204b] bg-white p-2.5 sm:p-3 text-center transition-colors touch-manipulation select-none [-webkit-tap-highlight-color:transparent] [&_*]:pointer-events-none', on ? 'bg-[#ffc93c] shadow-[4px_4px_0_#13204b]' : '[@media(hover:hover)]:hover:bg-[#fff7d1]');
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-card p-3.5 sm:p-5 shadow-[var(--shadow-soft)]" role="group" aria-label="Do you have solar panels?" {...(b.hasSolar == null ? { 'data-needs-answer': '' } : {})}>
      <p className="font-serif text-xl sm:text-2xl font-bold text-[#13204b]">{b.solarFromBill === 'none' ? 'Your bill shows no solar exports. Do you have solar panels?' : 'Do you have solar panels on your roof?'}</p>
      {b.solarFromBill === 'none' && <p className="text-xs text-muted-foreground mt-1">Some homes use every bit of their solar and export nothing, so it’s worth checking.</p>}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-3">
        <button type="button" aria-pressed={b.hasSolar === true} className={card(b.hasSolar === true)} onClick={() => { setUnsure(false); up({ hasSolar: true }); }}>
          <House panels /><span className="block mt-1 text-sm font-extrabold text-[#13204b]">Yes</span>
        </button>
        <button type="button" aria-pressed={b.hasSolar === false} className={card(b.hasSolar === false)} onClick={() => { setUnsure(false); up({ hasSolar: false, existingPv: 0, exported: 0, pvSizeEstimated: false }); }}>
          <House /><span className="block mt-1 text-sm font-extrabold text-[#13204b]">No</span>
        </button>
        <button type="button" aria-pressed={unsure && b.hasSolar == null} className={card(unsure && b.hasSolar == null)} onClick={() => { setUnsure(true); up({ hasSolar: null }); }}>
          <House unsure /><span className="block mt-1 text-sm font-extrabold text-[#13204b]">Not sure</span>
        </button>
      </div>
      {unsure && b.hasSolar == null && (
        <div className="mt-3 rounded-xl bg-[#fff7d1] p-3 text-sm">
          <p className="font-semibold">Two quick ways to tell:</p>
          <ul className="list-disc pl-5 mt-1 space-y-0.5 text-[13px]">
            <li>Your bill has a <b>solar feed-in</b> or <b>solar credit</b> line (see the example below).</li>
            <li>There are dark glass panels on your roof, and an inverter (a box with a small screen) on a wall, often near the switchboard.</li>
          </ul>
          <p className="mt-1.5 text-[13px]">Then tap Yes or No above.</p>
          <WhereToFind line="feedin" />
        </div>
      )}
    </div>
  );
}

// ---------- the parts of the form ----------

function PeriodBlock({ b, up, upT }: { b: Bill; up: (p: Partial<Bill>) => void; upT: (p: Partial<Tariff>) => void }) {
  const [byDays, setByDays] = useState(!b.startDate && has(b.days));
  const setDates = (startDate: string | null, endDate: string | null) => {
    const d = startDate && endDate ? daysBetween(startDate, endDate) : null;
    up({ startDate, endDate, ...(d ? { days: d, season: seasonOfPeriod(startDate!, d) ?? b.season } : { days: NaN }) });
  };
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = (v?: string | null) => (v ? new Date(`${v}T00:00:00`) : undefined);
  // one calendar for both dates: the first tap sets the start, the next tap sets the end (a tap before the start restarts the range)
  const pick = (d?: Date) => {
    if (!d) return;
    const start = b.startDate, end = b.endDate;
    if (!start || end || iso(d) <= start) setDates(iso(d), null);
    else setDates(start, iso(d));
  };
  const days = has(b.days) ? b.days : null;
  const season = SEASONS.find((s) => s.key === b.season)!.label;
  return (
    <Block icon={CalendarDays} tone="chart-5" title="Billing period" note="Copy these from your most recent bill.">
      {!byDays ? (
        <div>
          <div className="mx-auto grid max-w-md grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-sm">
            <div className={cn('min-h-[3.5rem] rounded-xl border-2 px-2 py-2', !b.startDate ? 'border-[#13204b] bg-[#fff7d1]' : 'border-border')}><span className="block text-xs font-semibold text-muted-foreground">From</span><b className="tnum">{b.startDate ? parse(b.startDate)!.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Tap a date'}</b></div>
            <span aria-hidden className="text-lg font-bold text-[#13204b]/50">→</span>
            <div className={cn('min-h-[3.5rem] rounded-xl border-2 px-2 py-2', b.startDate && !b.endDate ? 'border-[#13204b] bg-[#fff7d1]' : 'border-border')}><span className="block text-xs font-semibold text-muted-foreground">To</span><b className="tnum">{b.endDate ? parse(b.endDate)!.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : b.startDate ? 'Tap end date' : '—'}</b></div>
          </div>
          <div className="mx-auto mt-3 flex max-w-md justify-center rounded-xl border bg-white">
            <Calendar mode="range" weekStartsOn={1} defaultMonth={parse(b.startDate) ?? new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1)}
              selected={{ from: parse(b.startDate), to: parse(b.endDate) }} onDayClick={pick} />
          </div>
          {b.startDate && b.endDate && !days && <p className="mt-2 text-xs font-semibold text-destructive">The end date needs to be after the start date.</p>}
          {days && b.startDate && <p className="mx-auto mt-2 flex w-fit rounded-full bg-[hsl(var(--chart-5)/0.15)] px-3 py-1 text-xs font-bold tnum">{days} days · mostly {season.toLowerCase()}</p>}
          <button type="button" className="mt-2 block text-xs font-semibold underline text-muted-foreground" onClick={() => setByDays(true)}>I don’t have the dates: enter the number of days instead</button>
        </div>
      ) : (
        <div className="space-y-3">
          <StepperField label="Days on bill" unit="days" step={1} min={1} max={400} value={b.days} onChange={(v) => up({ days: has(v) ? Math.max(1, Math.round(v)) : NaN, startDate: null, endDate: null })} />
          <div>
            <p className="text-sm font-semibold mb-1.5">Season it mostly covers</p>
            <Tabs value={b.season} onValueChange={(v) => up({ season: v as SeasonKey })}>
              <TabsList className="grid grid-cols-4 w-full">{SEASONS.map((s) => <TabsTrigger key={s.key} value={s.key} className="text-xs sm:text-sm">{s.label}</TabsTrigger>)}</TabsList>
            </Tabs>
          </div>
          <button type="button" className="block text-xs font-semibold underline text-muted-foreground" onClick={() => { setByDays(false); up({ days: NaN }); }}>Enter the bill dates instead</button>
        </div>
      )}
      <WhereToFind line="period" />
    </Block>
  );
}

function UsageBlock({ b, up, upT }: { b: Bill; up: (p: Partial<Bill>) => void; upT: (p: Partial<Tariff>) => void }) {
  const days = has(b.days) && b.days > 0 ? b.days : null;
  const R = rangeFor(days ?? 91);
  const period = days ? (days === 1 ? 'a single day' : `${days} days`) : 'your billing period';
  return (
    <Block icon={Clock} tone="chart-1" title="Usage by time bracket" note={`Copy the usage total and the price from each line on your bill: the totals for ${period}.`}>
      <Tabs value={b.tariff.mode} onValueChange={(v) => upT({ mode: v as Tariff['mode'] })} className="mb-4">
        <TabsList className="grid grid-cols-2 w-full">
          <TabsTrigger value="tou">Time of use</TabsTrigger>
          <TabsTrigger value="flat">Single rate</TabsTrigger>
        </TabsList>
      </Tabs>
      {b.tariff.mode === 'tou' && <div className="mb-4 space-y-2"><HourGrid hours={b.tariff.hours} onChange={(hours) => upT({ hours })} />
        {b.tariff.hours.includes('shoulder') ? <Button type="button" size="sm" variant="outline" onClick={() => upT({ hours: b.tariff.hours.map((period) => period === 'shoulder' ? 'offpeak' : period) })}>No shoulder on my bill — move those hours to off-peak</Button>
          : <p className="text-xs text-muted-foreground">No shoulder period: those hours are now counted as off-peak. The clock still covers all 24 hours.</p>}
      </div>}
      {b.tariff.mode === 'flat' && (
        <div className="mb-4">
          <p className="text-sm font-semibold mb-2">When does your household mostly use power?</p>
          <div className="grid sm:grid-cols-3 gap-2">
            {PATTERNS.map((p) => (
              <button key={p.key} type="button" onClick={() => up({ pattern: p.key })} aria-pressed={(b.pattern ?? 'balanced') === p.key}
                className={cn('relative rounded-xl border-2 p-3 text-left transition-all', (b.pattern ?? 'balanced') === p.key ? 'border-[#13204b] bg-[#ffc93c] text-[#13204b] shadow-[3px_3px_0_#13204b]' : 'border-transparent bg-muted/40 hover:bg-muted')}>
                {(b.pattern ?? 'balanced') === p.key && <span className="absolute top-2 right-2 grid place-items-center w-5 h-5 rounded-full bg-[#13204b] text-white text-[11px] font-bold">✓</span>}
                <p className="text-sm font-semibold leading-tight pr-6">{p.label}</p>
                <p className={cn('text-[11px] mt-1', (b.pattern ?? 'balanced') === p.key ? 'text-[#13204b]/80' : 'text-muted-foreground')}>{p.note}</p>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">A single-rate bill doesn’t show when power is used, so we build a gentle, conservative daily pattern from your answer.</p>
        </div>
      )}
      <div className="rounded-xl border bg-muted/35 p-2.5 sm:p-3">
        <div className="grid grid-cols-[4.5rem_1fr_1fr] sm:grid-cols-[7rem_1fr_1fr] gap-2 px-0.5 pb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
          <span />
          <span className="text-center">Usage (kWh)</span>
          <span className="text-center">Price (c/kWh)</span>
        </div>
        <div className="divide-y">
          {useKeys(b.tariff).map((k) => {
            const usageMax = k === 'flat' ? R.flat : R.tou;
            const perDay = days && has(b.use[k]) ? b.use[k] / days : NaN;
            return (
              <div key={k} className="grid grid-cols-[4.5rem_1fr_1fr] sm:grid-cols-[7rem_1fr_1fr] items-center gap-2 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-foreground leading-tight">
                    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', PERIOD_META[k].cls)} /><span className="truncate">{PERIOD_META[k].label}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] tabular-nums text-muted-foreground leading-tight">{has(perDay) ? <>{perDay.toFixed(1)} kWh/day{has(b.tariff[k]) && <><br />${(perDay * b.tariff[k] / 100).toFixed(2)}/day</>}</> : ' '}</p>
                </div>
                <NumberBox blank placeholder="kWh" value={b.use[k]} unit="kWh" max={usageMax} className="w-full" onChange={(v) => up({ use: { ...b.use, [k]: has(v) ? Math.min(v, usageMax) : v } })} />
                <NumberBox blank placeholder="Price" value={b.tariff[k]} unit="c/kWh" max={PRICE_MAX * 4} className="w-full" onChange={(v) => upT({ [k]: v } as Partial<Tariff>)} />
                {k === 'flat' && (
                  <div className="col-span-3 rounded-lg border-2 border-[#13204b] bg-[#ffc93c]/60 px-3 py-2 text-center text-[#13204b]">
                    {has(perDay)
                      ? <><p className="text-[10px] font-bold uppercase tracking-wide opacity-75">That’s about</p><p className="font-display text-xl leading-tight tabular-nums">{perDay.toFixed(1)} kWh per day</p><p className="text-[11px] opacity-80">over {period}. Enter the total for the whole bill, not a daily figure.</p></>
                      : <p className="text-xs font-semibold">Enter the total kWh for {period}, not a daily figure. We’ll show the daily equivalent here.</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-1 px-0.5 text-[10px] text-muted-foreground">Enter the totals shown on your bill; we work out the daily figures.</p>
      </div>
      <WhereToFind line="usage" />
      <div className="mt-4 rounded-xl border-2 border-[#13204b]/15 bg-[hsl(var(--chart-5)/0.08)] p-3 text-center [&_div.flex]:mx-auto [&_summary]:justify-center">
        <Rate boxes label="Daily supply charge (cents per day)" unit="c/day" value={b.tariff.supply} onChange={(supply) => upT({ supply })} />
        <WhereToFind line="supply" />
      </div>
    </Block>
  );
}

function ControlledBlock({ b, up }: { b: Bill; up: (p: Partial<Bill>) => void }) {
  const days = has(b.days) && b.days > 0 ? b.days : null;
  const period = days ? `${days} days` : 'the billing period';
  const sum = billLines(b);
  return (
    <Block icon={Flame} tone="chart-3" title="Controlled load" note="Only if your bill has one. Usually hot water on its own circuit, on a cheaper rate.">
      <p className="text-sm font-semibold mb-2">Does your bill list a separate controlled-load charge?</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Does your bill have a controlled load?">
        <Button size="sm" className="w-full min-h-11 whitespace-normal" variant={b.controlled ? 'default' : 'outline'} aria-pressed={!!b.controlled} onClick={() => up({ controlled: b.controlled ?? { kWh: NaN, rate: NaN, supply: NaN } })}>Yes, it has one</Button>
        <Button size="sm" className="w-full min-h-11" variant={!b.controlled ? 'default' : 'outline'} aria-pressed={!b.controlled} onClick={() => up({ controlled: null })}>No controlled load</Button>
      </div>
      {b.controlled && (
        <div className="mt-4 space-y-3">
          <div className="grid sm:grid-cols-3 gap-x-4 gap-y-3">
            <StepperField label={`Usage over ${period}`} unit="kWh" step={10} max={Math.max(100, 40 * (days ?? 91))} value={b.controlled.kWh} onChange={(kWh) => up({ controlled: { ...b.controlled!, kWh } })} />
            <Rate boxes label="Price" unit="c/kWh" value={b.controlled.rate} onChange={(rate) => up({ controlled: { ...b.controlled!, rate } })} />
            <Rate boxes label="Its own supply charge" unit="c/day" value={b.controlled.supply} onChange={(supply) => up({ controlled: { ...b.controlled!, supply } })} />
          </div>
          <PerDay kWh={days && has(b.controlled.kWh) ? b.controlled.kWh / days : NaN} cost={sum.controlled?.cost && days ? sum.controlled.cost / days : undefined} />
          <p className="flex gap-2 rounded-xl bg-[hsl(var(--chart-3)/0.12)] px-3 py-2.5 text-xs sm:text-sm">
            <Info className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Later we’ll show whether putting it on a daytime timer to use your solar would help.</span>
          </p>
        </div>
      )}
      <WhereToFind line="controlled" />
    </Block>
  );
}

function SolarSummary({ b }: { b: Bill }) {
  if (!has(b.days) || !has(b.existingPv) || b.existingPv <= 0 || !has(b.exported)) return null;
  const sun = SEASONS.find((s) => s.key === b.season)!.sun;
  const made = b.existingPv * sun;
  const exp = b.exported / Math.max(1, b.days);
  const used = Math.max(0, made - exp);
  const over = exp > made * 1.05;
  return (
    <div className={cn('mt-3 rounded-xl p-3 text-sm', over ? 'bg-destructive/10 text-destructive' : 'bg-amber-500/10')}>
      {over
        ? <p className="font-semibold">A {b.existingPv} kW system makes about {made.toFixed(1)} kWh a day in {b.season}, less than the {exp.toFixed(1)} kWh a day on your bill. Is your system bigger?</p>
        : <>
          <div className="grid grid-cols-3 gap-2 text-center tnum">
            <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Produced</p><p className="font-bold">{made.toFixed(1)} kWh/day</p></div>
            <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Exported</p><p className="font-bold">{exp.toFixed(1)} kWh/day</p></div>
            <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Used at home</p><p className="font-bold">{used.toFixed(1)} kWh/day</p></div>
          </div>
          <p className="text-xs mt-2">The {used.toFixed(1)} kWh a day you don’t export is assumed to be used in your home as it’s made.</p>
        </>}
    </div>
  );
}

function SystemBlock({ b, up, upT }: { b: Bill; up: (p: Partial<Bill>) => void; upT: (p: Partial<Tariff>) => void }) {
  const days = has(b.days) && b.days > 0 ? b.days : null;
  const R = rangeFor(days ?? 91);
  const [mode, setMode] = useState<'chips' | 'other' | 'unknown'>(b.pvSizeEstimated ? 'unknown' : has(b.existingPv) && b.existingPv > 0 && !SOLAR_SIZES.includes(b.existingPv) ? 'other' : 'chips');
  const estimate = pvFromExports(b);
  const chooseUnknown = () => {
    setMode('unknown');
    up(estimate ? { existingPv: estimate, pvSizeEstimated: true } : { existingPv: NaN, pvSizeEstimated: true });
  };
  // keep the estimate in step with the exports while "I don't know" is chosen
  const syncEstimate = (p: Partial<Bill>) => {
    const next = { ...b, ...p };
    if (mode === 'unknown') { const e = pvFromExports(next); up({ ...p, existingPv: e ?? NaN, pvSizeEstimated: true }); } else up(p);
  };
  const chip = (on: boolean) => cn('h-11 rounded-xl border-2 border-[#13204b] text-sm font-extrabold tnum transition', on ? 'bg-[#ffc93c] shadow-[3px_3px_0_#13204b]' : 'bg-white hover:bg-[#fff7d1]');
  return (
    <Block icon={SunMedium} tone="chart-2" title="Your solar system" note="The size and your exports tell us how much of your solar you already use at home.">
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
        <div className="space-y-2">
          <StepperField label={days ? `Solar exported over ${days} days` : 'Solar exported'} unit="kWh" step={10} max={R.export} value={b.exported}
            onChange={(v) => syncEstimate({ exported: has(v) ? Math.min(v, R.export) : v })} />
          <PerDay kWh={days && has(b.exported) ? b.exported / days : NaN} cost={days && has(b.exported) && has(b.tariff.feedIn) ? feedInCredit(b.tariff, b.exported / days) : undefined} label="Exported per day" />
        </div>
        <FeedIn boxes t={b.tariff} up={upT} />
      </div>
      <WhereToFind line="feedin" />

      <div className="mt-5" role="group" aria-label="How big is your solar system?" {...(!has(b.existingPv) || b.existingPv <= 0 ? { 'data-needs-answer': '' } : {})}>
        <p className="text-sm font-semibold">How big is your solar system?</p>
        <p className="text-xs text-muted-foreground">The panel size in kW. It’s often on your installation paperwork or quote.</p>
        <div className="mt-2 grid grid-cols-3 sm:grid-cols-6 gap-2">
          {SOLAR_SIZES.map((kw) => (
            <button key={kw} type="button" aria-pressed={mode === 'chips' && b.existingPv === kw} className={chip(mode === 'chips' && b.existingPv === kw)}
              onClick={() => { setMode('chips'); up({ existingPv: kw, pvSizeEstimated: false }); }}>{kw} kW</button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={mode === 'other'} className={chip(mode === 'other')} onClick={() => { setMode('other'); up({ existingPv: NaN, pvSizeEstimated: false }); }}>Other size</button>
          <button type="button" aria-pressed={mode === 'unknown'} className={chip(mode === 'unknown')} onClick={chooseUnknown}>I don’t know</button>
        </div>
        {mode === 'other' && (
          <div className="mt-3"><StepperField label="System size" unit="kW" step={0.1} min={0.5} max={MAX_PV_BATT} value={b.existingPv} placeholder="e.g. 7.4" onChange={(v) => up({ existingPv: has(v) ? Math.min(v, MAX_PV_BATT) : v, pvSizeEstimated: false })} /></div>
        )}
        {mode === 'unknown' && (
          <p className="mt-3 rounded-xl bg-[#fff7d1] p-3 text-sm">
            {estimate
              ? <>We’ve used <b>{estimate} kW</b>: the smallest common system size that could make the exports on your bill in {b.season}. Your real system may be bigger. We’ll confirm it in your 15-min chat.</>
              : <>Enter your exports above and we’ll estimate your system size from them. If your bill shows no exports, pick the closest size instead.</>}
          </p>
        )}
        {has(b.existingPv) && b.existingPv >= SOLAR_CHAT_KW && (
          <p className="mt-3 flex gap-2 rounded-xl bg-[hsl(var(--chart-2)/0.12)] p-3 text-sm"><MessageCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Your system is already {SOLAR_CHAT_KW} kW or more, the most solar the calculator models. We’ll still look at batteries for you; adding more panels is something to talk through in your 15-min chat.</span></p>
        )}
        <SolarSummary b={b} />
      </div>
    </Block>
  );
}

/** Says where the figures came from, and lets the visitor go back and upload a bill instead. */
function SourceBanner({ source, onUploadAgain }: { source: UploadResult | null; onUploadAgain: () => void }) {
  return (
    <div className={cn('rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3',
      source?.read ? 'border-emerald-500/40 bg-emerald-500/10' : source ? 'border-amber-500/40 bg-amber-500/10' : 'bg-muted/50')}>
      {source?.read ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <Info className="w-5 h-5 shrink-0" />}
      <p className="text-sm flex-1">
        {source
          ? <><b>{source.fileName}</b> — {source.message}{source.read ? ' Check each figure against your bill and adjust anything that looks off.' : ''}</>
          : 'Entering your figures manually — copy them straight from your most recent bill.'}
      </p>
      <Button size="sm" variant="outline" onClick={onUploadAgain} className="shrink-0"><FileUp className="w-4 h-4 mr-1.5" />{source ? 'Upload a different bill' : 'Upload a bill instead'}</Button>
    </div>
  );
}

/** The running total of the bill, to check against the real one. */
function BillSummary({ b, up }: { b: Bill; up: (p: Partial<Bill>) => void }) {
  const sum = billLines(b);
  const days = has(b.days) && b.days > 0 ? b.days : null;
  const total = sum.total;
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(b.invoiceTotal ? 'no' : null);
  return (
    <aside className="lg:sticky lg:top-24 rounded-2xl p-5 bg-primary text-primary-foreground shadow-[var(--shadow-soft)] space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"><ReceiptText className="w-4 h-4" />Your bill{days ? ` · ${days} days` : ''}</div>
      {Number.isFinite(total) && days ? <>
        <div className="text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wide">Total for {days} days</p>
          <p className="font-bold text-4xl tnum">{money(total)}</p>
          <p className="text-sm opacity-90 tnum mt-1">{Math.round(sum.kWh + (sum.controlled?.kWh ?? 0)).toLocaleString()} kWh used{sum.credit > 0 && has(b.exported) ? ` · ${Math.round(b.exported).toLocaleString()} kWh exported` : ''}</p>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center tnum">
          {([['Per quarter', (total / days) * 91], ['Per month', (total / days) * 30.42], ['Per day', total / days]] as [string, number][]).map(([k, v]) => (
            <div key={k} className="rounded-lg bg-primary-foreground/10 px-1.5 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide">{k}</p><p className="font-bold text-base">${v.toFixed(2)}</p></div>
          ))}
        </div>
        <p className="font-semibold text-center pt-1">Does this match your bill?</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" aria-pressed={answer === 'yes'} className={cn('border-2 border-[#13204b] bg-[#6fe0b0] text-[#13204b] font-extrabold hover:bg-[#6fe0b0] hover:brightness-105', answer === 'yes' ? 'ring-2 ring-primary-foreground ring-offset-2 ring-offset-primary' : 'animate-pulse shadow-[0_0_0_5px_rgba(111,224,176,0.55)] hover:animate-none')} onClick={() => { setAnswer('yes'); up({ invoiceChoice: 'replicated' }); }}><CheckCircle2 className="w-4 h-4 mr-1.5" />Yes, looks right</Button>
          <Button size="sm" variant="outline" className="bg-transparent text-primary-foreground border-primary-foreground/40 data-[on=true]:bg-primary-foreground data-[on=true]:text-primary" data-on={answer === 'no'} onClick={() => { setAnswer('no'); up({ invoiceChoice: undefined }); }}>No, let me check</Button>
        </div>
        {answer === 'yes' && <p className="text-xs text-center opacity-80">✓ Great — continue to build your energy profile.</p>}
      </> : <p className="text-xs opacity-70">The totals appear once every figure is in.</p>}
      {answer === 'no' && <>
      <table className="w-full text-sm tnum">
        <tbody>
          {sum.lines.map((l) => (
            <tr key={l.key}><td className="py-1">{PERIOD_META[l.key].label} <span className="opacity-60">{has(l.kWh) ? `${Math.round(l.kWh)} kWh` : '— kWh'} × {has(l.rate) ? `${l.rate}c` : '—'}</span></td><td className="text-right">{money(l.cost)}</td></tr>
          ))}
          <tr><td className="py-1">Supply <span className="opacity-60">{days ?? '—'} d × {has(b.tariff.supply) ? `${b.tariff.supply}c` : '—'}</span></td><td className="text-right">{money(sum.supply)}</td></tr>
          {sum.controlled && <>
            <tr><td className="py-1">Controlled load</td><td className="text-right">{money(sum.controlled.energy)}</td></tr>
            <tr><td className="py-1">Controlled load supply</td><td className="text-right">{money(sum.controlled.supply)}</td></tr>
          </>}
          {sum.credit > 0 && <tr><td className="py-1">Solar credit</td><td className="text-right">−{money(sum.credit)}</td></tr>}
          <tr className="border-t border-primary-foreground/20 font-bold text-base"><td className="pt-2">Total</td><td className="pt-2 text-right">{money(total)}</td></tr>
        </tbody>
      </table>
      <p className="text-xs opacity-80">Check each line against your bill and go back to fix any figure, or enter your bill total below.</p>
      <label className="block text-xs opacity-80">
        Total on your bill (optional — to check it matches)
        <Input type="number" min={0} step="any" placeholder="e.g. 612.40" value={b.invoiceTotal ?? ''} onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => up({ invoiceTotal: e.target.value === '' ? null : Number(e.target.value) })}
          className="mt-1 bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground placeholder:text-primary-foreground/40" />
      </label>
      {Number.isFinite(total) && b.invoiceTotal !== null && b.invoiceTotal > 0 && (() => {
        const d = total - b.invoiceTotal; const pct = Math.abs(d) / b.invoiceTotal;
        if (pct < 0.03) return <p className="text-xs rounded-lg px-2.5 py-2 bg-emerald-500/20">✓ Consistent with your bill total (within 3%).</p>;
        // about 10% short: the bill most likely adds GST as a separate line, so the prices entered are before GST
        const ratio = b.invoiceTotal / total;
        if (ratio > 1.07 && ratio < 1.13) {
          const g = 1.1, t = b.tariff;
          const addGst = () => up({
            invoiceChoice: 'replicated',
            tariff: { ...t, flat: t.flat * g, peak: t.peak * g, shoulder: t.shoulder * g, offpeak: t.offpeak * g, supply: t.supply * g },
            ...(b.controlled ? { controlled: { ...b.controlled, rate: b.controlled.rate * g, supply: b.controlled.supply * g } } : {}),
          });
          return (
            <div className="text-xs rounded-lg px-2.5 py-2 bg-amber-500/25 space-y-2">
              <p>Your figures add up to ${total.toFixed(2)}, about 10% less than your bill total of ${b.invoiceTotal.toFixed(2)}. That usually means your bill adds GST as a separate line, so the prices you copied are before GST.</p>
              <Button size="sm" className="w-full bg-accent text-accent-foreground hover:bg-accent/90" onClick={addGst}>Add 10% GST to my prices</Button>
              <p className="opacity-80">Usage and supply prices go up by 10%. Feed-in credits don’t attract GST, so they stay as entered.</p>
            </div>
          );
        }
        const useInvoice = () => {
          const energy = b.invoiceTotal! - sum.supply - (sum.controlled?.cost ?? 0) + sum.credit;
          const f = sum.energy > 0 ? Math.max(0, energy) / sum.energy : 1;
          up({ invoiceChoice: 'invoice', use: { flat: b.use.flat * f, peak: b.use.peak * f, shoulder: b.use.shoulder * f, offpeak: b.use.offpeak * f } });
        };
        return (
          <div className="text-xs rounded-lg px-2.5 py-2 bg-amber-500/25 space-y-2">
            <p>The figures you entered add up to ${total.toFixed(2)}, which is ${Math.abs(d).toFixed(2)} ({Math.round(pct * 100)}%) {d > 0 ? 'more' : 'less'} than your bill total. This is often discounts, credits, controlled-load or demand charges. Which should we use?</p>
            <div className="flex flex-col gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => up({ invoiceChoice: 'replicated', invoiceTotal: null })}>Use the figures I entered (${total.toFixed(2)})</Button>
              <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={useInvoice}>Use my bill total (${b.invoiceTotal.toFixed(2)})</Button>
            </div>
            <p className="opacity-80">Using your bill total scales your usage evenly across each bracket so the costs match.</p>
          </div>
        );
      })()}
      {b.invoiceChoice === 'invoice' && b.invoiceTotal && Number.isFinite(total) && Math.abs(total - b.invoiceTotal) / b.invoiceTotal < 0.03 && <p className="text-xs opacity-80">Usage adjusted to match your bill total.</p>}
      </>}
    </aside>
  );
}

/** The screens of the bill form on a phone, one part at a time; the solar system part only appears for homes with solar. */
export type BillScreen = BillSection | 'check';
export const billScreens = (b: Bill): BillScreen[] => ['solar', 'period', 'usage', 'controlled', ...(b.hasSolar ? ['system' as const] : []), 'check'];
export const SCREEN_TITLES: Record<BillScreen, string> = { solar: 'Solar', period: 'Billing period', usage: 'Usage', controlled: 'Controlled load', system: 'Your solar', check: 'Check the total' };

/**
 * The bill form. On a phone (`screen` set) it shows one part at a time; on larger screens every part, with the running total beside them.
 * Solar comes first, because the answer decides whether the export and system questions are needed at all.
 */
export default function BillForm({ b, set, source, onUploadAgain, screen }: { b: Bill; set: React.Dispatch<React.SetStateAction<Bill>>; source: UploadResult | null; onUploadAgain: () => void; screen?: BillScreen }) {
  // functional updates so a late change from one field never overwrites an answer given since (e.g. the solar question)
  const up = (p: Partial<Bill>) => set((prev) => ({ ...prev, ...p }));
  const upT = (p: Partial<Tariff>) => set((prev) => ({ ...prev, tariff: { ...prev.tariff, ...p } }));
  const show = (s: BillScreen) => !screen || screen === s;
  const parts = (
    <div className="space-y-4">
      {show('solar') && <SourceBanner source={source} onUploadAgain={onUploadAgain} />}
      {show('solar') && <SolarQuestion b={b} up={up} />}
      {show('solar') && <ThreePhase value={b.threePhase ?? null} onChange={(v) => up({ threePhase: v })} />}
      {show('period') && <PeriodBlock b={b} up={up} upT={upT} />}
      {show('usage') && <UsageBlock b={b} up={up} upT={upT} />}
      {show('controlled') && <ControlledBlock b={b} up={up} />}
      {show('system') && b.hasSolar && <SystemBlock b={b} up={up} upT={upT} />}
      {screen === 'check' && <BillSummary b={b} up={up} />}
    </div>
  );
  if (screen) return <OnePartScreen.Provider value>{parts}</OnePartScreen.Provider>;
  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-4 items-start">
      {parts}
      <BillSummary b={b} up={up} />
    </div>
  );
}
