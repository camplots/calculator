import { ArrowRight, BatteryCharging, Check, SlidersHorizontal, Sun } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import type { Pick } from '../lib/types';
import { fmtKw } from '../lib/types';
import { dollars } from '../lib/sim';

const keyOf = (pick: Pick) => pick.keys.join('-');
const titleOf = (pick: Pick) => {
  const labels: string[] = [];
  if (pick.keys.includes('overall')) labels.push('Best overall');
  if (pick.keys.includes('roi')) labels.push('Best return over 10 years');
  if (pick.keys.includes('payback')) labels.push('Fastest break even');
  if (pick.keys.includes('independence')) labels.push('Most energy independent');
  return labels.join(' · ');
};
const same = (a: number, b: number) => Math.abs(a - b) < 1e-3;
const toneOf = (pick: Pick) => pick.keys.includes('overall')
  ? 'solution-overall'
  : pick.keys.includes('payback') || pick.keys.includes('roi') ? 'solution-payback' : 'solution-independent';
const payback = (years: number) => years < 50 ? `${years.toFixed(1)} yrs` : 'No payback';

function Metric({ label, value, positive = false }: { label: string; value: string; positive?: boolean }) {
  return <div className="min-w-0 rounded-lg border border-[#13204b]/15 bg-white/80 px-2 py-2 text-center">
    <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#13204b]/65 sm:text-[10px]">{label}</p>
    <p className={`mt-0.5 break-words text-sm font-extrabold leading-tight tnum sm:text-base ${positive ? 'text-emerald-700' : 'text-[#13204b]'}`}>{value}</p>
  </div>;
}

export default function CompareSolutions({ picks, selectedKey, onSelect, onCustomize, system }: {
  picks: Pick[];
  selectedKey: string;
  onSelect: (pick: Pick) => void;
  onCustomize: () => void;
  system: { newPv: number; cap: number; inverter?: number };
}) {
  if (!picks.length) return null;
  const ordered = [...picks].sort((a, b) => Number(b.keys.includes('overall')) - Number(a.keys.includes('overall')));
  return <section className="box-border w-full min-w-0 max-w-full overflow-hidden rounded-2xl border-[3px] border-[#13204b] bg-white p-3.5 shadow-[5px_5px_0_#13204b] sm:p-5">
    <div className="mb-4 flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-[#13204b] bg-[#ffc93c] text-[#13204b]"><Check className="h-5 w-5" strokeWidth={3} /></span>
      <div className="min-w-0">
        <h2 className="font-serif text-2xl font-bold text-[#13204b]">Compare Solutions</h2>
        <p className="mt-1 text-sm leading-snug text-muted-foreground">Side-by-side recommendations chosen for your home. Select one to explore its day and savings.</p>
      </div>
    </div>
    <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
      {ordered.map((pick) => {
        const key = keyOf(pick);
        const o = pick.o;
        const isCurrent = key === selectedKey && same(o.newPv, system.newPv) && same(o.cap, system.cap) && (system.inverter === undefined || same(o.inverter, system.inverter));
        return <article key={key} className={`box-border min-w-0 rounded-2xl border-[3px] border-[#13204b] p-3 shadow-[3px_3px_0_#13204b] sm:p-4 ${toneOf(pick)}`}>
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-[#13204b] bg-white/80 text-[#13204b]">
              {o.cap > 0 ? <BatteryCharging className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-[11px] font-extrabold uppercase leading-tight tracking-wide text-[#13204b]/75">{titleOf(pick)}</p>
                {isCurrent && <span className="rounded-full border border-[#13204b]/20 bg-white px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#13204b]">Current</span>}
              </div>
              <h3 className="mt-1 break-words font-serif text-lg font-bold leading-tight text-[#13204b]">
                {o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar` : 'No new solar'} · {fmtKw(o.cap)} kWh battery
              </h3>
              <p className="mt-1 text-xs leading-snug text-[#13204b]/75">{pick.blurb}</p>
            </div>
          </div>
          <div className="mt-3 grid min-w-0 grid-cols-2 gap-1.5 sm:grid-cols-4">
            <Metric label="Upfront" value={dollars(o.upfront)} />
            <Metric label="Saves / yr" value={dollars(o.yearlySaving)} positive />
            <Metric label="Payback" value={payback(o.payback)} />
            <Metric label="10-yr net" value={dollars(o.tenYear)} />
          </div>
          <Button type="button" size="sm" disabled={isCurrent} onClick={() => onSelect(pick)} className="mt-3 w-full justify-center gap-2 font-extrabold">
            {isCurrent ? <>Currently exploring <Check className="h-4 w-4" /></> : <>Explore this solution <ArrowRight className="h-4 w-4" /></>}
          </Button>
        </article>;
      })}
    </div>
    <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-[#13204b]/15 bg-[#f7f8fc] p-3 sm:flex-row sm:items-center sm:px-4">
      <div className="min-w-0">
        <p className="font-bold text-[#13204b]">Want to fine-tune a system?</p>
        <p className="text-sm text-muted-foreground">Adjust solar and battery size or optimise for a different goal.</p>
      </div>
      <Button type="button" variant="outline" onClick={onCustomize} className="w-full shrink-0 sm:w-auto"><SlidersHorizontal className="mr-2 h-4 w-4" />Adjust system</Button>
    </div>
  </section>;
}
