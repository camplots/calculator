import { CalendarCheck, Check, ShieldCheck } from 'lucide-react';
import { Button } from '@project/components/ui/button';

const COVERS = [
  'Specific pricing from the Watts Better installer network',
  'Battery brands and pricing for each option',
  'Meter box and switchboard requirements',
  'A specific energy plan recommendation',
  'Time for your questions and discussion',
];

/**
 * The "Schedule a 15-min Chat" card. It holds no form of its own: with a Portal the button opens the visitor's booking page, and without
 * one the app takes their details first (verified email, Portal created) and then opens the booking page — see scheduleChat in App.
 */
export default function BookChat({ highlight, onSchedule }: { highlight?: boolean; onSchedule: () => void }) {
  return (
    <div className={`rounded-2xl p-4 sm:p-5 bg-primary text-primary-foreground shadow-[var(--shadow-soft)] ${highlight ? 'ring-4 ring-accent/60' : ''}`}>
      <h3 className="font-serif text-xl sm:text-2xl font-bold"><span className="text-accent">Next step –</span> Schedule a 15-min Chat</h3>
      <p className="text-sm opacity-80 mt-1">Get the full recommendation and talk through the details for your home.</p>
      <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 mt-3 text-sm">
        {COVERS.map((c) => <li key={c} className="flex gap-2"><Check className="w-4 h-4 mt-0.5 text-accent shrink-0" />{c}</li>)}
      </ul>
      <div className="mt-4 rounded-xl bg-primary-foreground/10 p-3 text-sm flex gap-3">
        <ShieldCheck className="w-5 h-5 text-accent shrink-0 mt-0.5" />
        <p><b>Why a Watts Better installer?</b> We’re the only business in Queensland that arranges <b>independent inspections of every install</b> through the Watts Better network, a feature standard to Watts Better installer introductions. You also get expert guidance on choosing the right solution and brand, and a quality, compliant installation.</p>
      </div>
      <Button className="mt-4 w-full sm:w-auto bg-accent text-accent-foreground hover:bg-accent/90" onClick={onSchedule}>
        <CalendarCheck className="w-4 h-4 mr-1" />Schedule my chat
      </Button>
    </div>
  );
}
