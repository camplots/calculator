import { ArrowRight } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import type { Pick } from '../lib/types';
import { fmtKw } from '../lib/types';
import { dollars } from '../lib/sim';

function titleOf(pick: Pick) {
  if (pick.keys.includes('roi')) return 'Best Overall';
  if (pick.keys.includes('payback')) return 'Fastest Payback';
  return 'Most Energy Independent';
}

function toneOf(pick: Pick) {
  if (pick.keys.includes('roi')) return 'solution-overall';
  if (pick.keys.includes('payback')) return 'solution-payback';
  return 'solution-independent';
}

export default function SolutionAlternatives({ picks, selectedKey, onSelect }: {
  picks: Pick[];
  selectedKey: string;
  onSelect: (pick: Pick) => void;
}) {
  const alternatives = picks.filter((pick) => pick.keys.join('-') !== selectedKey);
  if (!alternatives.length) return null;
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-serif text-xl font-bold">Explore alternate system solutions</h2>
        <p className="text-sm text-muted-foreground">Choose another solution to see its day and savings instead.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {alternatives.map((pick) => (
          <article key={pick.keys.join('-')} className={`flex flex-col gap-3 rounded-2xl border-[3px] border-[#13204b] p-3.5 shadow-[4px_4px_0_#13204b] ${toneOf(pick)}`}>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#13204b]/70">{titleOf(pick)}</p>
              <p className="font-serif text-lg font-bold text-[#13204b]">
                {pick.o.newPv > 0 ? `+${fmtKw(pick.o.newPv)} kW solar` : 'No new solar'} · {fmtKw(pick.o.cap)} kWh battery
              </p>
              <p className="text-xs text-[#13204b]/75">{pick.blurb}</p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[#13204b]">
              <Metric label="Upfront" value={dollars(pick.o.upfront)} />
              <Metric label="Saves / yr" value={dollars(pick.o.yearlySaving)} />
              <Metric label="Payback" value={pick.o.payback < 50 ? `${pick.o.payback.toFixed(1)} yrs` : '—'} />
            </div>
            <Button className="w-full border-2 border-[#13204b] bg-white font-extrabold text-[#13204b] hover:bg-white/80" onClick={() => onSelect(pick)}>
              Use this system <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          </article>
        ))}
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-white/75 px-2 py-1.5">
    <p className="text-[10px] text-[#13204b]/70">{label}</p>
    <p className="text-xs font-extrabold tabular-nums">{value}</p>
  </div>;
}
