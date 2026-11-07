import { ArrowRight, ExternalLink, Check, UserRound } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import type { Lead } from './PortalPanel';

const FEATURES = [
  'Explore brand specific pricing',
  'Determine optimal Energy Plan',
  'Put to tender',
];

export default function NextStep({ lead, onUnlock }: {
  lead: Lead | null;
  onUnlock: () => void;
}) {
  return (
    <div className="rounded-2xl p-4 sm:p-5 border-[3px] border-[#13204b] bg-[#d6ecff] shadow-[5px_5px_0_#13204b] space-y-4">
      <ul className="grid sm:grid-cols-3 gap-x-4 gap-y-2 text-sm font-semibold">
        {FEATURES.map((feature) => (
          <li key={feature} className="flex gap-2">
            <Check className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={3} />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      {lead?.portalUrl ? (
        <Button asChild className="btn-go w-full sm:w-auto whitespace-normal h-auto min-h-10 py-2.5 text-center leading-snug">
          <a href={lead.portalUrl} target="_blank" rel="noopener noreferrer">
            <UserRound className="w-4 h-4 mr-1.5" />Generate your full report
            <ExternalLink className="w-3.5 h-3.5 ml-1.5 opacity-70" />
          </a>
        </Button>
      ) : lead ? (
        <p className="text-sm font-semibold">Your Portal is being set up — we’ll email you when it’s ready.</p>
      ) : (
        <Button className="btn-go w-full sm:w-auto whitespace-normal h-auto min-h-10 py-2.5 text-center leading-snug" onClick={onUnlock}>
          Generate your full report<ArrowRight className="w-4 h-4 ml-1.5" />
        </Button>
      )}
    </div>
  );
}
