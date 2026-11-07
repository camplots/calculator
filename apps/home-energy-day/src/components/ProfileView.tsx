import { useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, AlertTriangle, Pause, Play, RotateCcw } from 'lucide-react';
import { Bill, Calibration, billLines, tariffOf, useKeys } from '../lib/bill';
import { PERIOD_META, Period, clOutsideKwh, fmtTime, netCost } from '../lib/sim';
import { Slider } from './TouchSlider';
const dollarsC = (v: number) => `$${v.toFixed(2)}`;
const money = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const tick = (h: number) => (h === 12 ? 'noon' : h % 24 === 0 ? '12am' : h < 12 ? `${h}am` : `${h - 12}pm`);

function ProfileChart({ b, c, cl, hour }: { b: Bill; c: Calibration; cl: number; hour: number }) {
  const bands = b.tariff.mode === 'tou'
    ? b.tariff.hours.map((p, h) => ({ h, color: PERIOD_META[p].color }))
    : [];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={c.steps} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        {bands.map((x) => <ReferenceArea key={x.h} x1={x.h} x2={x.h + 1} fill={x.color} fillOpacity={0.2} stroke="none" />)}
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <ReferenceLine x={hour} stroke="#f0703a" strokeWidth={2.5} />
        <XAxis dataKey="hour" type="number" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]} tickFormatter={tick} fontSize={11} stroke="hsl(var(--muted-foreground))" />
        <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" unit=" kW" width={52} />
        <Tooltip labelFormatter={(h) => fmtTime(Number(h))} formatter={(v: number) => `${v.toFixed(2)} kW`} />
        <Area type="monotone" dataKey="load" name={cl > 0 ? 'Home use (main meter)' : 'Home use'} stroke="#13204b" strokeWidth={3} fill="#13204b" fillOpacity={0.1} isAnimationActive={false} />
        <Area type="monotone" dataKey="pv" name="Existing solar" stroke="#13204b" strokeWidth={2.5} fill="#ffc93c" fillOpacity={0.8} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function ProfileView({ b, c }: { b: Bill; c: Calibration }) {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const bill = billLines(b);
  const current = c.steps[idx] ?? c.steps[0];
  useEffect(() => { setIdx(0); setPlaying(true); }, [c]);
  useEffect(() => {
    if (!playing) return;
    if (idx >= c.steps.length - 1) { setPlaying(false); return; }
    const ms = 90_000 / Math.max(1, c.steps.length - 1);
    const id = window.setTimeout(() => setIdx((i) => i + 1), ms);
    return () => window.clearTimeout(id);
  }, [playing, idx, c.steps.length]);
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
    ['From your own solar', `${(t.sunHome + t.battSun).toFixed(1)} kWh/day`, cl > 0 ? 'main meter only: a controlled load can’t use solar' : undefined],
    ['Exported', `${t.exportE.toFixed(1)} kWh/day`],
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
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 mb-3">Your energy profile, replicated hour by hour from the figures you entered. The marker plays through the full 24 hours; drag the slider to jump to a time.{b.existingPv > 0 ? ' Existing solar is included.' : ''}{b.tariff.mode === 'flat' ? ' Usage is shaped by when you said you use power.' : ''}{b.tariff.mode === 'tou' ? ' Your time brackets are shaded.' : ''}{cl > 0 ? ` Your controlled load (${clText} kWh a day) is on its own circuit and tariff, so it is included in the totals and bill breakdown but not in this chart.` : ''}</p>
        <ProfileChart b={b} c={c} cl={cl} hour={current.hour} />
        <div className="flex items-center gap-3 max-w-2xl mx-auto mt-3">
          <button type="button" className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-[#13204b] text-white" aria-label={playing ? 'Pause 24-hour chart' : idx >= c.steps.length - 1 ? 'Replay 24-hour chart' : 'Play 24-hour chart'}
            onClick={() => { if (!playing && idx >= c.steps.length - 1) setIdx(0); setPlaying((p) => !p); }}>
            {playing ? <Pause className="w-4 h-4" /> : idx >= c.steps.length - 1 ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <Slider min={0} max={c.steps.length - 1} step={1} value={[idx]} onValueChange={([v]) => { setIdx(v); setPlaying(false); }} aria-label="24-hour chart time" />
          <span className="tnum font-bold text-sm w-16 text-right">{fmtTime(current.hour)}</span>
        </div>
      </section>
      <div className="rounded-2xl border bg-card p-4 lg:p-5">
        <h3 className="font-serif text-lg font-bold">Your bill, broken down</h3>
        <p className="text-xs text-muted-foreground mb-3">Each line shows its daily cost and the amount it contributes to your {b.days}-day bill. All amounts are in Australian dollars.</p>
        <table className="w-full text-sm tnum">
          <thead className="text-xs text-muted-foreground"><tr><th className="pb-2 font-medium text-left">Bill item</th><th className="pb-2 font-medium text-right whitespace-nowrap pl-3">Cost per day</th><th className="pb-2 font-medium text-right whitespace-nowrap pl-3">Cost for {b.days} days</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t align-top">
                <td className="py-2.5">
                  <span className="flex items-center font-medium">{r.dot && <i className={`inline-block w-2.5 h-2.5 rounded-full mr-2 shrink-0 ${r.dot}`} />}{r.label}</span>
                  {r.detail && <span className={`block text-xs text-muted-foreground ${r.dot ? 'ml-[18px]' : ''}`}>{r.detail}</span>}
                </td>
                <td className="py-2.5 text-right whitespace-nowrap pl-3">{money(r.perDay)}</td>
                <td className="py-2.5 text-right whitespace-nowrap pl-3">{money(r.perDay * b.days)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-[#13204b] font-bold"><td className="py-2.5">Total</td><td className="py-2.5 text-right whitespace-nowrap pl-3">{money(totalPeriod / b.days)}</td><td className="py-2.5 text-right whitespace-nowrap pl-3">{money(totalPeriod)}</td></tr>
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
