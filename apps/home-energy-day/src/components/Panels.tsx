import { Sun, BatteryFull, BatteryLow, Sunset, Zap, PlugZap, Home, AlertTriangle } from 'lucide-react';
import { Milestone, fmtTime, Totals, kwh, money, netCost, Settings } from '../lib/sim';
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
              <span className={cn('text-sm', past ? 'font-semibold' : '')}>{m.label}</span>
              <span className="tnum text-sm text-muted-foreground whitespace-nowrap">{m.hour >= 0 ? fmtTime(m.hour) : '—'}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function CostCard({ t, billDaily, cl }: { t: Totals; billDaily: number; /** How a controlled load is run, if the home has one. */ cl?: 'overnight' | 'timer' }) {
  const net = netCost(t);
  const saved = billDaily - net;
  const savedPct = billDaily > 0 ? (saved / billDaily) * 100 : 0;
  const annual = saved * 365;
  const rows: [string, string][] = [
    ['Energy bought from grid', money(t.importCost - t.gridChargeCost)],
    ...(t.gridChargeCost > 0.005 ? [['Midday battery top-up', money(t.gridChargeCost)] as [string, string]] : []),
    ['Daily supply charge', money(t.supplyCost)],
    ...(cl === 'overnight' ? [['Controlled load (own tariff and supply)', money(t.clCost)] as [string, string]] : []),
    ...(cl === 'timer' ? [['Controlled load (on a timer, in the energy above)', money(0)] as [string, string]] : []),
    ['Export credit', money(-t.exportCredit)],
    ['Net cost for the day', money(net)],
  ];
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <div className="rounded-xl bg-muted/60 px-2.5 py-2">
          <p className="text-[11px] leading-tight text-muted-foreground">Your current bill per day</p>
          <p className="font-serif text-lg sm:text-xl font-bold leading-tight tnum">{money(billDaily)}</p>
          <p className="text-[10px] leading-tight text-muted-foreground">from the bill you entered</p>
        </div>
        <div className="rounded-xl bg-muted/60 px-2.5 py-2">
          <p className="text-[11px] leading-tight text-muted-foreground">With this system per day</p>
          <p className="font-serif text-lg sm:text-xl font-bold leading-tight tnum">{money(net)}</p>
          <p className="text-[10px] leading-tight text-muted-foreground">estimated cost, including supply charges</p>
        </div>
        <div className={cn('rounded-xl px-2.5 py-2', saved >= 0 ? 'bg-accent/10' : 'bg-amber-500/10')}>
          <p className="text-[11px] leading-tight text-muted-foreground">{saved > 0.005 ? 'Estimated daily savings' : saved < -0.005 ? 'Estimated extra cost per day' : 'Estimated daily difference'}</p>
          <p className={cn('font-serif text-lg sm:text-xl font-bold leading-tight tnum', saved >= 0 ? 'text-accent' : 'text-amber-700')}>{money(Math.abs(saved))}</p>
          <p className="text-[10px] leading-tight text-muted-foreground">{saved > 0.005 ? `${Math.round(savedPct)}% of your bill saved` : saved < -0.005 ? `${Math.round(Math.abs(savedPct))}% higher than your bill` : '0% of your bill saved'}</p>
        </div>
        <div className={cn('rounded-xl px-2.5 py-2', annual >= 0 ? 'bg-accent/10' : 'bg-amber-500/10')}>
          <p className="text-[11px] leading-tight text-muted-foreground">{annual > 1.825 ? 'Estimated annual savings' : annual < -1.825 ? 'Estimated extra cost per year' : 'Estimated annual difference'}</p>
          <p className={cn('font-serif text-lg sm:text-xl font-bold leading-tight tnum', annual >= 0 ? 'text-accent' : 'text-amber-700')}>{money(Math.abs(annual))}</p>
          <p className="text-[10px] leading-tight text-muted-foreground">based on this day’s estimate</p>
        </div>
      </div>
      <details className="group rounded-xl border border-border/60 px-2.5 py-1.5">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold">
          <span>See the daily cost breakdown</span>
          <span className="tnum text-muted-foreground group-open:hidden">Net {money(net)} ▾</span>
        </summary>
        <table className="mt-1 w-full text-xs tnum">
          <tbody>
            {rows.map(([k, v], i) => (
              <tr key={k} className={i === rows.length - 1 ? 'border-t font-bold' : ''}>
                <td className="py-0.5">{k}</td><td className="py-0.5 text-right">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
          {kwh(t.exportE)} exported{t.curtailed > 0.05 ? `, ${kwh(t.curtailed)} spilled by the 5 kW export limit` : ''}. Annual figures assume every day looked like this — the season matches your bill, so this compares like for like.
        </p>
      </details>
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
