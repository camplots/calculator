import { ChevronDown, Flame, Moon, Sun, Timer } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@project/components/ui/collapsible';
import { cn } from '@project/components/lib/utils';
import { Tariff, dollars } from '../lib/sim';
import { controlledWords } from '../lib/controlled';

export { configOf } from '../lib/controlled';

/**
 * Explains the customer's controlled load and lets them choose: leave it overnight on its own tariff, or move it to a timer that runs in
 * the middle of the day on solar. `yearly` is what the timer is worth a year with the system being looked at (negative if it would cost more).
 */
export default function ControlledLoadCard({ tariff, onChange, yearly, className }: {
  tariff: Tariff; onChange: (timer: boolean) => void; yearly?: number | null; className?: string;
}) {
  const words = controlledWords(tariff);
  if (!words) return null;
  const timer = !!tariff.controlled?.timer;
  const worth = typeof yearly === 'number' && Number.isFinite(yearly) ? Math.round(yearly) : null;
  const choice = (on: boolean, Icon: typeof Moon, title: string, sub: string) => (
    <button type="button" onClick={() => onChange(on)} aria-pressed={timer === on}
      className="wb-choice relative min-h-20 flex-1 rounded-xl p-3 pr-10 text-left transition-all">
      <span className="flex items-center gap-2 font-bold text-sm"><Icon className="w-4 h-4 shrink-0" />{title}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{sub}</span>
      <span aria-hidden="true" className="absolute right-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full border-2 border-foreground bg-background text-[11px] font-black">{timer === on ? '✓' : ''}</span>
    </button>
  );
  return (
    <div className={cn('rounded-2xl border-[3px] border-[#13204b] bg-[#fff7d1] p-3.5 sm:p-4 shadow-[4px_4px_0_#13204b]', className)}>
      <p className="font-serif text-base sm:text-lg font-bold flex items-center gap-2 text-[#13204b]"><Flame className="w-5 h-5 shrink-0" />Your controlled load</p>
      <p className="text-xs sm:text-sm text-[#13204b]/85 mt-1.5">{words.what}</p>
      <p className="text-sm font-bold text-[#13204b] mt-3">Would you put it on a daytime timer to use your solar?</p>
      <div className="flex flex-col sm:flex-row gap-2 mt-2">
        {choice(false, Moon, 'Leave it as it is', 'Overnight, on its own tariff')}
        {choice(true, Timer, 'Put it on a daytime timer', 'Runs midday on your solar')}
      </div>
      {worth !== null && (
        <p className={cn('text-sm font-semibold mt-3 rounded-lg px-3 py-2', worth >= 0 ? 'bg-emerald-500/15 text-emerald-900' : 'bg-amber-500/20 text-amber-900')}>
          {worth >= 0
            ? `With the system you’re looking at, the timer is worth about ${dollars(worth)} a year more than leaving it overnight.`
            : `With the system you’re looking at, the timer would cost about ${dollars(-worth)} a year more than leaving it overnight, so we’d leave it as it is.`}
          {' '}{timer ? 'Your results use the timer.' : 'Your results leave it overnight.'}
        </p>
      )}
      <Collapsible className="mt-3">
        <CollapsibleTrigger className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#13204b] underline"><Sun className="w-4 h-4" />What a daytime timer changes<ChevronDown className="w-4 h-4" /></CollapsibleTrigger>
        <CollapsibleContent className="pt-2 space-y-2 text-xs sm:text-sm text-[#13204b]/90">
          <p>{words.timer}</p>
          <p><b>On your bill:</b> {words.changes}</p>
          <p><b>Worth knowing:</b> {words.caveats}</p>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
