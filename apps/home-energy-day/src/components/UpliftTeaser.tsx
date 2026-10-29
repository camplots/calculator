import { ArrowRight, CalendarCheck, CalendarPlus, ExternalLink, Loader2, Lock, TrendingUp, UserRound } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import { Uplift, upliftText } from '../lib/types';
import type { Lead } from './PortalPanel';
import { slotShort } from './ChatTimePicker';

/** Stand-in figures for the blurred strip. They are never the visitor's real numbers, so nothing is hidden behind the blur. */
const PLACEHOLDER: [string, string][] = [
  ['System', '+8.8 kW · 88 kWh'], ['Plan', 'Plan name here'], ['Battery', 'Brand and model'],
  ['Upfront', '$88,888'], ['Saves / yr', '$8,888'], ['Payback', '8.8 yrs'],
];

function Bar({ label, v, color, strong }: { label: string; v: number; color: string; strong?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={cn('w-[112px] sm:w-[150px] shrink-0 text-xs leading-tight', strong ? 'font-extrabold' : 'font-semibold text-[#13204b]/75')}>{label}</span>
      <div className="flex-1 h-5 rounded-full border-[3px] border-[#13204b] bg-white overflow-hidden">
        <div className="h-full rounded-r-full border-r-[3px] border-[#13204b] transition-[width] duration-700" style={{ width: `${Math.max(6, Math.round(v * 100))}%`, background: color }} />
      </div>
    </div>
  );
}

/**
 * Shown with the first solutions and again at the plan stage. It says how much better the results could be with the right plan
 * and battery, and blurs everything specific: the numbers, the plan and the battery all sit behind the visitor's Portal.
 */
