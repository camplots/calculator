import { Sun, BatteryFull, BatteryLow, Sunset, Zap, PlugZap, Home, AlertTriangle } from 'lucide-react';
import { CALCULATOR_FEED_IN, Milestone, fmtTime, Totals, dollars, kwh, money, netCost, Settings } from '../lib/sim';
import { cn } from '@project/components/lib/utils';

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

export type BillParts = { energy: number; supply: number; controlled: number; credit: number; energyKwh?: number; controlledKwh?: number; exportKwh?: number; exportRate: number };
type CostRow = { label: string; bill: number; system: number; billDetail?: string; systemDetail?: string };

function CostColumn({ title, total, rows, side, featured = false }: { title: string; total: number; rows: CostRow[]; side: 'bill' | 'system'; featured?: boolean }) {
  return (
    <div className={cn('overflow-hidden rounded-2xl border p-4 sm:p-5', featured ? 'border-primary/20 bg-accent/10' : 'border-border bg-white')}>
      <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-3">
        <div>
          <p className="text-sm font-extrabold text-primary">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Estimated per day</p>
        </div>
        <p className="tnum whitespace-nowrap font-serif text-2xl font-bold leading-none text-primary">{money(total)}</p>
      </div>
      <div className="divide-y divide-border/60">
        {rows.map((row) => {
          const value = row[side];
          const detail = side === 'bill' ? row.billDetail : row.systemDetail;
          return (
            <div key={row.label} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold leading-snug text-foreground sm:text-sm">{row.label}</p>
                {detail && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{detail}</p>}
              </div>
              <p className="tnum shrink-0 text-right text-sm font-bold text-primary">{money(value)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CostCard({ t, billDaily, bill, yearlySaving, projectionLoading, cl }: { t: Totals; billDaily: number; bill: BillParts; yearlySaving?: number; projectionLoading: boolean; /** How a controlled load is run, if the home has one. */ cl?: 'overnight' | 'timer' }) {
  const net = netCost(t);
  const saved = billDaily - net;
  const savedPct = billDaily > 0 ? (saved / billDaily) * 100 : 0;
  const hasCl = bill.controlled > 0.005 || !!cl;
  const rows: CostRow[] = [
    { label: 'Energy bought from grid', bill: bill.energy, system: t.importCost - t.gridChargeCost, billDetail: `${(bill.energyKwh ?? 0).toFixed(1)} kWh`, systemDetail: `${t.gridHome.toFixed(1)} kWh` },
    ...(t.gridChargeCost > 0.005 ? [{ label: 'Midday battery top-up', bill: 0, system: t.gridChargeCost, billDetail: '—', systemDetail: `${t.chargeGrid.toFixed(1)} kWh` }] : []),
    { label: 'Daily supply charge', bill: bill.supply, system: t.supplyCost },
    ...(hasCl ? [{ label: cl === 'timer' ? 'Controlled load (on a timer)' : 'Controlled load', bill: bill.controlled, system: cl === 'overnight' ? t.clCost : 0, billDetail: `${(bill.controlledKwh ?? 0).toFixed(1)} kWh`, systemDetail: cl === 'overnight' ? `${(bill.controlledKwh ?? 0).toFixed(1)} kWh` : undefined }] : []),
    { label: 'Export credit', bill: -bill.credit, system: -t.exportCredit, billDetail: `${(bill.exportKwh ?? 0).toFixed(1)} kWh exported · ${bill.exportRate}¢/kWh`, systemDetail: `${t.exportE.toFixed(1)} kWh exported · ${CALCULATOR_FEED_IN}¢/kWh` },
  ];
  const good = saved >= 0;
  const yearlyLabel = yearlySaving === undefined ? projectionLoading ? 'Calculating annual estimate…' : 'Annual estimate unavailable' : yearlySaving >= 0 ? 'estimated saving per year' : 'estimated extra per year';
  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-primary p-4 text-primary-foreground sm:flex-row sm:items-center sm:p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-foreground/65">Estimated bill impact</p>
          <p className="mt-1 font-serif text-3xl font-bold leading-none sm:text-4xl">{good ? 'Save' : 'Extra'} {money(Math.abs(saved))}<span className="ml-1 font-sans text-sm font-semibold">/ day</span></p>
          <p className="mt-2 text-xs text-primary-foreground/75">{good ? `${Math.round(Math.abs(savedPct))}% of your current daily bill` : 'compared with your current daily bill'}</p>
        </div>
        <div className="rounded-xl bg-white/10 px-4 py-3 sm:min-w-44 sm:text-right">
          <p className="text-[11px] font-bold uppercase tracking-wide text-primary-foreground/65">{yearlyLabel}</p>
          <p className="mt-1 tnum font-serif text-2xl font-bold">{yearlySaving === undefined ? projectionLoading ? '…' : '—' : dollars(Math.abs(yearlySaving))}</p>
          <p className="text-[11px] text-primary-foreground/70">Year-one projection</p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <CostColumn title="Your bill now" total={billDaily} rows={rows} side="bill" />
        <CostColumn title="With this system" total={net} rows={rows} side="system" featured />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        The daily estimate matches the season represented by your bill. System exports are credited at 3¢/kWh; annual savings use the same average-year projection as your recommendation and Portal.
        {t.curtailed > 0.05 ? ` ${kwh(t.curtailed)} is spilled because it exceeds the export limit.` : ''}
      </p>
    </div>
  );
}

export function FitCard({ t, s }: { t: Totals; s: Settings }) {
  const pvRatio = t.load > 0 ? t.pv / t.load : 0;
  const throughput = t.battSun + t.battOld + t.battGrid;
  const dod = s.cap > 0 ? throughput / s.cap : 0;
  const selfSufficiency = t.load > 0 ? (t.sunHome + t.battSun + t.battOld) / t.load : 0;
  const checks = [
    { ok: pvRatio >= 1.3, label: 'Solar headroom', value: `${pvRatio.toFixed(1)}× daily use`,
      tip: pvRatio >= 1.3 ? 'Enough surplus to cover winter.' : 'Aim for ~1.3× or more so winter is still covered.' },
    { ok: dod <= 0.75, label: 'Battery cycle depth', value: `${Math.round(dod * 100)}% per day`,
      tip: dod <= 0.75 ? 'Gentle daily cycling — kinder to battery life.' : 'Battery works hard every day; a bigger battery spreads the strain.' },
    { ok: selfSufficiency >= 0.8, label: 'Self-sufficiency', value: `${Math.round(selfSufficiency * 100)}%`,
      tip: 'Share of your home’s use supplied by your own solar (direct or stored).' },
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
