import { ArrowRight, BatteryCharging, CalendarClock, ChevronDown, ExternalLink, Zap } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import type { Uplift } from '../lib/types';

const BATTERY_COMPARISON_URL = 'https://compare.batteries.wattsbetter.com.au/';

type ChoiceProps = {
  step: string;
  title: string;
  summary: string;
  detail: React.ReactNode;
  icon: typeof BatteryCharging;
  tint: string;
  action: React.ReactNode;
};

function Choice({ step, title, summary, detail, icon: Icon, tint, action }: ChoiceProps) {
  return <article className="min-w-0 rounded-2xl border-[3px] border-[#13204b] bg-white p-3.5 text-[#13204b] shadow-[4px_4px_0_#ffc93c] sm:p-4">
    <div className="flex min-w-0 items-start gap-3">
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border-[3px] border-[#13204b] ${tint} shadow-[2px_2px_0_#13204b]`}>
        <Icon className="h-5 w-5" strokeWidth={2.5} />
      </span>
      <div className="min-w-0 flex-1">
        <span className="inline-flex rounded-full bg-[#ff7a2f] px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">STEP {step}</span>
        <h3 className="mt-1 font-serif text-xl font-bold leading-tight">{title}</h3>
        <p className="mt-1 text-sm leading-snug text-[#13204b]/75">{summary}</p>
      </div>
    </div>
    <details className="group mt-3 rounded-xl bg-[#f5f7fc] px-3 py-2.5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
        <span><span className="group-open:hidden">More info</span><span className="hidden group-open:inline">Less info</span></span>
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="pt-2 text-sm leading-relaxed text-[#13204b]/80">{detail}</div>
    </details>
    <div className="mt-3">{action}</div>
  </article>;
}

export default function NextStep({ onSchedule, uplift }: { onSchedule: () => void; uplift: Uplift | null }) {
  const planGain = uplift?.better && uplift.figures.planSaving > 20
    ? Math.round(uplift.figures.planSaving / 10) * 10
    : null;
  return <section className="overflow-hidden rounded-2xl border-[3px] border-[#13204b] bg-[#13204b] shadow-[5px_5px_0_#ff7a2f]">
    <div className="px-4 pb-1 pt-5 text-center sm:px-6">
      <p className="text-xs font-extrabold uppercase tracking-widest text-[#ffc93c]">Your next steps</p>
      <h2 className="mt-1 font-serif text-3xl leading-tight text-white sm:text-4xl">What’s next?</h2>
      <p className="mx-auto mt-2 max-w-2xl text-sm leading-snug text-white/80">Choose any path that’s useful to you. Open each section for more detail, or go straight to the next step.</p>
    </div>
    <div className="grid min-w-0 gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-6 lg:grid-cols-3">
      <Choice
        step="01"
        title="Compare battery brands"
        summary="See how real battery brands and capacities compare."
        detail={<p>This calculator uses average battery prices. The brand and model you choose can change the expected installed price significantly, so compare actual options before making a decision.</p>}
        icon={BatteryCharging}
        tint="bg-[#ffc93c]"
        action={<div><Button asChild className="w-full justify-center gap-2 font-extrabold"><a href={BATTERY_COMPARISON_URL} target="_blank" rel="noopener noreferrer">Open Battery Comparison <ExternalLink className="h-4 w-4" /></a></Button><p className="mt-1.5 text-center text-xs text-[#13204b]/65">Opens in a new tab — your calculator stays open.</p></div>}
      />
      <Choice
        step="02"
        title="Find the right electricity plan"
        summary={planGain ? `The right plan could add around $${planGain.toLocaleString()} in yearly savings.` : 'Your battery and electricity plan work best when chosen together.'}
        detail={<div className="space-y-2">
          <p>The calculator’s savings use your current plan. A battery can open up plans with better battery rates, wholesale export opportunities, or low-cost and free daytime charging.</p>
          <p>It’s best to discuss your plan after narrowing down the battery brand: battery features and charging options affect which electricity plan will suit your home best.</p>
        </div>}
        icon={Zap}
        tint="bg-[#7cc4ff]"
        action={<Button type="button" variant="outline" onClick={onSchedule} className="w-full justify-center gap-2 border-2 border-[#13204b] bg-white font-extrabold">Discuss plans in a 15-min chat <ArrowRight className="h-4 w-4" /></Button>}
      />
      <Choice
        step="03"
        title="Schedule a 15-min chat"
        summary="Choose a time to talk through your options and get your questions answered."
        detail={<p>We can help you compare battery choices, understand installer pricing, and plan the next steps for your home.</p>}
        icon={CalendarClock}
        tint="bg-[#7fdc9a]"
        action={<Button type="button" onClick={onSchedule} className="btn-go w-full justify-center gap-2 font-extrabold">Choose a time <ArrowRight className="h-4 w-4" /></Button>}
      />
    </div>
  </section>;
}
