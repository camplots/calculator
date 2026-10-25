import { ArrowLeft, BatteryCharging, Check, Clock, Home as HomeIcon, Info, Layers, Lock, Radio, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import { PLAN_KINDS, PlanKind, Uplift } from '../lib/plans';
import PortalPanel, { Lead } from './PortalPanel';
import UpliftTeaser from './UpliftTeaser';

const KIND_STYLE: Record<PlanKind['key'], { icon: LucideIcon; bg: string }> = {
  current: { icon: HomeIcon, bg: '#fff0a8' },
  tou: { icon: Clock, bg: '#c9f3dc' },
  vpp: { icon: Radio, bg: '#ddd2ff' },
  wholesale: { icon: TrendingUp, bg: '#ffd9d6' },
};

function Chip({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border-2 border-[#13204b] px-2.5 py-0.5 text-xs font-extrabold', ok ? 'bg-[#6fe0b0]' : 'bg-[#ffe08a]')}>
      {ok ? <Check className="w-3 h-3" /> : <Info className="w-3 h-3" />}{children}
    </span>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[104px_1fr] sm:grid-cols-[120px_1fr] gap-2 items-center text-xs sm:text-[13px]">
      <dt className="font-bold uppercase tracking-wide text-[10px] sm:text-[11px] text-[#13204b]/60 leading-tight">{label}</dt>
      <dd className="min-w-0 font-semibold">{children}</dd>
    </div>
  );
}

function KindCard({ k }: { k: PlanKind }) {
  const { icon: Icon, bg } = KIND_STYLE[k.key];
  const here = k.key === 'current';
  return (
    <article className={cn('rounded-2xl border-[3px] border-[#13204b] p-3.5 sm:p-4 space-y-3 flex flex-col', here ? 'shadow-[5px_5px_0_#13204b]' : 'shadow-[4px_4px_0_#13204b]')} style={{ background: bg }}>
      <div className="flex items-start gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-full border-[3px] border-[#13204b] bg-white shrink-0"><Icon className="w-5 h-5" /></span>
        <div className="min-w-0">
          <h4 className="font-serif text-lg font-bold leading-tight">{k.title}</h4>
          <p className="text-xs sm:text-sm text-[#13204b]/80 mt-0.5 leading-snug">{k.tagline}</p>
        </div>
        {here && <span className="ml-auto nb-pill bg-[#13204b] text-white shrink-0">You are here</span>}
      </div>
      <dl className="space-y-2 rounded-xl bg-white/80 border-2 border-[#13204b]/25 p-3">
        <Row label="Works with"><Chip ok={k.works === 'any'}>{k.works === 'any' ? 'Any battery' : 'Listed brands only'}</Chip></Row>
        <Row label="Grid charging">{k.grid}</Row>
        <Row label="Controlled by">{k.control}</Row>
        <Row label="Change retailer"><Chip ok={!k.switchRetailer}>{k.switchRetailer ? 'Usually yes' : 'Not needed'}</Chip></Row>
      </dl>
      <p className="text-xs text-[#13204b]/75 leading-snug mt-auto flex gap-1.5"><Info className="w-3.5 h-3.5 shrink-0 mt-px" /><span>{k.watch}</span></p>
    </article>
  );
}

function Feature({ icon: Icon, title, body, unlocked }: { icon: LucideIcon; title: string; body: string; unlocked: boolean }) {
  return (
    <div className={cn('rounded-2xl border-[3px] border-[#13204b] p-3.5 sm:p-4 flex gap-3', unlocked ? 'bg-[#c9f3dc]' : 'bg-white')}>
      <span className={cn('grid place-items-center w-10 h-10 rounded-full border-[3px] border-[#13204b] shrink-0', unlocked ? 'bg-[#6fe0b0]' : 'bg-[#e6e1f5]')}>{unlocked ? <Check className="w-5 h-5" /> : <Lock className="w-5 h-5" />}</span>
      <div className="min-w-0">
        <h4 className="font-serif text-lg font-bold leading-tight flex items-center gap-2"><Icon className="w-4 h-4 shrink-0" />{title}</h4>
        <p className="text-xs sm:text-sm text-[#13204b]/80 mt-1 leading-snug">{body}</p>
        <p className="text-[11px] font-bold uppercase tracking-wide mt-2 text-[#13204b]/60">{unlocked ? 'In your Portal' : 'Unlocks with your Portal'}</p>
      </div>
    </div>
  );
}

/** Stage 5: the electricity plan. Everything before this was modelled on the visitor's own plan; here we explain that batteries connect to different plans, and unlock the rest. */
export default function PlanStage({ lead, uplift, pending, onUnlock, onSchedule, onBack }: { lead: Lead | null; uplift: Uplift | null; pending: boolean; onUnlock: () => void; onSchedule: () => void; onBack: () => void }) {
  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      <div className="rounded-2xl border-[3px] border-[#13204b] bg-[#d6ecff] shadow-[5px_5px_0_#13204b] p-4 sm:p-5 flex gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-full bg-[#ffc93c] border-[3px] border-[#13204b] shrink-0"><BatteryCharging className="w-6 h-6" /></span>
        <div>
          <h3 className="font-serif text-xl sm:text-2xl font-bold leading-tight">Your results so far use the plan you’re on today</h3>
          <p className="text-sm text-[#13204b]/80 mt-1">A battery earns most when it’s paired with the right plan, but not every battery works with every plan. Here are the four kinds of plan a home battery can be linked to.</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4 sm:gap-5">{PLAN_KINDS.map((k) => <KindCard key={k.key} k={k} />)}</div>

      <p className="text-xs sm:text-sm text-[#13204b]/75 flex gap-2 rounded-xl border-2 border-dashed border-[#13204b]/40 p-3"><Info className="w-4 h-4 shrink-0 mt-0.5" /><span>A battery can only be linked to one of these at a time, and whether it connects depends on the exact battery model, inverter and software version, so a brand being on a list isn’t a guarantee. Your Portal checks this for you.</span></p>

      {/* the buttons (Portal and 15-min Chat) live in the one card further down, so they are offered once on this page */}
      <UpliftTeaser u={uplift} pending={pending} lead={lead} onUnlock={onUnlock} hideCta />

      <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
        <Feature icon={Layers} title="Battery comparison" unlocked={!!lead} body="Compare battery brands and models side by side, and see which plans each one can connect to." />
        <Feature icon={TrendingUp} title="Your full solution" unlocked={!!lead} body="Your system re-sized and re-costed for the plan and battery you choose, with rebates, your installer and your existing set-up all taken into account." />
      </div>

      <PortalPanel lead={lead} onOpen={onUnlock} onSchedule={onSchedule} />

      <div className="flex"><Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="w-4 h-4 mr-1" />Back to your day</Button></div>
      <p className="text-[11px] text-[#13204b]/60">Plans, rates and which batteries connect to them change often. Confirm with the retailer and battery maker before signing up.</p>
    </div>
  );
}
