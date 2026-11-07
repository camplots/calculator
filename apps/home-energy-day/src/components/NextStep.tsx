import { ArrowRight, ExternalLink, Gavel, Tags, UserRound, Zap } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import type { Lead } from './PortalPanel';

const BENEFITS = [
  { title: 'Explore brand-specific pricing', detail: 'Compare battery options by brand and capacity.', icon: Tags },
  { title: 'Find your optimal energy plan', detail: 'See which plan best fits your home and system.', icon: Zap },
  { title: 'Put your project to tender', detail: 'Invite installers to quote on your proposed system.', icon: Gavel },
];

export default function NextStep({ lead, onUnlock }: {
  lead: Lead | null;
  onUnlock: () => void;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border-[3px] border-[#13204b] bg-[#d6ecff] shadow-[5px_5px_0_#13204b]">
      <div className="border-b-2 border-[#13204b]/15 px-4 py-4 sm:px-6 sm:py-5">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#13204b]/70">Your next step</p>
        <h2 className="mt-1 font-serif text-xl font-bold text-[#13204b] sm:text-2xl">Generate your full report to unlock</h2>
      </div>
      <div className="grid gap-3 p-3 sm:grid-cols-3 sm:gap-4 sm:p-5">
        {BENEFITS.map(({ title, detail, icon: Icon }, index) => (
          <article key={title} className="flex min-h-28 items-start gap-3 rounded-xl border-2 border-[#13204b]/15 bg-white p-3.5 sm:flex-col sm:gap-2.5 sm:p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-[#13204b] bg-[#ffc93c] text-[#13204b] shadow-[2px_2px_0_#13204b]">
              <Icon className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <div>
              <p className="text-sm font-extrabold leading-snug text-[#13204b]"><span className="mr-1 text-[#e05a22]">0{index + 1}</span>{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#13204b]/75">{detail}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="px-3 pb-3 sm:px-5 sm:pb-5">
        {lead?.portalUrl ? (
          <Button asChild className="btn-go w-full whitespace-normal py-3 text-center leading-snug sm:w-auto">
            <a href={lead.portalUrl} target="_blank" rel="noopener noreferrer">
              <UserRound className="mr-1.5 h-4 w-4" />Open your full report
              <ExternalLink className="ml-1.5 h-3.5 w-3.5 opacity-70" />
            </a>
          </Button>
        ) : lead ? (
          <p className="rounded-xl bg-white/70 px-3 py-3 text-sm font-semibold text-[#13204b]">Your Portal is being set up — we’ll email you when it’s ready.</p>
        ) : (
          <Button className="btn-go w-full whitespace-normal py-3 text-center leading-snug sm:w-auto" onClick={onUnlock}>
            Generate your full report<ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        )}
      </div>
    </section>
  );
}
