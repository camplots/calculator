import { useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Check, ExternalLink, FileText, Loader2, LockOpen, CalendarCheck, UserRound } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { createLead, CreateLeadInputType } from 'zitejs/api';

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

/** Collects contact details, sends them (with the energy profile and report) to the CRM, and shows the visitor's portal and report links. */
export default function PortalPanel({ lead, onLead, getPayload }: {
  lead: Lead | null;
  onLead: (l: Lead) => void;
  getPayload: () => { notes: string; reportHtml: string; energy: CreateLeadInputType['energy'] };
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', email: '', phone: '', address: '' });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const check = schema.safeParse(f);
  const errs = touched && !check.success ? Object.fromEntries(check.error.issues.map((i) => [i.path[0], i.message])) : {};
  const up = (p: Partial<typeof f>) => setF({ ...f, ...p });

  const submit = async () => {
    setTouched(true);
    if (!check.success || !agree) return;
    setBusy(true);
    try {
      const { notes, reportHtml, energy } = getPayload();
      const r = await createLead({ ...f, address: f.address.trim() || undefined, consentText: CONSENT_TEXT, notes, energy, reportHtml });
      onLead({ ...r, name: f.name.trim(), email: f.email.trim() });
      setOpen(false);
      toast.success('Your details are saved');
    } catch {
      toast.error('We couldn’t save your details. Please try again.');
    } finally { setBusy(false); }
  };

  if (lead) {
    return (
      <div className="rounded-2xl p-4 sm:p-5 border-2 border-emerald-500/50 bg-emerald-500/10 space-y-3">
        <div className="flex gap-3">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-emerald-500 text-white shrink-0"><Check className="w-5 h-5" /></span>
          <div>
            <h3 className="font-serif text-xl font-bold leading-tight">Your portal is ready, {lead.name.split(' ')[0]}</h3>
            <p className="text-sm text-muted-foreground mt-0.5">Your energy profile, the figures you entered and your recommendation are saved to your Watts Better portal.{lead.emailSent ? ' We’ve emailed you a confirmation.' : ''}</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          {lead.portalUrl && <Button asChild><a href={lead.portalUrl} target="_blank" rel="noopener noreferrer"><UserRound className="w-4 h-4 mr-1.5" />Open my portal<ExternalLink className="w-3.5 h-3.5 ml-1.5 opacity-70" /></a></Button>}
          {lead.reportUrl && <Button asChild variant="outline"><a href={lead.reportUrl} target="_blank" rel="noopener noreferrer"><FileText className="w-4 h-4 mr-1.5" />My report (PDF)</a></Button>}
          <Button asChild variant="outline"><a href={lead.bookingUrl} target="_blank" rel="noopener noreferrer"><CalendarCheck className="w-4 h-4 mr-1.5" />Book a 15-min chat</a></Button>
        </div>
        {!lead.reportUrl && <p className="text-xs text-muted-foreground">Your PDF report couldn’t be prepared just now — use “View report” above to open it.</p>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl p-4 sm:p-5 border-[3px] border-sky-500/70 bg-gradient-to-br from-sky-500/15 via-sky-500/5 to-transparent shadow-[var(--shadow-soft)]">
      <div className="flex gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-xl bg-sky-500 text-white shrink-0 shadow-md"><LockOpen className="w-6 h-6" /></span>
        <div>
          <h3 className="font-serif text-xl sm:text-2xl font-bold leading-tight">Save your results &amp; get your portal</h3>
          <p className="text-sm text-muted-foreground mt-1">This recommendation doesn’t name a battery brand or give installer-specific costs. Battery brands, features and prices vary widely, and not every battery works with the best electricity plans. Enter your details and your energy profile, figures and report are saved to your own Watts Better portal — where you continue the comparison.</p>
        </div>
      </div>
      <Button className="mt-4 w-full sm:w-auto" onClick={() => setOpen(true)}>Get my portal</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif">Your details</DialogTitle>
            <DialogDescription>We’ll save your energy profile, the figures you entered and your report to your portal.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field id="ln" label="Name" err={errs.name}><Input id="ln" autoComplete="name" value={f.name} onChange={(e) => up({ name: e.target.value })} /></Field>
              <Field id="lp" label="Mobile" err={errs.phone}><Input id="lp" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field>
            </div>
            <Field id="le" label="Email" err={errs.email}><Input id="le" type="email" autoComplete="email" value={f.email} onChange={(e) => up({ email: e.target.value })} /></Field>
            <Field id="la" label="Property address (optional)"><Input id="la" autoComplete="street-address" value={f.address} onChange={(e) => up({ address: e.target.value })} /></Field>
            <label className="flex gap-2.5 items-start text-xs text-muted-foreground leading-snug cursor-pointer">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{CONSENT_TEXT}</span>
            </label>
            {touched && !agree && <p className="text-xs text-destructive -mt-1">Please tick to continue.</p>}
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving and preparing your report…</> : 'Create my portal'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
