import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { Bill, Calibration, billLines, tariffOf, useKeys } from '../lib/bill';
import type { Option, Recommendation, SystemProfile } from '../lib/types';
import { dollars, PERIOD_META, Period, clOutsideKwh, fmtTime, netCost } from '../lib/sim';
const dollarsC = (v: number) => `$${v.toFixed(2)}`;
const money = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The bill table always shows a day and a quarter, whatever period the bill covers. */
const QUARTER_DAYS = 91;

const tick = (h: number) => (h === 12 ? 'noon' : h % 24 === 0 ? '12am' : h < 12 ? `${h}am` : `${h - 12}pm`);

type OverlaySystem = { id: string; label: string; option: Option; profile: SystemProfile };
const OVERLAY_COLORS = ['hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))', 'hsl(var(--accent))', 'hsl(var(--chart-1))'];
const categoryName = (key: string) => key === 'overall' ? 'Best overall' : key === 'payback' ? 'Fastest break-even' : 'Most independent';
function overlaySystems(r?: Recommendation, profiles: SystemProfile[] = []): OverlaySystem[] {
  if (!r) return [];
  const out: OverlaySystem[] = [];
  const add = (id: string, label: string, option: Option) => {
    const same = out.find((x) => Math.abs(x.option.newPv - option.newPv) < 0.001 && Math.abs(x.option.cap - option.cap) < 0.001);
    if (same) { if (!same.label.includes(label)) same.label += ` · ${label}`; return; }
    const profile = profiles.find((p) => Math.abs(p.newPv - option.newPv) < 0.001 && Math.abs(p.cap - option.cap) < 0.001 && Math.abs(p.inverter - option.inverter) < 0.001);
    if (profile) out.push({ id, label, option, profile });
  };
  r.roiTop3.forEach((o, i) => add(`roi-${i + 1}`, `ROI #${i + 1}`, o));
  r.picks.forEach((p) => add(`pick-${p.key}`, p.keys.map(categoryName).join(' · '), p.o));
  return out;
}

function ProfileChart({ b, c, cl, systems, selected, onSelect }: {
  b: Bill; c: Calibration; cl: number; systems: OverlaySystem[]; selected: string; onSelect: (id: string) => void;
}) {
  const bands = b.tariff.mode === 'tou' ? b.tariff.hours.map((p, h) => ({ h, color: PERIOD_META[p].color })) : [];
  const active = systems.find((s) => s.id === selected) ?? systems[0];
  const data = active
    ? active.profile.steps.map((step) => ({ ...step, ownSupply: step.sunHome + step.battSun + step.battOld }))
    : c.steps;
  const color = OVERLAY_COLORS[Math.max(0, active ? systems.indexOf(active) : 0) % OVERLAY_COLORS.length];
  return (
    <>
      {systems.length > 0 && <div className="mb-3 flex flex-wrap gap-2">
        {systems.map((s, i) => {
          const isActive = active?.id === s.id, shade = OVERLAY_COLORS[i % OVERLAY_COLORS.length], o = s.option;
          return <button key={s.id} type="button" aria-pressed={isActive} onClick={() => onSelect(s.id)} className={`rounded-xl border-2 px-3 py-2 text-left transition ${isActive ? 'border-[#13204b] bg-background shadow-sm' : 'border-border bg-muted/50 opacity-75'}`}>
            <span className="flex items-center gap-1.5 text-xs font-extrabold"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: shade }} />{s.label}</span>
            <span className="mt-0.5 block text-[11px] text-muted-foreground">+{o.newPv.toFixed(2)} kW solar · {o.cap > 0 ? `${o.cap.toFixed(1)} kWh battery` : 'no battery'}</span>
            <span className="mt-0.5 block text-[11px] font-semibold">{Math.round(o.selfPct)}% modelled self-powered · {dollars(o.yearlySaving)}/yr modelled year-one saving</span>
          </button>;
        })}
      </div>}
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          {bands.map((x) => <ReferenceArea key={x.h} x1={x.h} x2={x.h + 1} fill={x.color} fillOpacity={0.2} stroke="none" />)}
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="hour" type="number" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]} tickFormatter={tick} fontSize={11} stroke="hsl(var(--muted-foreground))" />
          <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" unit=" kW" width={52} />
          <Tooltip labelFormatter={(h) => fmtTime(Number(h))} formatter={(v: number) => `${v.toFixed(2)} kW`} />
          <Area type="monotone" dataKey="load" name={cl > 0 ? 'Home use (main meter)' : 'Calibrated household use'} stroke="#13204b" strokeWidth={3} fill="#13204b" fillOpacity={0.06} isAnimationActive={false} />
          {!active && b.existingPv > 0 && <Line type="monotone" dataKey="pv" name="Existing solar generation" stroke="#d99b00" strokeWidth={2.5} dot={false} isAnimationActive={false} />}
          {active && <>
            <Line type="monotone" dataKey="pv" name="System solar generation" stroke={color} strokeWidth={2.5} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="ownSupply" name="System supply to home (solar + battery)" stroke="hsl(var(--chart-3))" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="gridHome" name="Still bought from grid" stroke="hsl(var(--destructive))" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          </>}
        </AreaChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#13204b]" />Calibrated household use</span>
        {active && <>
          <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />Simulated panel output</span>
          <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[hsl(var(--chart-3))]" />Solar/battery supplied to home</span>
          <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full border-t-2 border-dashed border-destructive" />Grid still needed</span>
        </>}
        {!active && b.existingPv > 0 && <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#ffc93c]" />Existing solar</span>}
      </div>
    </>
  );
}

