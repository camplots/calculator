import { useState } from 'react';
import { z } from 'zod';
import { CalendarCheck, Check, ShieldCheck, Loader2, PartyPopper } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Label } from '@project/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { requestChat, RequestChatInputType } from 'zitejs/api';

const COVERS = [
  'Specific pricing from the Watts Better installer network',
  'Battery brands and pricing for each option',
  'Meter box and switchboard requirements',
  'A specific energy plan recommendation',
  'Time for your questions and discussion',
];
const TIMES = ['Weekday morning', 'Weekday afternoon', 'Weekday evening', 'Saturday'] as const;
const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email: z.string().email('Enter a valid email'),
  phone: z.string().refine((v) => v.replace(/\D/g, '').length >= 8, 'Enter a valid phone number'),
  suburb: z.string().trim().min(2, 'Enter your suburb'),
});
type Form = { name: string; email: string; phone: string; suburb: string; questions: string; preferredTime: RequestChatInputType['preferredTime'] };

function Field({ id, label, err, children }: { id: string; label: string; err?: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label htmlFor={id}>{label}</Label>{children}{err && <p className="text-xs text-destructive">{err}</p>}</div>;
}

function ChatForm({ summary, billYear, onDone }: { summary: string; billYear: number; onDone: (opened: boolean) => void }) {
  const [f, setF] = useState<Form>({ name: '', email: '', phone: '', suburb: '', questions: '', preferredTime: 'Weekday morning' });
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const check = schema.safeParse(f);
  const errs = touched && !check.success ? Object.fromEntries(check.error.issues.map((i) => [i.path[0], i.message])) : {};
  const up = (p: Partial<Form>) => setF({ ...f, ...p });
  const submit = async () => {
    setTouched(true);
    if (!check.success) return;
    setBusy(true);
    const tab = window.open('', '_blank');
    try {
      const { bookingUrl } = await requestChat({ ...f, systemSummary: summary, currentBillPerYear: Math.round(billYear) });
      if (bookingUrl && tab) tab.location.href = bookingUrl; else { tab?.close(); if (bookingUrl) window.location.href = bookingUrl; }
      onDone(!!bookingUrl);
    }
    catch { tab?.close(); toast.error('Couldn’t send your request. Please try again.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field id="n" label="Name" err={errs.name}><Input id="n" value={f.name} onChange={(e) => up({ name: e.target.value })} /></Field>
        <Field id="p" label="Phone" err={errs.phone}><Input id="p" type="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field>
        <Field id="e" label="Email" err={errs.email}><Input id="e" type="email" value={f.email} onChange={(e) => up({ email: e.target.value })} /></Field>
        <Field id="s" label="Suburb" err={errs.suburb}><Input id="s" value={f.suburb} onChange={(e) => up({ suburb: e.target.value })} /></Field>
      </div>
      <Field id="t" label="Best time for a call">
        <Select value={f.preferredTime} onValueChange={(v) => up({ preferredTime: v as Form['preferredTime'] })}>
          <SelectTrigger id="t"><SelectValue /></SelectTrigger>
          <SelectContent>{TIMES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <Field id="q" label="Anything you’d like to cover? (optional)"><Textarea id="q" rows={3} value={f.questions} onChange={(e) => up({ questions: e.target.value })} /></Field>
      <Button className="btn-go w-full" onClick={submit} disabled={busy || (touched && !check.success)}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Continue to pick a time'}</Button>
      <p className="text-[11px] text-muted-foreground text-center">Next, choose a time in our booking calendar.</p>
    </div>
  );
}

export default function BookChat({ summary, billYear, highlight, bookingUrl }: { summary: string; billYear: number; highlight?: boolean; bookingUrl?: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [opened, setOpened] = useState(false);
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
      <Button className="mt-4 w-full sm:w-auto bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => (bookingUrl ? window.open(bookingUrl, '_blank', 'noopener') : setOpen(true))} disabled={done}>
        {done ? <><Check className="w-4 h-4 mr-1" />Request sent</> : <><CalendarCheck className="w-4 h-4 mr-1" />Schedule my chat</>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif">{done ? 'You’re booked in' : 'Schedule your 15-minute chat'}</DialogTitle>
            <DialogDescription>{done ? (opened ? 'Thanks! Your booking calendar has opened in a new tab — pick a time that suits. We’ve also passed your details to a Watts Better advisor.' : 'Thanks! A Watts Better advisor will contact you to lock in a time.') : 'We’ll bring your report and the system you chose to the call.'}</DialogDescription>
          </DialogHeader>
          {done ? <div className="grid place-items-center py-6"><PartyPopper className="w-10 h-10 text-accent" /><Button className="mt-4" onClick={() => setOpen(false)}>Close</Button></div>
            : <ChatForm summary={summary} billYear={billYear} onDone={(o) => { setOpened(o); setDone(true); toast.success('Chat request sent'); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
