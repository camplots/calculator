import { ReceiptText, SunMedium, CalendarDays, Clock, Info, Equal, FileUp, CheckCircle2, Flame } from 'lucide-react';
import { Input } from '@project/components/ui/input';
import { Button } from '@project/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { cn } from '@project/components/lib/utils';
import { Bill, DEFAULT_CONTROLLED, PATTERNS, billLines, feedInCredit, rangeFor, useKeys } from '../lib/bill';
import { MAX_PV_BATT, PERIOD_META, SEASONS, SeasonKey, Tariff } from '../lib/sim';
import { FeedIn, HourGrid, PRICE_MAX, PRICE_MIN, Rate } from './TariffControls';
import SliderField, { NumberBox } from './NumberField';
import { UploadResult } from './BillUpload';

function Block({ icon: Icon, title, note, tone = 'chart-1', children }: { icon: typeof Clock; title: string; note?: string; tone?: string; children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-card p-3.5 sm:p-4 lg:p-5 shadow-[var(--shadow-soft)]">
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: `hsl(var(--${tone}))` }} />
      <div className="flex items-start gap-3 mb-3 sm:mb-4">
        <span className="grid place-items-center w-10 h-10 rounded-xl shrink-0" style={{ background: `hsl(var(--${tone}) / 0.18)`, color: `hsl(var(--${tone}-ink, var(--foreground)))` }}><Icon className="w-5 h-5" /></span>
        <div><h3 className="font-serif text-lg font-bold leading-tight">{title}</h3>{note && <p className="text-xs text-muted-foreground mt-0.5">{note}</p>}</div>
      </div>
      {children}
    </div>
  );
}

function PerDay({ kWh, cost, label = 'Per day' }: { kWh: number; cost?: number; label?: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-[hsl(var(--chart-1)/0.2)] border border-[hsl(var(--chart-1)/0.5)] px-3 py-2">
      <Equal className="w-4 h-4 shrink-0" />
      <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
      <span className="ml-auto font-serif text-lg font-bold tnum">{kWh.toFixed(1)} kWh</span>
      {cost !== undefined && <span className="text-sm font-semibold tnum opacity-80">· ${cost.toFixed(2)}</span>}
    </div>
  );
}

function CompactBillField({ label, value, unit, onChange, max }: { label: string; value: number; unit: string; onChange: (value: number) => void; max?: number }) {
  return (
    <label className="flex min-w-0 flex-col items-start gap-1">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <NumberBox value={value} unit={unit} max={max} onChange={onChange} className="w-full" />
    </label>
  );
}

function SolarSummary({ b }: { b: Bill }) {
  const days = Math.max(1, b.days);
  const sun = SEASONS.find((s) => s.key === b.season)!.sun;
  const made = b.existingPv * sun;
  const exp = b.exported / days;
  const used = Math.max(0, made - exp);
  if (b.existingPv <= 0 && b.exported <= 0) return null;
  const over = exp > made * 1.05;
  return (
    <div className={cn('mt-4 rounded-xl p-3 text-sm', over ? 'bg-destructive/10 text-destructive' : 'bg-amber-500/10')}>
      <div className="grid grid-cols-3 gap-2 text-center tnum">
        <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Produced</p><p className="font-bold">{made.toFixed(1)} kWh/day</p></div>
        <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Exported</p><p className="font-bold">{exp.toFixed(1)} kWh/day</p></div>
        <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Used at home</p><p className="font-bold">{used.toFixed(1)} kWh/day</p></div>
      </div>
      <p className="text-xs mt-2">{over
        ? `Exports of ${exp.toFixed(1)} kWh/day are more than a ${b.existingPv} kW system makes in ${b.season} (~${made.toFixed(1)} kWh/day). Check the solar size or export figure.`
        : `A ${b.existingPv} kW system makes about ${made.toFixed(1)} kWh/day in ${b.season}. You exported ${exp.toFixed(1)}, so the other ${used.toFixed(1)} kWh/day is assumed to be used in your home as it’s produced during the day.`}</p>
    </div>
  );
}

/** Says where the figures below came from, and lets the visitor go back and upload a bill instead. */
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

