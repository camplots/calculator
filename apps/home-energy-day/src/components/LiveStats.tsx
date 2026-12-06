import { modeledSelfPoweredLabel, solarSuppliedSharePercent } from '../lib/types';
import { Step, Totals, kw, netCost, periodAt, type Tariff } from '../lib/sim';

type Props = { step: Step; t: Totals; cap: number; vertical?: boolean; part?: 'self' | 'rest'; tariff?: Tariff };

export default function LiveStats({ step, t, cap, vertical, part, tariff }: Props) {
  const soc = step.socOld + step.socSun + step.socGrid;
  const gridNet = step.exportKw - step.gridHome - step.chargeGrid;
  const net = netCost(t);
  const selfPct = solarSuppliedSharePercent(t);
  const socPct = cap > 0 ? Math.min(100, Math.round((soc / cap) * 100)) : 0;
  const items: [string, string, string][] = [  // [label, value, tone]
    ['Solar output', kw(step.solarMade), 'chart-2'],
    ['Home', kw(step.load), 'chart-1'],
    ['Battery charge', socPct >= 100 ? 'Full' : `${socPct}%`, 'chart-3'],
    ['Grid', gridNet > 0.05 ? `↑${kw(gridNet)}` : gridNet < -0.05 ? `↓${kw(-gridNet)}` : 'Idle', 'chart-4'],
    ['Cost so far', `${net < 0 ? '-' : ''}$${Math.abs(net).toFixed(2)}`, 'chart-5'],
    ['Modelled solar-supplied use', modeledSelfPoweredLabel(selfPct), 'chart-3'],
  ];
  if (part === 'self') {
    const battOut = step.battSun + step.battOld + step.battGrid;
    const h = step.hour % 24;
    const status =
      step.chargeGrid > 0.05 ? 'Charging battery from grid'
      : step.chargeSun > 0.05 && socPct < 100 ? 'Charging battery from solar'
      : cap > 0 && socPct >= 100 && step.solarMade > 0.05 ? (step.exportKw > 0.05 ? 'Battery full · exporting solar' : 'Battery at full capacity')
      : step.solarMade < 0.05 && h >= 15 && battOut > 0.05 ? 'Solar done · battery powering home'
      : battOut > 0.05 ? 'Battery powering home'
      : step.solarMade < 0.05 && h >= 15 ? 'Solar finished for the day · on grid'
      : step.solarMade > 0.05 && step.exportKw > 0.05 ? 'Solar powering home · exporting spare'
      : step.solarMade > 0.05 ? 'Solar powering home'
      : 'Running on grid power';
    let period = '';
    if (tariff && tariff.mode !== 'flat') {
      const cur = periodAt(tariff, h);
      let end = Math.floor(h) + 1;
      while (end < Math.floor(h) + 24 && periodAt(tariff, end % 24) === cur) end++;
      const e = end % 24;
      const lbl = e === 0 ? '12am' : e === 12 ? '12pm' : e < 12 ? `${e}am` : `${e - 12}pm`;
      const name = cur === 'offpeak' ? 'Off-peak' : cur.charAt(0).toUpperCase() + cur.slice(1);
      period = `${name} until ${lbl}`;
    }
    return (
      <div className="rounded-xl border-[2px] border-[#13204b] px-3 py-1.5 text-center shadow-[2px_2px_0_#13204b]" style={{ background: 'hsl(var(--chart-3) / 0.7)' }}>
        <div className="font-display text-sm sm:text-base leading-tight text-[#13204b]">{status}</div>
        {period && <div className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-wider text-[#13204b]/75 mt-0.5">{period}</div>}
      </div>
    );
  }
  const shown = items.filter(([l]) => (part !== 'rest' || l !== 'Modelled solar-supplied use') && (cap > 0 || l !== 'Battery charge'));
  return (
    <div style={vertical ? { gridTemplateRows: `repeat(${shown.length}, minmax(0, 1fr))` } : undefined} className={vertical ? 'grid h-full gap-1.5' : 'grid grid-cols-2 sm:grid-cols-3 gap-1.5'}>
      {shown.map(([label, value, tone]) => (
        <div key={label} className={`rounded-xl border-[2px] border-[#13204b] px-1.5 py-1 text-center min-w-0 flex flex-col justify-center shadow-[2px_2px_0_#13204b] ${vertical ? '' : 'min-h-[62px] py-2'}`} style={{ background: `hsl(var(--${tone}) / 0.7)` }}>
          <div className="text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider text-[#13204b]/75 leading-tight">{label}</div>
          <div className="font-display text-base sm:text-xl leading-tight tabular-nums whitespace-nowrap mt-0.5 text-[#13204b]">{value}</div>
        </div>
      ))}
    </div>
  );
}
