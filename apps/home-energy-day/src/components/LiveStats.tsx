import { Step, Totals, kw } from '../lib/sim';

type Props = { step: Step; t: Totals; cap: number };

export default function LiveStats({ step, t, cap }: Props) {
  const soc = step.socOld + step.socSun + step.socGrid;
  const gridNet = step.exportKw - step.gridHome - step.chargeGrid;
  const net = t.importCost - t.exportCredit + t.supplyCost;
  const selfPct = t.load > 0 ? Math.round(((t.load - t.gridHome) / t.load) * 100) : 0;
  const socPct = cap > 0 ? Math.min(100, Math.round((soc / cap) * 100)) : 0;
  const items: [string, string, string][] = [  // [label, value, tone]
    ['Solar', kw(step.pv), 'chart-2'],
    ['Home', kw(step.load), 'chart-1'],
    ['Battery charge', socPct >= 100 ? 'Full' : `${socPct}%`, 'chart-3'],
    ['Grid', gridNet > 0.05 ? `↑${kw(gridNet)}` : gridNet < -0.05 ? `↓${kw(-gridNet)}` : 'Idle', 'chart-4'],
    ['Cost so far', `${net < 0 ? '-' : ''}$${Math.abs(net).toFixed(2)}`, 'chart-5'],
    ['Self-powered', `${selfPct}%`, 'chart-3'],
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
      {items.map(([label, value, tone]) => (
        <div key={label} className="rounded-xl border px-2 py-2 text-center min-w-0 flex flex-col justify-center min-h-[56px] shadow-[var(--shadow-soft)]" style={{ background: `linear-gradient(180deg, hsl(var(--${tone}) / 0.35), hsl(var(--${tone}) / 0.15))`, borderColor: `hsl(var(--${tone}) / 0.6)` }}>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground leading-tight">{label}</div>
          <div className="text-base font-extrabold tabular-nums whitespace-nowrap mt-0.5" style={{ color: `hsl(var(--${tone}-ink))` }}>{value}</div>
        </div>
      ))}
    </div>
  );
}
