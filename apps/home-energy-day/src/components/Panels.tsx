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
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
        <div className="rounded-xl bg-muted/60 p-3 sm:p-3.5">
          <p className="text-xs text-muted-foreground">Your current bill per day</p>
          <p className="font-serif text-xl sm:text-2xl font-bold tnum">{money(billDaily)}</p>
          <p className="text-[10px] text-muted-foreground">from the bill you entered</p>
        </div>
        <div className="rounded-xl bg-muted/60 p-3 sm:p-3.5">
          <p className="text-xs text-muted-foreground">With this system per day</p>
          <p className="font-serif text-xl sm:text-2xl font-bold tnum">{money(net)}</p>
          <p className="text-[10px] text-muted-foreground">estimated cost, including supply charges</p>
        </div>
        <div className={cn('rounded-xl p-3 sm:p-3.5', saved >= 0 ? 'bg-accent/10' : 'bg-amber-500/10')}>
          <p className="text-xs text-muted-foreground">{saved > 0.005 ? 'Estimated daily savings' : saved < -0.005 ? 'Estimated extra cost per day' : 'Estimated daily difference'}</p>
          <p className={cn('font-serif text-xl sm:text-2xl font-bold tnum', saved >= 0 ? 'text-accent' : 'text-amber-700')}>{money(Math.abs(saved))}</p>
          <p className="text-[10px] text-muted-foreground">{saved > 0.005 ? `${Math.round(savedPct)}% of your bill saved` : saved < -0.005 ? `${Math.round(Math.abs(savedPct))}% higher than your bill` : '0% of your bill saved'}</p>
        </div>
        <div className={cn('rounded-xl p-3 sm:p-3.5', annual >= 0 ? 'bg-accent/10' : 'bg-amber-500/10')}>
          <p className="text-xs text-muted-foreground">{annual > 1.825 ? 'Estimated annual savings' : annual < -1.825 ? 'Estimated extra cost per year' : 'Estimated annual difference'}</p>
          <p className={cn('font-serif text-xl sm:text-2xl font-bold tnum', annual >= 0 ? 'text-accent' : 'text-amber-700')}>{money(Math.abs(annual))}</p>
          <p className="text-[10px] text-muted-foreground">based on this day’s estimate</p>
        </div>
      </div>
      <table className="w-full text-sm tnum">
        <tbody>
          {rows.map(([k, v], i) => (
            <tr key={k} className={i === rows.length - 1 ? 'border-t font-bold' : ''}>
              <td className="py-1">{k}</td><td className="py-1 text-right">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">
        {kwh(t.exportE)} exported{t.curtailed > 0.05 ? `, ${kwh(t.curtailed)} spilled by the 5 kW export limit` : ''}. {saved > 0.005 ? `Roughly ${money(saved * 365)} saved a year` : saved < -0.005 ? `Roughly ${money(Math.abs(saved) * 365)} extra a year` : 'No estimated daily cost difference'} if every day looked like this — the season matches your bill, so this compares like for like.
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
            <p className="text-xs text-muted-foreground">{c.tip}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
