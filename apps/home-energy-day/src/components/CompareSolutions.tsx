import { ArrowRight, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Button } from '@project/components/ui/button';

export default function CompareSolutions({ onCustomize }: { onCustomize: () => void }) {
  return (
    <section className="relative w-full overflow-hidden rounded-2xl border border-primary/15 bg-white p-5 shadow-[0_8px_26px_-18px_rgba(19,32,75,0.42)] sm:p-6">
      <div className="absolute inset-y-0 left-0 w-1.5 bg-accent" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-5 pl-1 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/25 text-primary ring-1 ring-primary/10">
            <Sparkles className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#13204b]">Explore your options</span>
            </div>
            <h2 className="font-serif text-2xl font-bold leading-none text-primary sm:text-[1.7rem]">Compare solutions</h2>
            <p className="mt-2 max-w-xl text-sm font-medium leading-relaxed text-[#13204b]">
              Try different system sizes, or optimise for best overall, fastest break even, strongest ROI or most energy independent.
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={onCustomize}
          className="group h-12 w-full shrink-0 justify-center gap-2 rounded-full border-2 border-[#13204b] bg-secondary px-5 text-secondary-foreground shadow-[3px_3px_0_#13204b] transition-colors hover:bg-secondary/90 sm:w-auto"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Adjust system
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Button>
      </div>
    </section>
  );
}
