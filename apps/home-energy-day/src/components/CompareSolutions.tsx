import { ArrowRight, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Button } from '@project/components/ui/button';

export default function CompareSolutions({ onCustomize }: { onCustomize: () => void }) {
  return <section className="box-border w-full min-w-0 max-w-full overflow-hidden rounded-2xl border-[3px] border-[#13204b] bg-white p-4 shadow-[5px_5px_0_#13204b] sm:p-5">
    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border-[3px] border-[#13204b] bg-[#ffc93c] text-[#13204b] shadow-[2px_2px_0_#13204b]">
        <Sparkles className="h-6 w-6" strokeWidth={2.5} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-serif text-2xl font-bold text-[#13204b]">Compare Solutions</h2>
        <p className="mt-1 text-sm leading-snug text-muted-foreground">Try different system sizes or optimise for a goal like fastest break even, best return, or greater energy independence.</p>
      </div>
      <Button type="button" onClick={onCustomize} className="w-full shrink-0 justify-center gap-2 font-extrabold sm:w-auto">
        <SlidersHorizontal className="h-4 w-4" />Adjust system <ArrowRight className="h-4 w-4" />
      </Button>
    </div>
  </section>;
}
