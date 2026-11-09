import { useMemo } from 'react';
import { BATT_EFF, DT, Step, STEPS } from '../lib/sim';

const SUN = '#ffc93c';
const GRID = '#b7a4f4';
const BATT = '#6fe0b0';

type LinkKey = 'solarHome' | 'solarBatt' | 'solarGrid' | 'gridHome' | 'gridBatt' | 'battHome';
const LINKS: { key: LinkKey; label: string; color: string; kw: (s: Step) => number }[] = [
  { key: 'solarHome', label: 'Solar → home', color: SUN, kw: (s) => s.sunHome },
  { key: 'solarBatt', label: 'Solar → battery', color: SUN, kw: (s) => s.chargeSun },
  { key: 'solarGrid', label: 'Solar → grid (exported)', color: SUN, kw: (s) => s.exportKw },
  { key: 'gridHome', label: 'Grid → home', color: GRID, kw: (s) => s.gridHome },
  { key: 'gridBatt', label: 'Grid → battery', color: GRID, kw: (s) => s.chargeGrid },
  { key: 'battHome', label: 'Battery → home', color: BATT, kw: (s) => s.battSun + s.battOld + s.battGrid },
];

function Dots({ n, color }: { n: number; color: string }) {
  // Keep one visible dot for every whole kWh, including the complete-day total.
  return <span className="flex flex-wrap gap-1">{Array.from({ length: Math.floor(n) }, (_, i) => <i key={i} className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#13204b]" style={{ background: color }} />)}</span>;
}

/** Shared cumulative flow tally used in both animated views. `elapsed` is hours from the 7am start. */
export default function EnergyTally({ steps, elapsed, hasBattery }: { steps: Step[]; elapsed: number; hasBattery: boolean }) {
  const { rows } = useMemo(() => {
    const cumulative = (t: number) => Object.fromEntries(LINKS.map((link) => {
      const i = Math.min(STEPS - 1, Math.max(0, Math.floor(t / DT)));
      const prior = steps.slice(0, i).reduce((sum, step) => sum + link.kw(step) * DT, 0);
      return [link.key, prior + link.kw(steps[i]) * (t - i * DT)];
    })) as Record<LinkKey, number>;
    const total = cumulative(24);
    const boundedElapsed = Math.min(24, Math.max(0, elapsed));
    // At the completed-day boundary, use the full-day result directly rather than
    // interpolating the final half-hour; this keeps every whole-kWh dot visible.
    const now = boundedElapsed >= 24 ? total : cumulative(boundedElapsed);
    const loss = (c: Record<LinkKey, number>) => (c.solarBatt + c.gridBatt) * (1 - BATT_EFF);
    const rows = [
      ...LINKS.filter((link) => total[link.key] >= 0.5).map((link) => ({ key: link.key, label: link.label, color: link.color, now: now[link.key], total: total[link.key] })),
      ...(hasBattery && loss(total) >= 0.5 ? [{ key: 'loss', label: 'Efficiency loss', color: '#cbd5e1', now: loss(now), total: loss(total) }] : []),
    ];
    return { rows };
  }, [steps, elapsed, hasBattery]);

  return (
    <div className="nb-card bg-[#fff0a8] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-display text-2xl leading-none text-[#13204b]">Today’s energy tally</h4>
        <span className="nb-pill bg-white">1 dot = 1 kWh</span>
      </div>
      <div className="mt-3 space-y-3">
        {rows.map((row) => (
          <div key={row.key} className="grid sm:grid-cols-[190px_1fr] gap-x-3 gap-y-1 items-start">
            <p className="text-sm font-bold flex items-baseline justify-between sm:block"><span>{row.label}</span><span className="sm:block text-xs font-semibold tnum text-[#13204b]/70">{row.now.toFixed(1)} of {row.total.toFixed(1)} kWh</span></p>
            <div className="min-h-[18px]"><Dots n={row.now} color={row.color} /></div>
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm">No energy moved today.</p>}
        {rows.some((row) => row.key === 'loss') && <p className="text-xs text-[#13204b]/70">Efficiency loss: the battery gives back about {Math.round(BATT_EFF * 100)}% of the energy put into it — the rest is lost as heat.</p>}
      </div>
    </div>
  );
}
