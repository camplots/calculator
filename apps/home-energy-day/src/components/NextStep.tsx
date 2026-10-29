import { ArrowRight, CalendarCheck, CalendarPlus, Check, ExternalLink, Lock, PlugZap, ShieldCheck, UserRound } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import type { Lead } from './PortalPanel';
import { slotShort } from './ChatTimePicker';
import { Uplift, upliftText } from '../lib/types';

const GETS = [
  'Your report, kept up to date in one place',
  'Compare your plan with a battery-friendly one',
  'Look through battery brands, if you’d like to',
  'A 15-min chat to choose a battery brand and get installer prices',
];

/**
 * The one "what next" card at the end of the day explorer. It bridges to the electricity plan (everything so far uses today's plan),
 * and the main button saves the results to the visitor's Portal, where real batteries are compared and shortlisted. The 15-min chat
 * is offered as a second button for anyone who would prefer to chat sooner.
 */
export default function NextStep({ lead, uplift, highlight, onUnlock, onSchedule }: {
  lead: Lead | null;
  uplift: Uplift | null;
  highlight?: boolean;
  onUnlock: () => void;
  onSchedule: () => void;
}) {
  const gain = uplift?.better ? uplift.wins[0] : null;
  return (
    <div className={cn('rounded-2xl p-4 sm:p-5 border-[3px] border-[#13204b] bg-[#d6ecff] shadow-[5px_5px_0_#13204b] space-y-3', highlight && 'ring-4 ring-[#ffc93c]')}>
      <h3 className="font-serif text-xl sm:text-2xl font-bold leading-tight"><span className="text-accent">Next step –</span> save your results to your Portal</h3>
      <p className="text-sm text-[#13204b]/80 flex gap-2">
        <PlugZap className="w-4 h-4 shrink-0 mt-0.5" />
        <span>These results use a typical battery price and the electricity plan you’re on today.{gain ? <> With the right plan and battery they could be <b>up to {upliftText(gain.pct)} better</b> ({gain.label}).</> : ' The right plan and battery can change them.'}</span>
      </p>
      <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        {GETS.map((c) => <li key={c} className="flex gap-2"><Check className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={3} />{c}</li>)}
      </ul>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
        {lead
          ? (lead.portalUrl
            ? <Button asChild className="btn-go w-full sm:w-auto whitespace-normal h-auto min-h-10 py-2.5 text-center leading-snug"><a href={lead.portalUrl} target="_blank" rel="noopener noreferrer"><UserRound className="w-4 h-4 mr-1.5" />Open my Portal<ExternalLink className="w-3.5 h-3.5 ml-1.5 opacity-70" /></a></Button>
            : <p className="text-sm font-semibold">Your Portal is being set up — we’ll email you when it’s ready.</p>)
          : <Button className="btn-go w-full sm:w-auto whitespace-normal h-auto min-h-10 py-2.5 text-center leading-snug" onClick={onUnlock}><Lock className="w-4 h-4 mr-1.5" />Save my results &amp; open my Portal<ArrowRight className="w-4 h-4 ml-1.5" /></Button>}
        {lead?.chatAt
          ? <span className="inline-flex items-center gap-1.5 text-sm font-bold"><CalendarCheck className="w-4 h-4" />15-min chat booked: {slotShort(lead.chatAt)}</span>
          : <Button type="button" variant="outline" onClick={onSchedule} className="w-full sm:w-auto h-auto min-h-10 py-2.5 whitespace-normal rounded-full border-[3px] border-[#13204b] bg-white text-[#13204b] font-extrabold shadow-[3px_3px_0_#13204b] hover:bg-[#ffc93c] hover:text-[#13204b] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all"><CalendarPlus className="w-4 h-4 mr-1.5 shrink-0" />Prefer to chat sooner? Schedule a 15-min chat</Button>}
      </div>
      <p className="text-xs text-[#13204b]/75 flex gap-2"><ShieldCheck className="w-4 h-4 shrink-0" /><span>Free, no obligation. In your chat we’ll help you choose a battery brand and give you installer prices. Every Watts Better install gets an independent inspection.</span></p>
    </div>
  );
}
