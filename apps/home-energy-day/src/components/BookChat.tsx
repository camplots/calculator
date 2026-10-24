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
import { requestChat, checkEmailVerified, RequestChatInputType } from 'zitejs/api';
import EmailVerify from './EmailVerify';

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

function ChatForm({ summary, billYear, onDone, onStep }: { summary: string; billYear: number; onDone: (bookingUrl: string | null, opened: boolean) => void; onStep: (step: 'form' | 'verify' | 'sending') => void }) {
  const [f, setF] = useState<Form>({ name: '', email: '', phone: '', suburb: '', questions: '', preferredTime: 'Weekday morning' });
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  // the form, then the email check (code or button in the email), then sending
  const [step, setStepState] = useState<'form' | 'verify' | 'sending'>('form');
  const [verified, setVerified] = useState<{ email: string; proof: string } | null>(null);
  const setStep = (s: 'form' | 'verify' | 'sending') => { setStepState(s); onStep(s); };
  const check = schema.safeParse(f);
  const errs = touched && !check.success ? Object.fromEntries(check.error.issues.map((i) => [i.path[0], i.message])) : {};
  const up = (p: Partial<Form>) => setF({ ...f, ...p });
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

  const send = async (proof: string) => {
    setStep('sending');
    try {
      const { bookingUrl } = await requestChat({ ...f, emailProof: proof, systemSummary: summary, currentBillPerYear: Math.round(billYear) });
      // this follows the email step, not a click, so the browser may refuse the new tab: the confirmation screen always offers the link
      const tab = bookingUrl ? window.open(bookingUrl, '_blank') : null;
      onDone(bookingUrl, !!tab);
    } catch {
      toast.error('Couldn’t send your request. Please try again.');
      setStep('form');
    }
  };

  const submit = async () => {
    setTouched(true);
    if (!check.success) return;
    // an address already verified in this visit goes straight through, as long as its proof is still good
    if (verified && same(verified.email, f.email)) {
      setBusy(true);
      let ok = false;
      try { ok = (await checkEmailVerified({ email: f.email.trim(), proof: verified.proof })).verified; } catch { /* verify again below */ }
      setBusy(false);
      if (ok) { void send(verified.proof); return; }
      setVerified(null);
    }
    setStep('verify');
  };

  const onVerified = (proof: string) => {
    setVerified({ email: f.email.trim(), proof });
    void send(proof);
  };

  if (step === 'verify') return <EmailVerify key={f.email.trim().toLowerCase()} email={f.email.trim()} onVerified={onVerified} onChangeEmail={() => setStep('form')} />;
  if (step === 'sending') return <div className="grid place-items-center gap-3 py-8"><Loader2 className="w-8 h-8 animate-spin text-primary" /><p className="text-sm font-semibold">Email confirmed. Sending your request…</p></div>;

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
      <p className="text-[11px] text-muted-foreground text-center">We’ll email you a code to confirm your address, then you choose a time in our booking calendar.</p>
    </div>
  );
}

export default function BookChat({ summary, billYear, highlight, bookingUrl }: { summary: string; billYear: number; highlight?: boolean; bookingUrl?: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [opened, setOpened] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [step, setStep] = useState<'form' | 'verify' | 'sending'>('form');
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
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setStep('form'); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif">{done ? 'Your request is in' : step === 'verify' ? 'One quick check' : 'Schedule your 15-minute chat'}</DialogTitle>
            <DialogDescription>{done
              ? (link ? (opened ? 'Thanks! Your booking calendar has opened in a new tab — pick a time that suits. We’ve also passed your details to a Watts Better advisor.' : 'Thanks! Choose a time in our booking calendar below. We’ve also passed your details to a Watts Better advisor.') : 'Thanks! A Watts Better advisor will contact you to lock in a time.')
              : step === 'verify' ? 'We email you a 6-digit code and a button, so we know this address is really yours. Use whichever is easier.'
              : 'We’ll bring your report and the system you chose to the call.'}</DialogDescription>
          </DialogHeader>
          {done ? (
            <div className="grid place-items-center gap-3 py-6">
              <PartyPopper className="w-10 h-10 text-accent" />
              {link && <Button asChild className={opened ? '' : 'btn-go'} variant={opened ? 'outline' : 'default'}><a href={link} target="_blank" rel="noopener noreferrer"><CalendarCheck className="w-4 h-4 mr-1.5" />{opened ? 'Open the booking calendar again' : 'Choose a time'}</a></Button>}
              <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
            </div>
          ) : <ChatForm summary={summary} billYear={billYear} onStep={setStep} onDone={(url, o) => { setLink(url); setOpened(o); setDone(true); toast.success('Chat request sent'); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
