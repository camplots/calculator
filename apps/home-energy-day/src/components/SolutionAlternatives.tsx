import { Check } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import type { Pick } from '../lib/types';
import { fmtKw } from '../lib/types';
import { dollars } from '../lib/sim';

function titleOf(pick: Pick) {
  const names: string[] = [];
  if (pick.keys.includes('roi')) names.push('Best Overall');
  if (pick.keys.includes('payback')) names.push('Fastest Payback');
  if (pick.keys.includes('independence')) names.push('Most Energy Independent');
  return names.join(' & ');
}

const sizeOf = (pick: Pick) => `${pick.o.newPv > 0 ? `+${fmtKw(pick.o.newPv)} kW solar` : 'No new solar'} · ${fmtKw(pick.o.cap)} kWh battery`;
const keyOf = (pick: Pick) => pick.keys.join('-');

export default function SolutionAlternatives({ picks, selectedKey, onSelect }: {
  picks: Pick[];
  selectedKey: string;
  onSelect: (pick: Pick) => void;
}) {
  if (picks.length < 2) return null;
  const current = picks.find((p) => keyOf(p) === selectedKey);
  return (
    <section className="space-y-2 rounded-2xl border-[3px] border-[#13204b] bg-white p-3.5 sm:p-4 shadow-[4px_4px_0_#13204b]">
      <div>
        <h2 className="font-serif text-xl font-bold">Explore alternate system solutions</h2>
        <p className="text-sm text-muted-foreground">The system running above is shown below. Pick another to see its day and savings instead.</p>
      </div>
      <Select value={current ? selectedKey : undefined} onValueChange={(k) => { const p = picks.find((x) => keyOf(x) === k); if (p) onSelect(p); }}>
        <SelectTrigger className="h-auto min-h-14 border-2 border-[#13204b] py-2 text-center [&>span]:flex-1 [&>span]:text-center [&>span]:justify-center">
          <SelectValue placeholder="Your own tweaked system — choose a recommended one" />
        </SelectTrigger>
        <SelectContent>
          {picks.map((p) => (
            <SelectItem key={keyOf(p)} value={keyOf(p)} className="py-2">
              <span className="block text-[11px] font-extrabold uppercase tracking-wide text-[#13204b]/70">
                {titleOf(p)}{keyOf(p) === selectedKey ? ' · now running' : ''}
              </span>
              <span className="block font-bold text-[#13204b]">{sizeOf(p)}</span>
              <span className="block text-xs text-muted-foreground">{dollars(p.o.upfront)} upfront · saves {dollars(p.o.yearlySaving)}/yr · {p.o.payback < 50 ? `${p.o.payback.toFixed(1)} yr payback` : 'no payback'}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {current && <p className="flex items-center gap-1.5 text-xs font-semibold text-[#13204b]/80"><Check className="h-3.5 w-3.5" />Now running: {titleOf(current)} — {current.blurb}</p>}
    </section>
  );
}
