import { useEffect, useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Check, ExternalLink, FileText, Loader2, LockOpen, CalendarCheck, UserRound } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { bookChat, createLead, checkEmailVerified, CreateLeadInputType } from 'zitejs/api';
import EmailVerify from './EmailVerify';
import ChatTimePicker, { slotDay, slotShort, slotTime } from './ChatTimePicker';

/** Wording shown next to the consent tick, and saved with the lead. */
export const CONSENT_TEXT = 'I agree to Watts Better contacting me about my solar and battery options by phone, SMS and email, and to my bill figures, energy profile and report being saved to my Watts Better portal. I can opt out at any time.';

export type Lead = {
  leadId: string; name: string; email: string; portalUrl: string | null; portalToken: string | null; reportUrl: string | null; emailSent: boolean; bookingUrl: string; duplicate: boolean;
  /** The 15-min Chat time once it is booked: local Brisbane "YYYY-MM-DDTHH:MM:SS". */
  chatAt?: string;
};

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email: z.string().trim().email('Enter a valid email'),
  phone: z.string().refine((v) => v.replace(/\D/g, '').length >= 8, 'Enter a valid mobile number'),
});

function Field({ id, label, err, children }: { id: string; label: string; err?: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label htmlFor={id}>{label}</Label>{children}{err && <p className="text-xs text-destructive">{err}</p>}</div>;
}

type Mode = 'portal' | 'chat';
type Step = 'time' | 'form' | 'verify' | 'saving' | 'booking';

/**
 * One dialog for the two things a visitor can ask for.
 *  - Unlock the Portal: details form, email check, Portal created, then their links (and a way to schedule a chat).
 *  - Schedule a 15-min Chat: the calendar comes FIRST. They pick a day and time, then confirm their details and verify their email, and in
 *    one go the lead and Portal are created and the chat is booked against that Portal. The last screen confirms the time and opens the Portal.
 *    A visitor who already has a Portal skips the details: pick a time, confirm, booked.
 */
export function PortalDialog({ open, onOpenChange, onLead, lead, getPayload, intent = 'portal' }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the visitor tapped to get here: unlock the Portal, or schedule a chat (which sets the Portal up as it books). */
  intent?: Mode;
  /** The visitor's saved details and Portal, once they have them. */
  lead: Lead | null;
  onLead: (l: Lead) => void;
  getPayload: () => { notes: string; reportHtml: string; energy: CreateLeadInputType['energy']; solution: CreateLeadInputType['solution'] };
}) {
  const [f, setF] = useState({ name: '', email: '', phone: '', address: '' });
  const [questions, setQuestions] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [mode, setMode] = useState<Mode>(intent);
  const [step, setStep] = useState<Step>(intent === 'chat' ? 'time' : 'form');
  const [slot, setSlot] = useState<string | null>(null);
  const [slotErr, setSlotErr] = useState('');
  const [verified, setVerified] = useState<{ email: string; proof: string } | null>(null);
  const check = schema.safeParse(f);
  const errs = touched && !check.success ? Object.fromEntries(check.error.issues.map((i) => [i.path[0], i.message])) : {};
  const up = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

  // each time the dialog opens it starts from what the visitor tapped: a chat starts at the calendar, the Portal at the form
  useEffect(() => {
    if (!open) return;
    setMode(intent);
    setStep((s) => (s === 'verify' || s === 'saving' || s === 'booking' ? s : intent === 'chat' ? 'time' : 'form'));
  }, [open, intent]);

  /** Where to go back to from the email check. */
  const resume = (): Step => (mode === 'chat' ? (!lead && slot ? 'form' : 'time') : 'form');

  /** Books the chat for a visitor whose details are saved and whose email is verified. */
  const doBook = async (l: Lead, proof: string, at: string) => {
    setStep('booking');
    try {
      const r = await bookChat({ name: l.name, email: l.email, phone: f.phone.trim(), startTime: at, notes: questions.trim() || undefined, emailProof: proof, portalToken: l.portalToken ?? undefined });
      onLead({ ...l, portalUrl: r.portalUrl ?? l.portalUrl, chatAt: r.startTime });
    } catch {
      setSlot(null);
      setSlotErr('That time couldn’t be booked, it may have just been taken. Please pick another.');
    }
    setStep('time');
  };

  const save = async (proof: string) => {
    setStep('saving');
    try {
      const { notes, reportHtml, energy, solution } = getPayload();
      const r = await createLead({
        ...f, emailProof: proof, address: f.address.trim() || undefined, consentText: CONSENT_TEXT, notes, energy, solution, reportHtml,
        ...(mode === 'chat' ? { scheduledChat: true, chatQuestions: questions.trim() || undefined } : {}),
      });
      const saved: Lead = { ...r, name: f.name.trim(), email: f.email.trim() };
      onLead(saved);
      if (mode === 'chat' && slot) await doBook(saved, proof, slot);
      else setStep('form');
    } catch {
      toast.error('We couldn’t save your details. Please try again.');
      setStep('form');
    }
  };

  /** The details form: check the fields, then the email, then save. */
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

  /** A time has been chosen. With no details yet, take them next; with details already saved, book it. */
  const confirmTime = async () => {
    if (!slot) return;
    setSlotErr('');
    if (!lead) { setTouched(false); setStep('form'); return; }
    const proof = verified && same(verified.email, lead.email) ? verified.proof : null;
    if (proof) {
      setBusy(true);
      let ok = false;
      try { ok = (await checkEmailVerified({ email: lead.email, proof })).verified; } catch { /* verify again below */ }
      setBusy(false);
      if (ok) { void doBook(lead, proof, slot); return; }
      setVerified(null);
    }
    setStep('verify');
  };

  const onVerified = (proof: string) => {
    setVerified({ email: lead?.email ?? f.email.trim(), proof });
    if (lead) { if (slot) void doBook(lead, proof, slot); else setStep('time'); }
    else void save(proof);
  };

  // closing the dialog while waiting for the email starts the check afresh next time rather than silently sending another email
  const change = (o: boolean) => {
    if (!o && step === 'verify') setStep(resume());
    onOpenChange(o);
  };

  const chatAt = lead?.chatAt;
  const first = (lead?.name ?? f.name).trim().split(/\s+/)[0] || 'there';
  const view: 'booked' | 'portalDone' | 'busy' | 'verify' | 'time' | 'form' =
    mode === 'chat' && chatAt ? 'booked'
      : mode === 'portal' && lead ? 'portalDone'
        : step === 'saving' || step === 'booking' ? 'busy'
          : step === 'verify' ? 'verify'
            : mode === 'chat' && (step === 'time' || !!lead || !slot) ? 'time'
              : 'form';

  const portalButton = (primary: boolean) => lead?.portalUrl
    ? <Button asChild variant={primary ? 'default' : 'outline'} className={primary ? 'btn-go w-full' : 'w-full'}><a href={lead.portalUrl} target="_blank" rel="noopener noreferrer"><UserRound className="w-4 h-4 mr-2" />Open my Portal<ExternalLink className="w-3.5 h-3.5 ml-2 opacity-70" /></a></Button>
    : <p className="text-sm font-semibold">Your Portal is being set up — we’ll email you when it’s ready.</p>;

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        {view === 'booked' && lead && chatAt && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif flex items-center gap-2"><span className="grid place-items-center w-8 h-8 rounded-lg bg-emerald-500 text-white"><Check className="w-5 h-5" /></span>You’re booked, {first}</DialogTitle>
              <DialogDescription>Your 15-min Chat is set for <b>{slotDay(chatAt)}</b> at <b>{slotTime(chatAt)}</b> (Brisbane time). We’ve emailed the confirmation, with your Portal link, to {lead.email}.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {portalButton(true)}
              <p className="text-xs text-muted-foreground text-center">Your Portal shows your chat time, your energy profile and your report. Need a different time? Use the reschedule button in your confirmation email.</p>
              <Button variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>Close</Button>
            </div>
          </>
        )}

        {view === 'portalDone' && lead && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif flex items-center gap-2"><span className="grid place-items-center w-8 h-8 rounded-lg bg-emerald-500 text-white"><Check className="w-5 h-5" /></span>Your Portal is unlocked, {first}</DialogTitle>
              <DialogDescription>Your energy profile, figures and report are saved there, ready for the battery comparison and your full solution.{lead.emailSent ? ' We’ve also emailed you the link.' : ''}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {portalButton(true)}
              <div className="rounded-xl border-2 border-[#13204b] bg-[#fff0a8] p-3 text-sm space-y-2.5">
                {lead.chatAt
                  ? <p><b>Your 15-min Chat is booked</b> for {slotShort(lead.chatAt)}.</p>
                  : <>
                    <p><b>Want your full recommendation?</b> A 15-min Chat is the quickest way to turn these figures into a plan you can act on.</p>
                    <Button variant="outline" className="w-full bg-white" onClick={() => { setMode('chat'); setStep('time'); }}><CalendarCheck className="w-4 h-4 mr-2" />Schedule 15-min Chat</Button>
                  </>}
              </div>
              <Button variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>Close</Button>
            </div>
          </>
        )}

        {view === 'busy' && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif">{step === 'booking' ? 'Booking your chat' : mode === 'chat' ? 'Setting up your Portal and booking your chat' : 'Setting up your Portal'}</DialogTitle>
              <DialogDescription>{step === 'booking' ? 'Holding your time and sending your confirmation…' : 'Email confirmed. Saving your details and preparing your report…'}</DialogDescription>
            </DialogHeader>
            <div className="grid place-items-center gap-3 py-8"><Loader2 className="w-8 h-8 animate-spin text-primary" /><p className="text-sm font-semibold">This takes a few seconds…</p></div>
          </>
        )}

        {view === 'verify' && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif">One quick check</DialogTitle>
              <DialogDescription>We email you a 6-digit code and a button, so we know this address is really yours. Use whichever is easier.</DialogDescription>
            </DialogHeader>
            <EmailVerify key={(lead?.email ?? f.email).trim().toLowerCase()} email={(lead?.email ?? f.email).trim()} onVerified={onVerified} onChangeEmail={() => setStep(resume())} />
          </>
        )}

        {view === 'time' && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif">Schedule your 15-min Chat</DialogTitle>
              <DialogDescription>{lead
                ? 'Pick a day and a time. We already have your details, so it’s booked as soon as you confirm.'
                : 'Pick a day and a time that suit you. Next you confirm your details, and your own Portal opens with your chat time, energy profile and report in it.'}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <ChatTimePicker value={slot} onChange={(s) => { setSlot(s); setSlotErr(''); }} />
              {slotErr && <p role="alert" className="text-sm font-bold text-destructive">{slotErr}</p>}
              {slot && (
                <Button className="btn-go w-full" onClick={() => void confirmTime()} disabled={busy}>
                  {busy ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Checking…</> : lead ? `Confirm — ${slotShort(slot)}` : `Continue — ${slotShort(slot)}`}
                </Button>
              )}
            </div>
          </>
        )}

        {view === 'form' && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif">{mode === 'chat' ? 'Confirm your 15-min Chat' : 'Unlock your Portal'}</DialogTitle>
              <DialogDescription>{mode === 'chat'
                ? 'Your time is held while you confirm. We’ll set up your own Portal at the same time, with your energy profile, figures and report, and your chat time shows in it.'
                : 'We’ll save your energy profile, the figures you entered and your report to your Portal, where the battery comparison and your full solution are waiting.'}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {mode === 'chat' && slot && (
                <div className="flex items-center justify-between gap-3 rounded-xl border-[3px] border-[#13204b] bg-[#fff0a8] p-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#13204b]/70">Your 15-min Chat</p>
                    <p className="font-serif text-lg font-bold leading-tight">{slotDay(slot)} at {slotTime(slot)}</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="bg-white shrink-0" onClick={() => setStep('time')}>Change</Button>
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <Field id="ln" label="Name" err={errs.name}><Input id="ln" autoComplete="name" value={f.name} onChange={(e) => up({ name: e.target.value })} /></Field>
                <Field id="lp" label="Mobile" err={errs.phone}><Input id="lp" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field>
              </div>
              <Field id="le" label="Email" err={errs.email}><Input id="le" type="email" autoComplete="email" value={f.email} onChange={(e) => up({ email: e.target.value })} /></Field>
              <Field id="la" label="Property address (optional)"><Input id="la" autoComplete="street-address" value={f.address} onChange={(e) => up({ address: e.target.value })} /></Field>
              {mode === 'chat' && <Field id="lq" label="Anything you’d like to cover? (optional)"><Textarea id="lq" rows={3} value={questions} onChange={(e) => setQuestions(e.target.value)} /></Field>}
              <label className="flex gap-2.5 items-start text-xs text-muted-foreground leading-snug cursor-pointer">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>{CONSENT_TEXT}</span>
              </label>
              {touched && !agree && <p className="text-xs text-destructive -mt-1">Please tick to continue.</p>}
              <Button className="btn-go w-full" onClick={() => void submit()} disabled={busy}>{busy ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Checking…</> : mode === 'chat' ? 'Confirm my chat' : 'Unlock my Portal'}</Button>
              <p className="text-xs text-muted-foreground text-center">{mode === 'chat'
                ? 'We’ll email you a code to confirm your address. Then your chat is booked and you can open your Portal.'
                : 'We’ll email you a code to confirm your address. Then you can open your Portal or Schedule 15-min Chat, the quickest way to your full recommendation.'}</p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * The single card for the visitor's Portal and chat. Before they unlock it invites them to; afterwards it holds their links, and the
 * one place to schedule a 15-min Chat (or the booked time once they have).
 */
export default function PortalPanel({ lead, onOpen, onSchedule }: { lead: Lead | null; onOpen: () => void; onSchedule: () => void }) {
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
          {lead.chatAt
            ? <span className="inline-flex items-center gap-1.5 rounded-md border-2 border-emerald-600/60 bg-white px-3 py-2 text-sm font-bold"><CalendarCheck className="w-4 h-4" />15-min Chat booked: {slotShort(lead.chatAt)}</span>
            : <Button variant="outline" onClick={onSchedule}><CalendarCheck className="w-4 h-4 mr-1.5" />Schedule 15-min Chat</Button>}
          {lead.reportUrl && <Button asChild variant="outline"><a href={lead.reportUrl} target="_blank" rel="noopener noreferrer"><FileText className="w-4 h-4 mr-1.5" />My report (PDF)</a></Button>}
        </div>
        <p className="text-xs text-muted-foreground">{lead.chatAt ? 'Your chat time is in your Portal too, and in the confirmation email we sent you.' : 'A 15-min Chat is the quickest way to turn these figures into a recommendation you can act on.'}</p>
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
          <p className="text-sm text-muted-foreground mt-1">Enter your details and your energy profile, figures and report are saved to your own Watts Better Portal. That opens the battery comparison and the full solution, with your plan, battery and installer details all taken into account. Prefer to talk it through? Schedule a 15-min Chat and your Portal is set up as you book.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-col sm:flex-row gap-2">
        <Button className="btn-go w-full sm:w-auto" onClick={onOpen}>Unlock my Portal</Button>
        <Button variant="outline" className="w-full sm:w-auto bg-white" onClick={onSchedule}><CalendarCheck className="w-4 h-4 mr-1.5" />Schedule 15-min Chat</Button>
      </div>
    </div>
  );
}
