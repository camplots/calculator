import { useEffect, useRef, useState } from 'react';
import { Loader2, MailCheck } from 'lucide-react';
import { Input } from '@project/components/ui/input';
import { sendEmailCode, verifyEmailCode, checkEmailVerified } from 'zitejs/api';

const POLL_MS = 3000;

/**
 * Proves the visitor owns their email address before their details are accepted. Emails a 6-digit code and a "Verify my email" button;
 * the visitor can type the code here OR tap the button in the email (on any device), and this panel notices either one.
 * Calls onVerified with the proof the server then checks again before saving anything.
 */
export default function EmailVerify({ email, onVerified, onChangeEmail, onProof }: {
  email: string;
  onVerified: (proof: string) => void;
  /** Called once the email has gone out, with the proof it was sent under (so the details can be saved for the button in the email). */
  onProof?: (proof: string) => void;
  onChangeEmail: () => void;
}) {
  const [proof, setProof] = useState<string | null>(null);
  const [phase, setPhase] = useState<'sending' | 'waiting' | 'failed'>('sending');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [cool, setCool] = useState(0);
  const proofRef = useRef<string | null>(null);
  const finished = useRef(false);
  const started = useRef(false);

  const onProofRef = useRef(onProof);
  onProofRef.current = onProof;
  const latest = useRef(onVerified);
  latest.current = onVerified;
  const finish = (p: string) => { if (finished.current) return; finished.current = true; latest.current(p); };

  const send = async () => {
    setMsg('');
    if (!proofRef.current) setPhase('sending');
    try {
      const r = await sendEmailCode({ email, proof: proofRef.current ?? undefined });
      if (r.ok && r.proof) {
        if (proofRef.current !== r.proof) onProofRef.current?.(r.proof);
        proofRef.current = r.proof; setProof(r.proof); setPhase('waiting'); setCode('');
        setCool(r.retryInSeconds ?? 30);
      } else {
        setPhase(proofRef.current ? 'waiting' : 'failed');
        setMsg(r.message ?? 'We couldn’t send the email. Please try again.');
        if (r.retryInSeconds) setCool(r.retryInSeconds);
      }
    } catch {
      setPhase(proofRef.current ? 'waiting' : 'failed');
      setMsg('We couldn’t send the email. Please try again.');
    }
  };

  // send the first email as soon as the panel opens
  useEffect(() => { if (started.current) return; started.current = true; void send(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // resend countdown
  useEffect(() => {
    if (cool <= 0) return;
    const id = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cool]);

  // the visitor may tap the button in the email instead of typing the code: watch for it
  useEffect(() => {
    if (!proof || phase !== 'waiting') return;
    let live = true;
    const id = setInterval(async () => {
      try {
        const r = await checkEmailVerified({ email, proof });
        if (live && r.verified) finish(proof);
      } catch { /* try again next tick */ }
    }, POLL_MS);
    return () => { live = false; clearInterval(id); };
  }, [proof, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (value: string) => {
    if (!proof || busy || value.length !== 6) return;
    setBusy(true); setMsg('');
    try {
      const r = await verifyEmailCode({ email, proof, code: value });
      if (r.verified) finish(proof);
      else { setMsg(r.message ?? 'That code isn’t right.'); setCode(''); }
    } catch { setMsg('We couldn’t check that code. Please try again.'); }
    finally { setBusy(false); }
  };

  const onCode = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void submit(digits);
  };

  return (
    <div className="rounded-xl border-2 border-[#13204b] bg-[#fff0a8] p-3.5 sm:p-4 space-y-3.5 text-[#13204b]">
      <div className="flex items-start gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-full bg-[#ffc93c] border-2 border-[#13204b] shrink-0"><MailCheck className="w-5 h-5" /></span>
        <div className="min-w-0">
          <p className="font-serif text-lg font-bold leading-tight">Check your email</p>
          {phase === 'sending' && <p className="text-sm mt-0.5 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Sending to <b className="break-all">{email}</b>…</p>}
          {phase === 'waiting' && <p className="text-sm mt-0.5">We’ve sent a 6-digit code to <b className="break-all">{email}</b>. Type it below, or just tap <b>Verify my email</b> in that email.</p>}
          {phase === 'failed' && <p className="text-sm mt-0.5">We couldn’t email <b className="break-all">{email}</b>.</p>}
        </div>
      </div>

      {phase === 'waiting' && (
        <>
          <Input
            value={code} onChange={(e) => onCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6}
            placeholder="––––––" aria-label="6-digit code" disabled={busy}
            className="h-14 bg-white text-center text-2xl font-extrabold tracking-[0.5em] tabular-nums placeholder:text-[#13204b]/30 placeholder:font-bold"
          />
          <p className="text-xs flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin shrink-0" />{busy ? 'Checking…' : 'Enter the code from the email, or tap the button in it. This page will update once you’re verified.'}
          </p>
        </>
      )}

      {msg && <p className="text-sm font-bold text-destructive" role="alert">{msg}</p>}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold">
        <button type="button" onClick={() => void send()} disabled={cool > 0 || phase === 'sending'} className="underline underline-offset-2 disabled:opacity-50 disabled:no-underline min-h-[32px]">
          {cool > 0 ? `Send again in ${cool}s` : phase === 'failed' ? 'Try again' : 'Send again'}
        </button>
        <button type="button" onClick={onChangeEmail} className="underline underline-offset-2 min-h-[32px]">Change email</button>
      </div>
      <p className="text-[11px] opacity-75">Can’t see it? Check your junk folder. Sending again makes the newest email the one to use.</p>
    </div>
  );
}
