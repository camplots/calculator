import { useMemo } from 'react';
import { DT, Step, STEPS } from '../lib/sim';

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


/** Shared cumulative flow tally used in both animated views. `elapsed` is hours from the 7am start. */
export default function EnergyTally({ steps, elapsed, hasBattery }: { steps: Step[]; elapsed: number; hasBattery: boolean }) {
  const { rows } = useMemo(() => {
    type FlowTotals = Record<LinkKey, number> & { loss: number };
    const cumulative = (t: number): FlowTotals => {
      const i = Math.min(STEPS - 1, Math.max(0, Math.floor(t / DT)));
      const flows = Object.fromEntries(LINKS.map((link) => {
        const prior = steps.slice(0, i).reduce((sum, step) => sum + link.kw(step) * DT, 0);
        return [link.key, prior + link.kw(steps[i]) * (t - i * DT)];
      })) as Record<LinkKey, number>;
      const priorLoss = steps.slice(0, i).reduce((sum, step) => sum + step.efficiencyLoss * DT, 0);
      return { ...flows, loss: priorLoss + steps[i].efficiencyLoss * (t - i * DT) };
    };
    const total = cumulative(24);
    const boundedElapsed = Math.min(24, Math.max(0, elapsed));
    // At the completed-day boundary, use the full-day result directly rather than
    // interpolating the final half-hour; this keeps every whole-kWh dot visible.
    const now = boundedElapsed >= 24 ? total : cumulative(boundedElapsed);
    // grid → home is never shown as zero: every home draws a little from the grid, so floor it at 0.5 kWh over the day
    total.gridHome = Math.max(total.gridHome, 0.5);
    now.gridHome = Math.max(now.gridHome, 0.5 * (boundedElapsed / 24));
    const rows = [
      ...LINKS.filter((link) => link.key === 'gridHome' || total[link.key] >= 0.5).map((link) => ({ key: link.key, label: link.label, color: link.color, now: now[link.key], total: total[link.key] })),
      ...(hasBattery && total.loss >= 0.5 ? [{ key: 'loss', label: 'Battery charging losses', color: '#cbd5e1', now: now.loss, total: total.loss }] : []),
    ];
    return { rows };
  }, [steps, elapsed, hasBattery]);

  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="nb-card bg-[#fff0a8] p-3 sm:p-4">
      <h4 className="font-display text-lg sm:text-xl leading-none text-[#13204b]">Today’s energy tally</h4>
      <div className="mt-2 space-y-1">
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,8.5rem)_1fr_3.5rem] sm:grid-cols-[11rem_1fr_4rem] items-center gap-2">
            <span className="truncate text-xs sm:text-sm font-bold">{row.label}</span>
            <span className="relative h-3 rounded-full border-2 border-[#13204b] bg-white overflow-hidden">
              <i className="absolute inset-y-0 left-0" style={{ width: `${(row.now / max) * 100}%`, background: row.color }} />
            </span>
            <span className="text-right text-xs font-semibold tnum text-[#13204b]/80">{row.now.toFixed(1)} kWh</span>
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm">No energy moved today.</p>}
        {rows.some((row) => row.key === 'loss') && <p className="pt-1 text-[11px] leading-snug text-[#13204b]/70">Some energy is lost as heat during battery charging; it’s included in this tally.</p>}
      </div>
    </div>
  );
}
