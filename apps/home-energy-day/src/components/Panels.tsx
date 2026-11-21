import { Sun, BatteryFull, BatteryLow, Sunset, Zap, PlugZap, Home, AlertTriangle } from 'lucide-react';
import { Milestone, fmtTime, Totals, dollars, kwh, money, netCost, Settings } from '../lib/sim';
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

export type BillParts = { energy: number; supply: number; controlled: number; credit: number; energyKwh?: number; controlledKwh?: number; exportKwh?: number };
type Row = [string, number, number, number?, number?];

export function CostCard({ t, billDaily, bill, yearlySaving, projectionLoading, cl }: { t: Totals; billDaily: number; bill: BillParts; yearlySaving?: number; projectionLoading: boolean; /** How a controlled load is run, if the home has one. */ cl?: 'overnight' | 'timer' }) {
  const net = netCost(t);
  const saved = billDaily - net;
  const savedPct = billDaily > 0 ? (saved / billDaily) * 100 : 0;
  const hasCl = bill.controlled > 0.005 || !!cl;
  const clKwh = bill.controlledKwh ?? 0;
  const rows: Row[] = [
    ['Energy bought from grid', bill.energy, t.importCost - t.gridChargeCost, bill.energyKwh, t.gridHome],
    ...(t.gridChargeCost > 0.005 ? [['Midday battery top-up', 0, t.gridChargeCost, 0, t.chargeGrid] as Row] : []),
    ['Daily supply charge', bill.supply, t.supplyCost],
    ...(hasCl ? [[cl === 'timer' ? 'Controlled load (now on a timer)' : 'Controlled load', bill.controlled, cl === 'overnight' ? t.clCost : 0, clKwh, cl === 'overnight' ? clKwh : 0] as Row] : []),
    ['Export credit', -bill.credit, -t.exportCredit, bill.exportKwh, t.exportE],
  ];
  const good = saved >= 0;
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border-2 border-[#13204b]/15">
        <table className="w-full table-fixed text-xs sm:text-sm tnum">
          <thead>
            <tr className="bg-muted/60 text-[11px] sm:text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-2 py-2 text-left align-middle font-bold">Per day</th>
              <th className="w-[28%] px-2 py-2 text-center align-middle font-bold leading-tight">Your bill now</th>
              <th className="w-[28%] px-2 py-2 text-center align-middle font-bold leading-tight text-[#13204b]">With this system</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, a, b]) => (
              <tr key={k} className="border-t border-border/60">
                <td className="px-2 py-1.5">{k}</td>
                <td className="px-2 py-1.5 text-center text-muted-foreground">{money(a)}</td>
                <td className="px-2 py-1.5 text-center font-semibold">{money(b)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-[#13204b] bg-muted/40 font-extrabold">
              <td className="px-2 py-2">Total per day</td>
              <td className="px-2 py-2 text-center">{money(billDaily)}</td>
              <td className="px-2 py-2 text-center">{money(net)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className={cn('grid grid-cols-3 gap-2 rounded-xl p-3 text-center', good ? 'bg-accent/10' : 'bg-amber-500/10')}>
        {([
          [good ? 'Saved per day' : 'Extra per day', money(Math.abs(saved)), good],
          [yearlySaving === undefined ? projectionLoading ? 'Year-one projection' : 'Annual projection unavailable' : yearlySaving >= 0 ? 'Saved per year' : 'Extra per year', yearlySaving === undefined ? projectionLoading ? '…' : '—' : dollars(Math.abs(yearlySaving)), yearlySaving === undefined ? good : yearlySaving >= 0],
          [good ? 'Of your bill saved' : 'Higher than now', `${Math.round(Math.abs(savedPct))}%`, good],
        ] as [string, string, boolean][]).map(([l, v, positive]) => (
          <div key={l}>
            <p className={cn('font-serif text-lg sm:text-2xl font-bold leading-tight', positive ? 'text-accent' : 'text-amber-700')}>{v}</p>
            <p className="text-[10px] sm:text-xs text-muted-foreground leading-tight">{l}</p>
          </div>
        ))}
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        {kwh(t.exportE)} exported{t.curtailed > 0.05 ? `, ${kwh(t.curtailed)} spilled by the 5 kW export limit` : ''}. The daily table matches the season represented by your bill; annual savings use the same average-year projection as the recommendation and Portal.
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