export default function BillForm({ b, set, source, onUploadAgain }: { b: Bill; set: (b: Bill) => void; source: UploadResult | null; onUploadAgain: () => void }) {
  const up = (p: Partial<Bill>) => set({ ...b, ...p });
  const upT = (p: Partial<Tariff>) => up({ tariff: { ...b.tariff, ...p } });
  const sum = billLines(b);
  const days = Math.max(1, b.days);
  const R = rangeFor(days);
  const period = days === 1 ? 'a single day' : `${days} days`;
  const setDays = (v: number) => {
    const d = Math.max(1, Math.round(v));
    const r = rangeFor(d);
    up({
      days: d,
      use: { flat: Math.min(b.use.flat, r.flat), peak: Math.min(b.use.peak, r.tou), shoulder: Math.min(b.use.shoulder, r.tou), offpeak: Math.min(b.use.offpeak, r.tou) },
      exported: Math.min(b.exported, r.export),
    });
  };
  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-4 items-start">
      <div className="space-y-4">
        <SourceBanner source={source} onUploadAgain={onUploadAgain} />
        <Block icon={CalendarDays} tone="chart-5" title="Billing period" note="Copy these straight from your most recent bill. Use prices including GST.">
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
            <SliderField label="Days on bill" unit="days" value={b.days} min={1} max={120} step={1} onChange={setDays} />
            <Rate label="Daily supply charge" unit="c/day" value={b.tariff.supply} onChange={(supply) => upT({ supply })} />
          </div>
          <p className="mt-3 flex gap-2 rounded-xl bg-[hsl(var(--chart-5)/0.12)] px-3 py-2.5 text-sm">
            <Info className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Every usage and export figure below is the <b>total for {period}</b>. Enter the amounts shown on your bill for this same period so the costs add up to what you actually paid.</span>
          </p>
          <div className="mt-4">
            <p className="text-xs font-semibold text-muted-foreground mb-1.5">Season it covers</p>
            <Tabs value={b.season} onValueChange={(v) => up({ season: v as SeasonKey })}>
              <TabsList className="grid grid-cols-4 w-full">{SEASONS.map((s) => <TabsTrigger key={s.key} value={s.key} className="text-xs sm:text-sm">{s.label}</TabsTrigger>)}</TabsList>
            </Tabs>
          </div>
        </Block>

        <Block icon={Clock} tone="chart-1" title="Usage by time bracket" note="Copy the usage total and unit rate from each line on your bill. We show the daily equivalent below.">
          <Tabs value={b.tariff.mode} onValueChange={(v) => upT({ mode: v as Tariff['mode'] })} className="mb-4">
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="tou">Time of use</TabsTrigger>
              <TabsTrigger value="flat">Single rate</TabsTrigger>
            </TabsList>
          </Tabs>
          {b.tariff.mode === 'tou' && <div className="mb-4"><HourGrid hours={b.tariff.hours} onChange={(hours) => upT({ hours })} /></div>}
          {b.tariff.mode === 'flat' && (
            <div className="mb-4">
              <p className="text-sm font-semibold mb-2">When does your household mostly use power?</p>
              <div className="grid sm:grid-cols-3 gap-2">
                {PATTERNS.map((p) => (
                  <button key={p.key} type="button" onClick={() => up({ pattern: p.key })}
                    className={cn('rounded-xl border p-3 text-left transition-colors', (b.pattern ?? 'balanced') === p.key ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'bg-muted/40 hover:bg-muted')}>
                    <p className="text-sm font-semibold leading-tight">{p.label}</p>
                    <p className="text-[11px] text-muted-foreground mt-1">{p.note}</p>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-2">A single-rate bill doesn’t show when power is used, so we build a gentle, conservative daily pattern from your answer.</p>
            </div>
          )}
          <div className="space-y-2">
            {useKeys(b.tariff).map((k) => {
              const usageMax = k === 'flat' ? R.flat : R.tou;
              return (
                <div key={k} className="rounded-xl border bg-muted/35 p-3 sm:p-4">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                    <span className={cn('h-3 w-3 shrink-0 rounded-full', PERIOD_META[k].cls)} />{PERIOD_META[k].label}
                    <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Bill total</span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <CompactBillField label="Usage on bill" unit="kWh" value={b.use[k]} max={usageMax} onChange={(v) => up({ use: { ...b.use, [k]: Math.min(v, usageMax) } })} />
                    <CompactBillField label="Price on bill" unit="c/kWh" value={b.tariff[k]} onChange={(v) => upT({ [k]: Math.min(PRICE_MAX, Math.max(PRICE_MIN, v)) } as Partial<Tariff>)} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-background px-3 py-2 text-xs">
                    <span className="font-bold uppercase tracking-wide text-muted-foreground">Daily equivalent</span>
                    <span className="font-semibold tabular-nums text-foreground">{(b.use[k] / days).toFixed(1)} kWh <span className="text-muted-foreground">·</span> ${((b.use[k] / days) * b.tariff[k] / 100).toFixed(2)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Block>

        <Block icon={Flame} tone="chart-3" title="Controlled load" note="Only if your bill has one. Usually hot water on its own circuit, on a cheaper rate.">
          <p className="text-sm font-semibold mb-2">Does your bill list a separate controlled-load charge?</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="Does your bill have a controlled load?">
            <Button size="sm" className="w-full min-h-11 whitespace-normal" variant={b.controlled ? 'default' : 'outline'} aria-pressed={!!b.controlled} onClick={() => up({ controlled: b.controlled ?? DEFAULT_CONTROLLED(days) })}>Yes, my bill has one</Button>
            <Button size="sm" className="w-full min-h-11" variant={!b.controlled ? 'default' : 'outline'} aria-pressed={!b.controlled} onClick={() => up({ controlled: null })}>No controlled load</Button>
          </div>
          {b.controlled && (
            <div className="mt-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3">
                <SliderField label={`Controlled load usage over ${period}`} unit="kWh" value={b.controlled.kWh} max={Math.max(100, 30 * days)} step={R.step} onChange={(v) => up({ controlled: { ...b.controlled!, kWh: v } })} />
                <Rate label="Controlled load price" unit="c/kWh" value={b.controlled.rate} onChange={(rate) => up({ controlled: { ...b.controlled!, rate } })} />
                <Rate label="Controlled load supply charge" unit="c/day" value={b.controlled.supply} onChange={(supply) => up({ controlled: { ...b.controlled!, supply } })} />
              </div>
              <PerDay kWh={b.controlled.kWh / days} cost={sum.controlled?.cost ? sum.controlled.cost / days : undefined} />
              <p className="flex gap-2 rounded-xl bg-[hsl(var(--chart-3)/0.12)] px-3 py-2.5 text-xs sm:text-sm">
                <Info className="w-4 h-4 mt-0.5 shrink-0" />
                <span>It may show on your bill as “Controlled load”, “Off-peak 2”, CL1 or CL2 (in Queensland, tariff 31 or 33). Enter its usage for the same {period}, its price, and its own daily supply charge, with GST. Later we’ll show whether putting it on a daytime timer to use your solar would help.</span>
              </p>
            </div>
          )}
        </Block>

        <div className={cn('rounded-2xl border-[3px] p-5 sm:p-6 text-center', b.hasSolar == null ? 'answer-pulse' : 'bg-card border-border')} role="group" aria-label="Do you have existing solar?" aria-required="true" {...(b.hasSolar == null ? { 'data-needs-answer': '' } : {})}>
          {b.hasSolar == null && <span className="inline-block mb-2 rounded-full bg-[#13204b] text-white text-[11px] font-bold uppercase tracking-wider px-3 py-1">Your answer is needed</span>}
          <p className="font-serif text-xl sm:text-2xl font-bold flex items-center justify-center gap-2"><SunMedium className="w-6 h-6 text-amber-500" />Do you have existing solar?</p>
          <div className="flex justify-center gap-3 sm:gap-4 mt-4">
            <Button className="h-14 min-w-[8.5rem] flex-1 max-w-[11rem] text-lg font-bold border-2 border-[#13204b]" variant={b.hasSolar === true ? 'default' : 'outline'} onClick={() => up({ hasSolar: true, existingPv: b.existingPv || 6.6 })}>Yes</Button>
            <Button className="h-14 min-w-[8.5rem] flex-1 max-w-[11rem] text-lg font-bold border-2 border-[#13204b]" variant={b.hasSolar === false ? 'default' : 'outline'} onClick={() => up({ hasSolar: false, existingPv: 0, exported: 0 })}>No</Button>
          </div>
          <p className="text-xs text-muted-foreground mt-3">{b.hasSolar == null ? 'Tap Yes or No to carry on.' : 'Tap to change your answer.'}</p>
        </div>

        {b.hasSolar && (
          <Block icon={SunMedium} tone="chart-2" title="Your existing system" note="Exports are on your bill as “solar feed-in”.">
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
              <SliderField label="Existing solar size" unit="kW" value={b.existingPv} max={MAX_PV_BATT} step={0.1} onChange={(v) => up({ existingPv: Math.min(v, MAX_PV_BATT) })} />
              <div className="space-y-2">
                <SliderField label={`Exported over ${period}`} unit="kWh" value={b.exported} max={R.export} step={R.step} onChange={(v) => up({ exported: Math.min(v, R.export) })} />
                <PerDay kWh={b.exported / days} cost={feedInCredit(b.tariff, b.exported / days)} label="Exported per day" />
              </div>
            </div>
            <div className="mt-4"><FeedIn t={b.tariff} up={upT} /></div>
            <SolarSummary b={b} />
          </Block>
        )}
      </div>

      <aside className="lg:sticky lg:top-24 rounded-2xl p-5 bg-primary text-primary-foreground shadow-[var(--shadow-soft)] space-y-3">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] opacity-70"><ReceiptText className="w-4 h-4" />Your bill · {period}</div>
        <table className="w-full text-sm tnum">
          <tbody>
            {sum.lines.map((l) => (
              <tr key={l.key}><td className="py-1">{PERIOD_META[l.key].label} <span className="opacity-60">{Math.round(l.kWh)} kWh × {l.rate}c</span></td><td className="text-right">${l.cost.toFixed(2)}</td></tr>
            ))}
            <tr><td className="py-1">Supply <span className="opacity-60">{b.days} d × {b.tariff.supply}c</span></td><td className="text-right">${sum.supply.toFixed(2)}</td></tr>
            {sum.controlled && <>
              <tr><td className="py-1">Controlled load <span className="opacity-60">{Math.round(sum.controlled.kWh)} kWh × {sum.controlled.rate}c</span></td><td className="text-right">${sum.controlled.energy.toFixed(2)}</td></tr>
              <tr><td className="py-1">Controlled load supply <span className="opacity-60">{b.days} d × {b.controlled?.supply}c</span></td><td className="text-right">${sum.controlled.supply.toFixed(2)}</td></tr>
            </>}
            {sum.credit > 0 && <tr><td className="py-1">Solar credit</td><td className="text-right">−${sum.credit.toFixed(2)}</td></tr>}
            <tr className="border-t border-primary-foreground/20 font-bold text-base"><td className="pt-2">Total</td><td className="pt-2 text-right">${sum.total.toFixed(2)}</td></tr>
          </tbody>
        </table>
        <div className="grid grid-cols-3 gap-1.5 text-center tnum">
          {([[`${b.days} days`, sum.total], ['Quarter (91 d)', (sum.total / days) * 91], ['Per day', sum.total / days]] as [string, number][]).map(([k, v]) => (
            <div key={k} className="rounded-lg bg-primary-foreground/10 px-1.5 py-2"><p className="text-[10px] uppercase tracking-wide opacity-70">{k}</p><p className="font-bold text-base">${v.toFixed(2)}</p></div>
          ))}
        </div>
        <p className="text-xs opacity-70 tnum">{(sum.kWh / days).toFixed(1)} kWh/day bought · ${Math.round((sum.total / days) * 365).toLocaleString()}/yr</p>
        <label className="block text-xs opacity-80">
          Total on your bill (optional — to check it matches)
          <Input type="number" min={0} step="any" placeholder="e.g. 612.40" value={b.invoiceTotal ?? ''} onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => up({ invoiceTotal: e.target.value === '' ? null : Number(e.target.value) })}
            className="mt-1 bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground placeholder:text-primary-foreground/40" />
        </label>
        {b.invoiceTotal !== null && b.invoiceTotal > 0 && (() => {
          const d = sum.total - b.invoiceTotal; const pct = Math.abs(d) / b.invoiceTotal;
          if (pct < 0.03) return <p className="text-xs rounded-lg px-2.5 py-2 bg-emerald-500/20">✓ Consistent with your bill total (within 3%).</p>;
          const useInvoice = () => {
            const energy = b.invoiceTotal! - sum.supply - (sum.controlled?.cost ?? 0) + sum.credit;
            const f = sum.energy > 0 ? Math.max(0, energy) / sum.energy : 1;
            up({ invoiceChoice: 'invoice', use: { flat: b.use.flat * f, peak: b.use.peak * f, shoulder: b.use.shoulder * f, offpeak: b.use.offpeak * f } });
          };
          return (
            <div className="text-xs rounded-lg px-2.5 py-2 bg-amber-500/25 space-y-2">
              <p>The figures you entered add up to ${sum.total.toFixed(2)}, which is ${Math.abs(d).toFixed(2)} ({Math.round(pct * 100)}%) {d > 0 ? 'more' : 'less'} than your bill total. This is often discounts, credits, controlled-load or demand charges. Which should we use?</p>
              <div className="flex flex-col gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => up({ invoiceChoice: 'replicated', invoiceTotal: null })}>Use the figures I entered (${sum.total.toFixed(2)})</Button>
                <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={useInvoice}>Use my bill total (${b.invoiceTotal.toFixed(2)})</Button>
              </div>
              <p className="opacity-80">Using your bill total scales your usage evenly across each bracket so the costs match.</p>
            </div>
          );
        })()}
        {b.invoiceChoice === 'invoice' && b.invoiceTotal && Math.abs(sum.total - b.invoiceTotal) / b.invoiceTotal < 0.03 && <p className="text-xs opacity-80">Usage adjusted to match your bill total.</p>}
      </aside>
    </div>
  );
}
