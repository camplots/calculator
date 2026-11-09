import { ArrowRight, ExternalLink, Gavel, Tags, UserRound, Zap } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import type { Lead } from './PortalPanel';

const BENEFITS = [
  { title: 'Explore brand-specific pricing', detail: 'Compare battery options by brand and capacity.', icon: Tags, tone: 'bg-[#ffc93c]' },
  { title: 'Find your optimal energy plan', detail: 'See which plan best fits your home and system.', icon: Zap, tone: 'bg-[#7cc4ff]' },
  { title: 'Put your project to tender', detail: 'Invite installers to quote on your proposed system.', icon: Gavel, tone: 'bg-[#7fdc9a]' },
];

export default function NextStep({ lead, onUnlock }: {
  lead: Lead | null;
  onUnlock: () => void;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border-[3px] border-[#13204b] bg-[#13204b] shadow-[5px_5px_0_#ff7a2f]">
      <div className="px-4 pt-5 pb-1 text-center sm:px-6">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#ffc93c]">Your next steps</p>
        <h3 className="mt-1 font-serif text-2xl leading-tight text-white sm:text-3xl">Unlock 3 key enhancements</h3>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-6">
        {BENEFITS.map(({ title, detail, icon: Icon, tone }, index) => (
          <article key={title} className="flex items-center gap-3 rounded-2xl border-[3px] border-[#13204b] bg-white px-3 py-2.5 text-left shadow-[4px_4px_0_#ffc93c] sm:flex-col sm:gap-2 sm:px-4 sm:py-4 sm:text-center">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border-[3px] border-[#13204b] ${tone} text-[#13204b] shadow-[2px_2px_0_#13204b] sm:h-14 sm:w-14`}>
              <Icon className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={2.5} />
            </span>
            <div className="min-w-0">
              <span className="inline-block rounded-full bg-[#ff7a2f] px-2 py-px font-mono text-[10px] font-extrabold text-white">STEP 0{index + 1}</span>
              <p className="mt-0.5 text-base font-extrabold leading-tight text-[#13204b] sm:text-lg">{title}</p>
              <p className="text-xs leading-snug text-[#13204b]/80 sm:text-sm">{detail}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="flex justify-center px-4 pb-6 sm:px-6">
        {lead?.portalUrl ? (
          <Button asChild className="btn-go w-full whitespace-normal py-3 text-center leading-snug sm:w-auto">
            <a href={lead.portalUrl} target="_blank" rel="noopener noreferrer">
              <UserRound className="mr-1.5 h-4 w-4" />Open your full report
              <ExternalLink className="ml-1.5 h-3.5 w-3.5 opacity-70" />
            </a>
          </Button>
        ) : lead ? (
          <p className="rounded-xl bg-white px-3 py-3 text-center text-sm font-semibold text-[#13204b]">Your Portal is being set up — we’ll email you when it’s ready.</p>
        ) : (
          <Button className="btn-go h-auto w-full animate-pulse whitespace-normal rounded-full border-[3px] border-white px-8 py-5 text-center text-lg font-extrabold leading-snug shadow-[0_0_0_6px_rgba(255,201,60,0.45),5px_5px_0_#ffc93c] hover:animate-none sm:w-auto sm:text-xl" onClick={onUnlock}>
            Improve the recommendation with above upgrades<ArrowRight className="ml-2 h-6 w-6" strokeWidth={3} />
          </Button>
        )}
      </div>
    </section>
  );
}