export default function ProfileView({ b, c, recommendation, systemProfiles, recommendationsLoading, recommendationsFailed }: {
  b: Bill; c: Calibration; recommendation?: Recommendation; systemProfiles?: SystemProfile[]; recommendationsLoading: boolean; recommendationsFailed: boolean;
}) {
  const [selected, setSelected] = useState('roi-1');
  const systems = overlaySystems(recommendation, systemProfiles);
  const selectSystem = (id: string) => setSelected(id);
  const bill = billLines(b);
  const keys = useKeys(b.tariff);
  const modelDaily = netCost(c.totals);
  const billDaily = bill.total / b.days;
  const err = billDaily > 0 ? Math.abs(modelDaily - billDaily) / billDaily : 0;
  const t = c.totals;
  const nameOf = (k: string) => (k === 'exports' ? 'solar exports' : k === 'flat' ? 'usage' : `${PERIOD_META[k as Period].label.toLowerCase()} usage`);
  const list = (ks: string[]) => ks.map(nameOf).join(' and ');
  const note: { ok: boolean; text: string } = c.unmatched.length || err >= 0.01
    ? { ok: false, text: `We couldn’t fully match your ${list(c.unmatched.length ? c.unmatched : c.stretched)} — those figures can’t all be true together (for example, more kWh exported than your ${b.existingPv} kW of panels would produce in this season). The profile is within ${Math.round(err * 100)}% of the bill total you entered. Please double-check them on step 1.` }
    : c.stretched.length
      ? { ok: false, text: `Your figures are matched exactly (total ${dollarsC(bill.total)} over ${b.days} days), but your ${list(c.stretched)} look unusual together${b.existingPv > 0 ? ` for ${b.existingPv} kW of solar` : ''}: matching them needs very heavy use at certain hours, which is why the curve above is peaky. Worth double-checking those figures and your bracket hours on step 1. The shape of the day is an estimate; your totals are exactly as entered.` }
      : { ok: true, text: `Matches your bill: ${money(bill.total)} over ${b.days} days. Every recommendation is tested against this profile.` };
  // A controlled load (hot water on its own circuit and tariff) is not part of the simulated day, but it is part of what the home uses and
  // buys, so the totals add it back: the same figures as the bill's average daily use. It stays on its own tariff and can't use solar.
  const cl = clOutsideKwh(tariffOf(b));
  const clText = cl.toFixed(1);
  const rate = (c: number) => `${+c.toFixed(2)}c/kWh`;
  type Row = { label: string; detail?: string; perDay: number; dot?: string };
  const rows: Row[] = [
    ...keys.map((k): Row => ({ label: k === 'flat' ? 'Electricity used' : `${PERIOD_META[k].label} usage`, detail: `${c.model[k].toFixed(1)} kWh a day at ${rate(b.tariff[k])}`, perDay: (c.model[k] * b.tariff[k]) / 100, dot: PERIOD_META[k].cls })),
    ...(cl > 0 && b.controlled ? [
      { label: 'Controlled load', detail: `${clText} kWh a day at ${rate(b.controlled.rate)}, on its own circuit`, perDay: (cl * b.controlled.rate) / 100, dot: 'bg-[#13204b]' },
      { label: 'Controlled load supply charge', perDay: b.controlled.supply / 100 },
    ] : []),
    { label: 'Supply charge', detail: 'Fixed daily fee', perDay: b.tariff.supply / 100 },
    ...(t.exportCredit > 0 ? [{ label: 'Solar credit', detail: `${t.exportE.toFixed(1)} kWh a day exported${b.tariff.feedInTier ? '' : ` at ${rate(b.tariff.feedIn)}`}`, perDay: -t.exportCredit }] : []),
  ];
  // When the profile matches the bill, show the bill's own total so the two figures agree to the cent.
  const totalPeriod = note.ok ? bill.total : modelDaily * b.days;
  const stats: [string, string, string?][] = [
    ['Total home use', `${(t.load + cl).toFixed(1)} kWh/day`, cl > 0 ? `${t.load.toFixed(1)} main meter + ${clText} controlled load` : undefined],
    ['Bought from grid', `${(t.gridHome + cl).toFixed(1)} kWh/day`, cl > 0 ? `incl. ${clText} on your controlled load` : undefined],
    ...(b.existingPv > 0 ? [
      ['From your own solar', `${(t.sunHome + t.battSun).toFixed(1)} kWh/day`, cl > 0 ? 'main meter only: a controlled load can’t use solar' : undefined] as [string, string, string?],
      ['Exported', `${t.exportE.toFixed(1)} kWh/day`] as [string, string, string?],
    ] : []),
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {stats.map(([k, v, sub]) => (
          <div key={k} className="rounded-xl border bg-card p-3"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{k}</p><p className="font-serif text-base sm:text-xl font-bold tnum">{v}</p>{sub && <p className="text-[11px] leading-tight text-muted-foreground mt-0.5">{sub}</p>}</div>
        ))}
      </div>
      <section className="rounded-2xl border bg-card p-4 lg:p-5">
        <h3 className="font-serif text-2xl sm:text-3xl text-[#13204b]">Your average day</h3>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 mb-3">Each shortlisted system is simulated against this household’s calibrated profile and entered time-of-use tariff. Choose a combination to overlay its actual panel output, solar/battery supply to the home, and remaining grid demand against household use.{b.existingPv > 0 ? ' Existing solar is included.' : ''}{b.tariff.mode === 'tou' ? ' Your time brackets are shaded.' : ''}{cl > 0 ? ` Your controlled load (${clText} kWh a day) is on its own circuit and tariff, so it is included in the totals and bill breakdown but not in this chart.` : ''}</p>
        {systems.length === 0 && recommendationsLoading && <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Testing system combinations against your profile…</p>}
        {systems.length === 0 && recommendationsFailed && <p className="mb-3 text-xs text-amber-800">System overlays couldn’t be loaded. Your profile is still matched to the bill; try Explore solutions to run the system search.</p>}
        <ProfileChart b={b} c={c} cl={cl} systems={systems} selected={selected} onSelect={selectSystem} />
      </section>
      <div className="rounded-2xl border bg-card p-4 lg:p-5">
        <h3 className="font-serif text-lg font-bold">Your bill, broken down</h3>
        <p className="text-xs text-muted-foreground mb-3">Each line shows what it costs a day and over a quarter (91 days), whatever period your bill covers. All amounts are in Australian dollars.</p>
        <table className="w-full text-sm tnum">
          <thead className="text-xs text-muted-foreground"><tr><th className="pb-2 font-medium text-left">Bill item</th><th className="pb-2 font-medium text-right whitespace-nowrap pl-3">Per day</th><th className="pb-2 font-medium text-right whitespace-nowrap pl-3">Per quarter</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t align-top">
                <td className="py-2.5">
                  <span className="flex items-center font-medium">{r.dot && <i className={`inline-block w-2.5 h-2.5 rounded-full mr-2 shrink-0 ${r.dot}`} />}{r.label}</span>
                  {r.detail && <span className={`block text-xs text-muted-foreground ${r.dot ? 'ml-[18px]' : ''}`}>{r.detail}</span>}
                </td>
                <td className="py-2.5 text-right whitespace-nowrap pl-3">{money(r.perDay)}</td>
                <td className="py-2.5 text-right whitespace-nowrap pl-3">{money(r.perDay * QUARTER_DAYS)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-[#13204b] font-bold"><td className="py-2.5">Total</td><td className="py-2.5 text-right whitespace-nowrap pl-3">{money(totalPeriod / b.days)}</td><td className="py-2.5 text-right whitespace-nowrap pl-3">{money((totalPeriod / b.days) * QUARTER_DAYS)}</td></tr>
          </tbody>
        </table>
        <p className={`mt-3 flex gap-2 text-xs rounded-lg p-2.5 ${note.ok ? 'bg-emerald-500/10 text-emerald-800' : 'bg-amber-500/10 text-amber-800'}`}>
          {note.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {note.text}
        </p>
      </div>
    </div>
  );
}
