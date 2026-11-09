import { Step, Totals, kw, netCost } from '../lib/sim';

type Props = { step: Step; t: Totals; cap: number; vertical?: boolean; part?: 'self' | 'rest' };

export default function LiveStats({ step, t, cap, vertical, part }: Props) {
  const soc = step.socOld + step.socSun + step.socGrid;
  const gridNet = step.exportKw - step.gridHome - step.chargeGrid;
  const net = netCost(t);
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
  if (part === 'self') return (
    <div className="flex items-center justify-between gap-2 rounded-xl border-[2px] border-[#13204b] px-3 py-1 shadow-[2px_2px_0_#13204b]" style={{ background: 'hsl(var(--chart-3) / 0.7)' }}>
      <span className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-wider text-[#13204b]/75">Self-powered</span>
      <span className="font-display text-base sm:text-xl leading-tight tabular-nums text-[#13204b]">{selfPct}%</span>
    </div>
  );
  const shown = part === 'rest' ? items.filter(([l]) => l !== 'Self-powered') : items;
  return (
    <div className={vertical ? `grid h-full ${shown.length === 5 ? 'grid-rows-5' : 'grid-rows-6'} gap-1.5` : 'grid grid-cols-2 sm:grid-cols-3 gap-1.5'}>
      {shown.map(([label, value, tone]) => (
        <div key={label} className={`rounded-xl border-[2px] border-[#13204b] px-1.5 py-1 text-center min-w-0 flex flex-col justify-center shadow-[2px_2px_0_#13204b] ${vertical ? '' : 'min-h-[62px] py-2'}`} style={{ background: `hsl(var(--${tone}) / 0.7)` }}>
          <div className="text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider text-[#13204b]/75 leading-tight">{label}</div>
          <div className="font-display text-base sm:text-xl leading-tight tabular-nums whitespace-nowrap mt-0.5 text-[#13204b]">{value}</div>
        </div>
      ))}
    </div>
  );
}
