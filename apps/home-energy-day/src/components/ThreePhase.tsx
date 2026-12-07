import { Zap } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import { THREE_PHASE_CAP } from '../lib/types';

export default function ThreePhase({ value, onChange }: { value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <div className={cn('rounded-2xl border-2 bg-card p-3.5 sm:p-5 animate-in fade-in slide-in-from-top-2 duration-500', value === null && 'glow-pulse')} role="group" aria-label="Does your home have 3-phase power?" {...(value === null ? { 'data-needs-answer': '' } : {})}>
      <p className="font-semibold text-sm flex items-center gap-2"><Zap className="w-4 h-4 text-accent" />Does your home have 3-phase power?</p>
      <p className="text-xs text-muted-foreground mt-1">Batteries over {THREE_PHASE_CAP} kWh can use a larger 20 kW inverter, which needs 3-phase power. Check your switchboard or ask your electrician if unsure.</p>
      <div className="flex gap-2 mt-3">
        <Button size="sm" variant={value === true ? 'default' : 'outline'} onClick={() => onChange(true)}>Yes, 3-phase</Button>
        <Button size="sm" variant={value === false ? 'default' : 'outline'} onClick={() => onChange(false)}>No / not sure</Button>
      </div>
      {value === true && <p className="text-[11px] mt-2">3-phase: 10 kW inverter up to {THREE_PHASE_CAP} kWh, stepping up to 20 kW for larger batteries.</p>}
      {value === false && <p className="text-[11px] mt-2">Single-phase (or unsure): every battery uses a 10 kW inverter.</p>}
    </div>
  );
}
