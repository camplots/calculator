import { useState } from 'react';
import { Loader2, Wand2, BatteryFull, BatteryWarning, BatteryMedium } from 'lucide-react';
import { toast } from 'sonner';
import { recommend } from 'zitejs/api';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import type { Settings, Step } from '../lib/sim';
import { fmtTime } from '../lib/sim';
import type { GoalKey, Home } from '../lib/types';

const GOALS: { key: GoalKey; label: string }[] = [
  { key: 'savings', label: 'Greatest bill reduction' },
  { key: 'independence', label: 'Most energy independent' },
  { key: 'payback', label: 'Fastest break even' },
  { key: 'roi', label: 'Best return over 10 years' },
  { key: 'overall', label: 'Best overall' },
];

/** Did the day's solar fill the battery? */
export function ChargeIndicator({ steps, cap }: { steps: Step[]; cap: number }) {
  if (cap <= 0) return null;
  let peak = 0, fullAt: number | null = null;
  for (const st of steps) {
    const soc = st.socOld + st.socSun + st.socGrid;
    if (soc > peak) peak = soc;
    if (fullAt === null && soc >= cap * 0.99) fullAt = st.hour;
  }
  const pct = Math.min(100, Math.round((peak / cap) * 100));
  const full = pct >= 99;
  const Icon = full ? BatteryFull : pct >= 70 ? BatteryMedium : BatteryWarning;
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border-2 px-3 py-2.5', full ? 'border-[hsl(var(--chart-3))] bg-[hsl(var(--chart-3)/0.15)]' : 'border-[#ff7a2f] bg-[#ff7a2f]/10')}>
      <Icon className="h-6 w-6 shrink-0 text-[#13204b]" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold text-[#13204b]">
          {full ? `Enough solar to fill the battery${fullAt !== null ? ` by ${fmtTime(fullAt)}` : ''}` : `Solar only fills the battery to ${pct}%`}
        </p>
        <div className="mt-1.5 h-2 rounded-full bg-muted overflow-hidden"><div className={cn('h-full', full ? 'bg-[hsl(var(--chart-3))]' : 'bg-[#ff7a2f]')} style={{ width: `${pct}%` }} /></div>
        {!full && <p className="mt-1 text-[11px] text-muted-foreground">Not enough production to charge to capacity on an average day — add panels or choose a smaller battery.</p>}
      </div>
    </div>
  );
}

export default function OptimisePanel({ home, s, set }: { home: Home; s: Settings; set: (p: Partial<Settings>) => void }) {
  const [goal, setGoal] = useState<GoalKey>('overall');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { result } = await recommend({ home, threePhase: !!s.threePhase });
      const o = result.goals?.[goal];
      if (!o) throw new Error('No result');
      set({ newPv: o.newPv, cap: o.cap, inverter: o.inverter, exportLimit: o.exportLimit, threePhase: o.threePhase, gridCharge: false });
      toast.success(`Optimised for ${GOALS.find((g) => g.key === goal)!.label.toLowerCase()} — adjust the sliders if you like`);
    } catch {
      toast.error('Couldn’t optimise right now. Please try again.');
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 rounded-xl border-2 border-[#13204b] bg-[#fff7d1] p-3">
      <p className="text-sm font-extrabold text-[#13204b]">Optimise for…</p>
      <div className="grid grid-cols-2 gap-2">
        {GOALS.map((g) => (
          <button key={g.key} type="button" onClick={() => setGoal(g.key)} aria-pressed={goal === g.key}
            className={cn('rounded-lg border-2 px-2 py-2 text-xs sm:text-sm font-bold leading-tight transition-colors', goal === g.key ? 'border-[#13204b] bg-[#ffc93c] text-[#13204b]' : 'border-[#13204b]/25 bg-white text-[#13204b]/80')}>
            {g.label}
          </button>
        ))}
      </div>
      <Button className="w-full" onClick={run} disabled={busy}>
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Wand2 className="w-4 h-4 mr-2" />}Optimise
      </Button>
    </div>
  );
}
