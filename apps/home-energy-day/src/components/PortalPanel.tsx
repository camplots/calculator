import { useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Check, ExternalLink, FileText, Loader2, LockOpen, CalendarCheck, UserRound } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { createLead, checkEmailVerified, CreateLeadInputType } from 'zitejs/api';
import EmailVerify from './EmailVerify';

/** Wording shown next to the consent tick, and saved with the lead. */
export const CONSENT_TEXT = 'I agree to Watts Better contacting me about my solar and battery options by phone, SMS and email, and to my bill figures, energy profile and report being saved to my Watts Better portal. I can opt out at any time.';

export type Lead = { leadId: string; name: string; email: string; portalUrl: string | null; reportUrl: string | null; emailSent: boolean; bookingUrl: string; duplicate: boolean };

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email: z.string().trim().email('Enter a valid email'),
  phone: z.string().refine((v) => v.replace(/\D/g, '').length >= 8, 'Enter a valid mobile number'),
});

function Field({ id, label, err, children }: { id: string; label: string; err?: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label htmlFor={id}>{label}</Label>{children}{err && <p className="text-xs text-destructive">{err}</p>}</div>;
}

/**
 * The sign-up form. Collects contact details, sends them (with the energy profile and report) to the CRM, and hands back the visitor's portal links.
 * Unlocking goes straight to the Portal; once it is unlocked the visitor is offered both their Portal and a 15-min Chat, and picks.
 * Asking to schedule a chat before having a Portal ("chat" intent) runs the same steps — the lead and Portal are created first —
 * and then leads with "Choose a time", so the chat is booked against that visitor's own Portal.
 */
export function PortalDialog({ open, onOpenChange, onLead, getPayload, intent = 'portal' }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the visitor tapped to get here: unlock the Portal, or schedule a chat (which sets the Portal up first). */
  intent?: 'portal' | 'chat';
  onLead: (l: Lead) => void;
  getPayload: () => { notes: string; reportHtml: string; energy: CreateLeadInputType['energy']; solution: CreateLeadInputType['solution'] };
}) {
  const [f, setF] = useState({ name: '', email: '', phone: '', address: '' });
  const [questions, setQuestions] = useState('');
  const chat = intent === 'chat';
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState<Lead | null>(null);
  // the form, then the email check (code or button in the email), then saving
  const [step, setStep] = useState<'form' | 'verify' | 'saving'>('form');
  const [verified, setVerified] = useState<{ email: string; proof: string } | null>(null);
  const check = schema.safeParse(f);
  const errs = touched && !check.success ? Object.fromEntries(check.error.issues.map((i) => [i.path[0], i.message])) : {};
  const up = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

  const save = async (proof: string) => {
    setStep('saving');
    try {
      const { notes, reportHtml, energy, solution } = getPayload();
      const r = await createLead({
        ...f, emailProof: proof, address: f.address.trim() || undefined, consentText: CONSENT_TEXT, notes, energy, solution, reportHtml,
        ...(chat ? { scheduledChat: true, chatQuestions: questions.trim() || undefined } : {}),
      });
      const lead = { ...r, name: f.name.trim(), email: f.email.trim() };
      onLead(lead);
      setDone(lead);
      setStep('form');
    } catch {
      toast.error('We couldn’t save your details. Please try again.');
      setStep('form');
    }
  };

  const submit = async () => {
    setTouched(true);
    if (!check.success || !agree) return;
    // an address already verified in this visit goes straight through, as long as its proof is still good
    if (verified && same(verified.email, f.email)) {
      setBusy(true);
      let ok = false;
      try { ok = (await checkEmailVerified({ email: f.email.trim(), proof: verified.proof })).verified; } catch { /* verify again below */ }
      setBusy(false);
      if (ok) { void save(verified.proof); return; }
      setVerified(null);
    }
    setStep('verify');
  };

  const onVerified = (proof: string) => {
    setVerified({ email: f.email.trim(), proof });
    void save(proof);
  };

  // closing the dialog while waiting for the email starts the check afresh next time rather than silently sending another email
  const change = (o: boolean) => {
    if (!o && step === 'verify') setStep('form');
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-lg">
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif flex items-center gap-2"><span className="grid place-items-center w-8 h-8 rounded-lg bg-emerald-500 text-white"><Check className="w-5 h-5" /></span>{chat ? `Now pick a time, ${done.name.split(' ')[0]}` : `Your Portal is unlocked, ${done.name.split(' ')[0]}`}</DialogTitle>
              <DialogDescription>{chat
                ? `Your Portal is set up with your energy profile, figures and report. Choose a time for your 15-min Chat and it shows in your Portal too.${done.emailSent ? ' We’ve also emailed you the link.' : ''}`
                : `Your energy profile, figures and report are saved there, ready for the battery comparison and your full solution.${done.emailSent ? ' We’ve also emailed you the link.' : ''}`}</DialogDescription>
            </DialogHeader>
            {chat ? (
              <div className="space-y-3">
                <Button asChild className="btn-go w-full"><a href={done.bookingUrl} target="_blank" rel="noopener noreferrer"><CalendarCheck className="w-4 h-4 mr-2" />Choose a time<ExternalLink className="w-3.5 h-3.5 ml-2 opacity-70" /></a></Button>
                {done.portalUrl
                  ? <Button asChild variant="outline" className="w-full"><a href={done.portalUrl} target="_blank" rel="noopener noreferrer"><UserRound className="w-4 h-4 mr-2" />Open my Portal<ExternalLink className="w-3.5 h-3.5 ml-2 opacity-70" /></a></Button>
                  : <p className="text-sm font-semibold">Your Portal is being set up — we’ll email you when it’s ready.</p>}
                <Button variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>Close</Button>
              </div>
            ) : (
              <div className="space-y-3">
                {done.portalUrl
                  ? <Button asChild className="btn-go w-full"><a href={done.portalUrl} target="_blank" rel="noopener noreferrer"><UserRound className="w-4 h-4 mr-2" />Open my Portal<ExternalLink className="w-3.5 h-3.5 ml-2 opacity-70" /></a></Button>
                  : <p className="text-sm font-semibold">Your Portal is being set up — we’ll email you when it’s ready.</p>}
                <div className="rounded-xl border-2 border-[#13204b] bg-[#fff0a8] p-3 text-sm space-y-2.5">
                  <p><b>Want your full recommendation?</b> A 15-min Chat is the quickest way to turn these figures into a plan you can act on.</p>
                  <Button asChild variant="outline" className="w-full bg-white"><a href={done.bookingUrl} target="_blank" rel="noopener noreferrer"><CalendarCheck className="w-4 h-4 mr-2" />Schedule 15-min Chat</a></Button>
                </div>
                <Button variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>Close</Button>
              </div>
            )}
          </>
        ) : step !== 'form' ? (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif">{step === 'saving' ? (chat ? 'Setting up your Portal and chat' : 'Setting up your Portal') : 'One quick check'}</DialogTitle>
              <DialogDescription>{step === 'saving' ? 'Email confirmed. Saving your details and preparing your report…' : 'We email you a 6-digit code and a button, so we know this address is really yours. Use whichever is easier.'}</DialogDescription>
            </DialogHeader>
            {step === 'verify'
              ? <EmailVerify key={f.email.trim().toLowerCase()} email={f.email.trim()} onVerified={onVerified} onChangeEmail={() => setStep('form')} />
              : <div className="grid place-items-center gap-3 py-8"><Loader2 className="w-8 h-8 animate-spin text-primary" /><p className="text-sm font-semibold">This takes a few seconds…</p></div>}
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif">{chat ? 'Schedule your 15-min Chat' : 'Unlock your Portal'}</DialogTitle>
              <DialogDescription>{chat
                ? 'We’ll set up your own Portal first, with your energy profile, figures and report, then you choose a time. Your chat time shows in your Portal, and we bring your report and chosen system to the call.'
                : 'We’ll save your energy profile, the figures you entered and your report to your Portal, where the battery comparison and your full solution are waiting.'}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Field id="ln" label="Name" err={errs.name}><Input id="ln" autoComplete="name" value={f.name} onChange={(e) => up({ name: e.target.value })} /></Field>
                <Field id="lp" label="Mobile" err={errs.phone}><Input id="lp" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field>
              </div>
              <Field id="le" label="Email" err={errs.email}><Input id="le" type="email" autoComplete="email" value={f.email} onChange={(e) => up({ email: e.target.value })} /></Field>
              <Field id="la" label="Property address (optional)"><Input id="la" autoComplete="street-address" value={f.address} onChange={(e) => up({ address: e.target.value })} /></Field>
              {chat && <Field id="lq" label="Anything you’d like to cover? (optional)"><Textarea id="lq" rows={3} value={questions} onChange={(e) => setQuestions(e.target.value)} /></Field>}
              <label className="flex gap-2.5 items-start text-xs text-muted-foreground leading-snug cursor-pointer">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>{CONSENT_TEXT}</span>
              </label>
              {touched && !agree && <p className="text-xs text-destructive -mt-1">Please tick to continue.</p>}
              <Button className="btn-go w-full" onClick={submit} disabled={busy}>{busy ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Checking…</> : chat ? 'Continue to pick a time' : 'Unlock my Portal'}</Button>
              <p className="text-xs text-muted-foreground text-center">{chat
                ? 'We’ll email you a code to confirm your address, then you choose a time in our booking calendar.'
                : 'We’ll email you a code to confirm your address. Then you can open your Portal or Schedule 15-min Chat, the quickest way to your full recommendation.'}</p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The card that invites the visitor to unlock their Portal — or, once they have, gives them their links. */
export default function PortalPanel({ lead, onOpen }: { lead: Lead | null; onOpen: () => void }) {
  if (lead) {
    return (
      <div className="rounded-2xl p-4 sm:p-5 border-2 border-emerald-500/50 bg-emerald-500/10 space-y-3">
        <div className="flex gap-3">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-emerald-500 text-white shrink-0"><Check className="w-5 h-5" /></span>
          <div>
            <h3 className="font-serif text-xl font-bold leading-tight">Your Portal is unlocked, {lead.name.split(' ')[0]}</h3>
            <p className="text-sm text-muted-foreground mt-0.5">Your energy profile, the figures you entered and your recommendation are saved there, ready for the battery comparison and your full solution.{lead.emailSent ? ' We’ve also emailed you the link to your Portal, so you can come back to it any time.' : ''}</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          {lead.portalUrl && <Button asChild className="btn-go"><a href={lead.portalUrl} target="_blank" rel="noopener noreferrer"><UserRound className="w-4 h-4 mr-1.5" />Open my Portal<ExternalLink className="w-3.5 h-3.5 ml-1.5 opacity-70" /></a></Button>}
          <Button asChild variant="outline"><a href={lead.bookingUrl} target="_blank" rel="noopener noreferrer"><CalendarCheck className="w-4 h-4 mr-1.5" />Schedule 15-min Chat</a></Button>
          {lead.reportUrl && <Button asChild variant="outline"><a href={lead.reportUrl} target="_blank" rel="noopener noreferrer"><FileText className="w-4 h-4 mr-1.5" />My report (PDF)</a></Button>}
        </div>
        <p className="text-xs text-muted-foreground">A 15-min Chat is the quickest way to turn these figures into a recommendation you can act on.</p>
        {!lead.reportUrl && <p className="text-xs text-muted-foreground">Your PDF report couldn’t be prepared just now — use “View report” to open it.</p>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl p-4 sm:p-5 border-[3px] border-[#13204b] bg-[#d6ecff] shadow-[5px_5px_0_#13204b]">
      <div className="flex gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-full bg-[#ffc93c] border-[3px] border-[#13204b] text-[#13204b] shrink-0"><LockOpen className="w-6 h-6" /></span>
        <div>
          <h3 className="font-serif text-xl sm:text-2xl font-bold leading-tight">Unlock your Portal</h3>
          <p className="text-sm text-muted-foreground mt-1">Enter your details and your energy profile, figures and report are saved to your own Watts Better Portal. That opens the battery comparison and the full solution, with your plan, battery and installer details all taken into account. Once it’s unlocked you can also Schedule 15-min Chat, the quickest way to your full recommendation.</p>
        </div>
      </div>
      <Button className="btn-go mt-4 w-full sm:w-auto" onClick={onOpen}>Unlock my Portal</Button>
    </div>
  );
}
