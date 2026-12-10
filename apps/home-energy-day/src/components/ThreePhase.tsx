import { Zap } from 'lucide-react';
import { cn } from '@project/components/lib/utils';
import { THREE_PHASE_CAP } from '../lib/types';

export default function ThreePhase({ value, onChange }: { value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <div className={cn('rounded-2xl border-2 bg-card p-3.5 sm:p-5 animate-in fade-in slide-in-from-top-2 duration-500', value === null && 'glow-pulse')} role="group" aria-label="Does your home have 3-phase power?" {...(value === null ? { 'data-needs-answer': '' } : {})}>
      <p className="font-semibold text-sm flex items-center gap-2"><Zap className="w-4 h-4 text-accent" />Does your home have 3-phase power?</p>
      <p className="text-xs text-muted-foreground mt-1">Batteries over {THREE_PHASE_CAP} kWh can use a larger 20 kW inverter, which needs 3-phase power. Check your switchboard or ask your electrician if unsure.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={value === true} onClick={() => onChange(true)} className="wb-choice min-h-12 rounded-full px-3 py-2 text-sm font-extrabold transition-all">Yes, 3-phase</button>
        <button type="button" aria-pressed={value === false} onClick={() => onChange(false)} className="wb-choice min-h-12 rounded-full px-3 py-2 text-sm font-extrabold transition-all">No / not sure</button>
      </div>
      {value === true && <p className="text-[11px] mt-2">3-phase: 10 kW inverter up to {THREE_PHASE_CAP} kWh, stepping up to 20 kW for larger batteries.</p>}
      {value === false && <p className="text-[11px] mt-2">Single-phase (or unsure): every battery uses a 10 kW inverter.</p>}
    </div>
  );
}