export default function UpliftTeaser({ u, pending, lead, onUnlock, onSchedule, hideCta }: {
  u: Uplift | null; pending: boolean; lead: Lead | null; onUnlock: () => void;
  /** Schedule the 15-min Chat (the calendar opens first). */
  onSchedule?: () => void;
  /** Leave out the buttons: the page already has one card that holds them (the plan stage's Portal card), so they aren't offered twice. */
  hideCta?: boolean;
}) {
  const unlocked = !!lead;
  // the main button is the Portal (where real batteries are compared and shortlisted); booking the chat is the second button beside it
  const chatLink = lead?.chatAt
    ? <span className="inline-flex items-center gap-1.5 text-sm font-bold"><CalendarCheck className="w-4 h-4" />Chat booked: {slotShort(lead.chatAt)}</span>
    : onSchedule && <Button type="button" variant="outline" onClick={onSchedule} className="w-full sm:w-auto h-auto min-h-10 py-2.5 whitespace-normal rounded-full border-[3px] border-[#13204b] bg-white text-[#13204b] font-extrabold shadow-[3px_3px_0_#13204b] hover:bg-[#ffc93c] hover:text-[#13204b] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all"><CalendarPlus className="w-4 h-4 mr-1.5 shrink-0" />Prefer to chat sooner? Schedule a 15-min chat</Button>;
  const cta = (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto">
      {unlocked
        ? (lead.portalUrl
          ? <Button asChild className="btn-go w-full sm:w-auto"><a href={lead.portalUrl} target="_blank" rel="noopener noreferrer"><UserRound className="w-4 h-4 mr-1.5" />Open my Portal<ExternalLink className="w-3.5 h-3.5 ml-1.5 opacity-70" /></a></Button>
          : <p className="text-sm font-semibold self-center">Your Portal is being set up — we’ll email you when it’s ready.</p>)
        : <Button className="btn-go w-full sm:w-auto" onClick={onUnlock}><Lock className="w-4 h-4 mr-1.5" />Save my results &amp; open my Portal<ArrowRight className="w-4 h-4 ml-1.5" /></Button>}
      {chatLink}
    </div>
  );

  return (
    <section className="rounded-2xl border-[3px] border-[#13204b] bg-[#ddd2ff] shadow-[5px_5px_0_#13204b] p-4 sm:p-5 space-y-4">
      <div className="flex gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-full bg-[#ffc93c] border-[3px] border-[#13204b] text-[#13204b] shrink-0"><TrendingUp className="w-6 h-6" /></span>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#13204b]/70">{unlocked ? 'Unlocked in your Portal' : 'Shown once you open your Portal'}</p>
          <h3 className="font-serif text-xl sm:text-2xl font-bold leading-tight">Your results could be better with the right plan and battery</h3>
          <p className="text-sm text-[#13204b]/80 mt-1">The systems above use the electricity plan you’re on today. Some batteries can connect to plans that pay more or charge from the grid — and which ones depends on the battery.</p>
        </div>
      </div>

      {pending && !u && (
        <div className="rounded-xl border-2 border-dashed border-[#13204b]/40 bg-white/60 p-4 text-sm flex items-center gap-2.5"><Loader2 className="w-4 h-4 animate-spin shrink-0" />Checking what the right plan could add to your results…</div>
      )}

      {u && u.better && (
        <div className="space-y-4 animate-in fade-in duration-500">
          <div className="grid sm:grid-cols-[auto_1fr] gap-x-6 gap-y-3 items-center rounded-xl border-[3px] border-[#13204b] bg-white p-3.5 sm:p-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#13204b]/70">Up to</p>
              <p className="font-serif text-5xl sm:text-6xl font-bold leading-none text-[#13204b] tnum">{upliftText(u.wins[0].pct)}</p>
              <p className="text-xs font-bold uppercase tracking-wide text-[#13204b]/70 mt-1.5 max-w-[210px]">{u.wins[0].label}</p>
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#13204b]/60">Return on your money</p>
              <Bar label="On your current plan" v={u.barCurrent} color="#b7a4f4" />
              <Bar label="Right plan + battery" v={u.barPlan} color="#6fe0b0" strong />
            </div>
          </div>
          {u.wins.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {u.wins.slice(1).map((w) => (
                <span key={w.key} className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-[#13204b] bg-[#6fe0b0] px-3 py-1 text-xs sm:text-sm font-extrabold"><TrendingUp className="w-3.5 h-3.5" />{upliftText(w.pct)} {w.label}</span>
              ))}
            </div>
          )}

          <div className="relative rounded-xl border-2 border-[#13204b]/40 bg-white/50 overflow-hidden">
            <div aria-hidden className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 select-none pointer-events-none blur-[7px] opacity-90">
              {PLACEHOLDER.map(([k, v]) => <div key={k} className="rounded-lg bg-white px-2.5 py-2"><div className="text-[10px] uppercase tracking-wide text-muted-foreground">{k}</div><div className="font-bold tnum text-sm">{v}</div></div>)}
            </div>
            <div className="absolute inset-0 grid place-items-center">
              <span className="inline-flex items-center gap-2 rounded-full border-[3px] border-[#13204b] bg-[#fff0a8] px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-[3px_3px_0_#13204b]">
                <Lock className="w-4 h-4" />{unlocked ? 'Open your Portal to see the figures' : 'The figures, plan and battery unlock with your Portal'}
              </span>
            </div>
          </div>
        </div>
      )}

      {u && !u.better && (
        <div className="rounded-xl border-2 border-[#13204b]/40 bg-white/70 p-3.5 text-sm">On a battery-friendly plan your numbers look much the same as they do today. The right battery and plan can still matter for your home, and your Portal compares real options side by side.</div>
      )}

      {!hideCta && (
        <div className="space-y-2">
          {cta}
          <p className="text-xs text-[#13204b]/70">{unlocked ? 'Your results and report are saved in your Portal. Book a 15-min chat from there to choose a battery brand and get installer prices.' : 'Free. Your Portal saves these results and your report. In a 15-min chat we’ll help you choose a battery brand and give you installer prices.'}</p>
        </div>
      )}
      <p className="text-[11px] text-[#13204b]/60">Preview based on a battery-friendly plan with $0 power in the middle of the day. Real plans, batteries and prices differ; this is an estimate, not a quote.</p>
    </section>
  );
}
