import { Sun, BatteryFull, BatteryLow, Sunset, Zap, PlugZap, Home, AlertTriangle } from 'lucide-react';
import { Milestone, fmtTime, Totals, dollars, kwh, money, netCost, Settings } from '../lib/sim';
import { cn } from '@project/components/lib/utils';
import { modeledSelfPoweredLabel, solarSuppliedSharePercent } from '../lib/types';

function iconFor(m: Milestone) {
  const l = m.label;
  if (l.includes('starts')) return Sun;
  if (l.includes('finishes')) return Sunset;
  if (l.includes('full')) return BatteryFull;
  if (l.includes('depleted')) return BatteryLow;
  if (l.includes('limit')) return AlertTriangle;
  if (l.includes('from the grid')) return PlugZap;
  if (l.includes('whole home')) return Home;
  return Zap;
}

export function Timeline({ items, hour, onJump }: { items: Milestone[]; hour: number; onJump: (h: number) => void }) {
  return (
    <ol className="relative border-l-2 border-border ml-3 space-y-1">
      {items.map((m, i) => {
        const Icon = iconFor(m);
        const past = m.hour >= 0 && m.hour <= hour;
        return (
          <li key={i} className="pl-5 relative">
            <span className={cn('absolute -left-[15px] top-2 grid place-items-center w-7 h-7 rounded-full border-2 bg-card transition-colors',
              past ? 'border-accent text-accent' : 'border-border text-muted-foreground')}>
              <Icon className="w-3.5 h-3.5" />
            </span>
            <button type="button" disabled={m.hour < 0} onClick={() => onJump(m.hour)}
              className="w-full text-left flex justify-between gap-3 rounded-lg px-2 py-2 hover:bg-muted/70 disabled:hover:bg-transparent">
              <span className={cn('min-w-0 text-sm leading-5', past ? 'text-foreground' : 'text-muted-foreground')}>{m.label}</span>
              <span className="tnum text-sm text-muted-foreground whitespace-nowrap">{m.hour >= 0 ? fmtTime(m.hour) : '—'}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export type BillParts = { energy: number; supply: number; controlled: number; credit: number; energyKwh?: number; controlledKwh?: number; exportKwh?: number; exportRate: number; exportRate2?: number; exportFirstKwh?: number };
type CostRow = { label: string; bill: number; system: number; billDetail?: string; systemDetail?: string };

export function CostCard({ t, billDaily, bill, yearlySaving, projectionLoading, cl }: { t: Totals; billDaily: number; bill: BillParts; yearlySaving?: number; projectionLoading: boolean; /** How a controlled load is run, if the home has one. */ cl?: 'overnight' | 'timer' }) {
  const net = netCost(t);
  const saved = billDaily - net;
  const savedPct = billDaily > 0 ? Math.round((saved / billDaily) * 100) : 0;
  const hasCl = bill.controlled > 0.005 || !!cl;
  const billFeedIn = bill.exportRate2 == null
    ? `${bill.exportRate}¢/kWh`
    : `${bill.exportFirstKwh?.toFixed(2) ?? '—'} kWh/day at ${bill.exportRate}¢, then ${bill.exportRate2}¢/kWh`;
  const systemFeedIn = t.exportE > 0 ? `${t.exportE.toFixed(1)} kWh · ${(t.exportCredit / t.exportE * 100).toFixed(1)}¢/kWh weighted` : 'No exports in this estimate';
  const rows: CostRow[] = [
    { label: 'Energy from grid', bill: bill.energy, system: t.importCost - t.gridChargeCost, billDetail: `${(bill.energyKwh ?? 0).toFixed(1)} kWh`, systemDetail: `${t.gridHome.toFixed(1)} kWh` },
    ...(t.gridChargeCost > 0.005 ? [{ label: 'Battery top-up from grid', bill: 0, system: t.gridChargeCost, billDetail: '—', systemDetail: `${t.chargeGrid.toFixed(1)} kWh` }] : []),
    { label: 'Daily supply charge', bill: bill.supply, system: t.supplyCost },
    ...(hasCl ? [{ label: cl === 'timer' ? 'Controlled load (timer)' : 'Controlled load', bill: bill.controlled, system: cl === 'overnight' ? t.clCost : 0, billDetail: `${(bill.controlledKwh ?? 0).toFixed(1)} kWh`, systemDetail: cl === 'overnight' ? `${(bill.controlledKwh ?? 0).toFixed(1)} kWh` : undefined }] : []),
    { label: 'Export credit', bill: -bill.credit, system: -t.exportCredit, billDetail: `${(bill.exportKwh ?? 0).toFixed(1)} kWh · ${billFeedIn}`, systemDetail: systemFeedIn },
  ];
  const annual = yearlySaving === undefined ? projectionLoading ? 'Calculating…' : 'Unavailable' : dollars(Math.abs(yearlySaving));
  const yearlyType = yearlySaving === undefined ? '' : yearlySaving >= 0 ? 'estimated saving' : 'estimated extra';
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="rounded-lg border bg-background px-3 py-2">
          <p className="text-[11px] font-semibold text-muted-foreground">Your bill now</p>
          <p className="tnum text-lg font-bold leading-tight">{money(billDaily)}<span className="ml-1 text-[11px] font-medium text-muted-foreground">/day</span></p>
        </div>
        <span aria-hidden="true" className="text-muted-foreground">→</span>
        <div className="rounded-lg border border-primary/20 bg-accent/15 px-3 py-2">
          <p className="text-[11px] font-semibold text-muted-foreground">With this system</p>
          <p className="tnum text-lg font-bold leading-tight">{money(net)}<span className="ml-1 text-[11px] font-medium text-muted-foreground">/day</span></p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border-l-4 border-primary bg-foreground px-3 py-2 text-background">
        <p className="text-sm font-bold">{saved >= 0 ? 'Estimated saving' : 'Estimated extra'} <span className="tnum">{money(Math.abs(saved))}/day</span>{saved >= 0 && billDaily > 0 && <span className="ml-1 text-xs font-medium text-background/75">({savedPct}%)</span>}</p>
        <p className="text-xs text-background/80">{yearlyType} {annual}{yearlySaving === undefined ? '' : '/year'}</p>
      </div>
      <details className="group rounded-lg border bg-background">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold [&::-webkit-details-marker]:hidden">
          <span>See what makes up the estimate</span><span className="text-muted-foreground group-open:rotate-180 transition-transform">⌄</span>
        </summary>
        <div className="border-t px-3 pb-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 border-b py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            <span>Daily cost</span><span className="text-right">Bill now</span><span className="text-right">System</span>
          </div>
          {rows.map((row) => <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-3 border-b border-border/60 py-1.5 last:border-0">
            <div className="min-w-0"><p className="text-xs font-medium">{row.label}</p>{(row.billDetail || row.systemDetail) && <p className="text-[10px] text-muted-foreground">{row.billDetail || '—'} / {row.systemDetail || '—'}</p>}</div>
            <p className="tnum text-right text-xs font-semibold">{money(row.bill)}</p><p className="tnum text-right text-xs font-semibold">{money(row.system)}</p>
          </div>)}
          <p className="pt-2 text-[10px] leading-relaxed text-muted-foreground">Daily estimate matches the season represented by your bill. Both the bill and system estimate use the feed-in tariff entered above, including its second-stage rate when present; the annual estimate uses the same average-year projection as your recommendation and Portal.{t.curtailed + t.clipped > 0.05 ? ` ${kwh(t.curtailed + t.clipped)} of available solar was curtailed by export limits or clipped by the inverter, so it is not counted as generated.` : ''}</p>
        </div>
      </details>
    </div>
  );
}

export function FitCard({ t, s }: { t: Totals; s: Settings }) {
  const pvRatio = t.load > 0 ? t.pv / t.load : 0;
  const throughput = t.battSun + t.battOld + t.battGrid;
  const dod = s.cap > 0 ? throughput / s.cap : 0;
  const solarSuppliedShare = solarSuppliedSharePercent(t);
  const checks = [
    { ok: pvRatio >= 1.3, label: 'Solar headroom', value: `${pvRatio.toFixed(1)}× daily use`,
      tip: pvRatio >= 1.3 ? 'Enough surplus to cover winter.' : 'Aim for ~1.3× or more so winter is still covered.' },
    { ok: dod <= 0.75, label: 'Battery cycle depth', value: `${Math.round(dod * 100)}% per day`,
      tip: dod <= 0.75 ? 'Gentle daily cycling — kinder to battery life.' : 'Battery works hard every day; a bigger battery spreads the strain.' },
    { ok: solarSuppliedShare >= 80, label: 'Modelled solar-supplied share', value: modeledSelfPoweredLabel(solarSuppliedShare),
      tip: 'Share of this modelled day’s household use supplied by solar, straight from the panels or out of the battery. Energy the grid put into the battery is not counted. This is not a year-round self-sufficiency guarantee.' },
  ];
  return (
    <ul className="space-y-3">
      {checks.map((c) => (
        <li key={c.label} className="flex gap-3">
          <span className={cn('mt-1 w-2.5 h-2.5 rounded-full shrink-0', c.ok ? 'bg-emerald-500' : 'bg-amber-500')} />
          <div className="flex-1">
            <div className="flex justify-between text-sm font-semibold"><span>{c.label}</span><span className="tnum">{c.value}</span></div>
            <p className="text-[11px] leading-tight text-muted-foreground">{c.tip}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
