import { useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, AlertTriangle, ChartSpline, Home as HouseIcon, Pause, Play, RotateCcw } from 'lucide-react';
import { Bill, Calibration, billLines, tariffOf, useKeys } from '../lib/bill';
import { PERIOD_META, Period, clOutsideKwh, fmtTime, netCost } from '../lib/sim';
import { cn } from '@project/components/lib/utils';
import Scene, { Part } from './Scene';
import { Slider } from './TouchSlider';
const dollarsC = (v: number) => `${v.toFixed(2)}`;
const money = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const tick = (h: number) => (h === 12 ? 'noon' : h % 24 === 0 ? '12am' : h < 12 ? `${h}am` : `${h - 12}pm`);

function ProfileChart({ b, c, cl }: { b: Bill; c: Calibration; /** kWh a day on a controlled load, which sits outside this curve. */ cl: number }) {
  const bands = b.tariff.mode === 'tou'
    ? b.tariff.hours.map((p, h) => ({ h, color: PERIOD_META[p].color }))
    : [];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={c.steps} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        {bands.map((x) => <ReferenceArea key={x.h} x1={x.h} x2={x.h + 1} fill={x.color} fillOpacity={0.2} stroke="none" />)}
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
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
  const [view, setView] = useState<'chart' | 'house'>('house');
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [part, setPart] = useState<Part>('home');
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
    ['From your own solar', `${(t.sunHome + t.battSun).toFixed(1)} kWh/day`, cl > 0 ? 'main meter only: a controlled load can’t use solar' : undefined],
    ['Exported', `${t.exportE.toFixed(1)} kWh/day`],
  ];
  const step = c.steps[idx] ?? c.steps[0];
  useEffect(() => { setIdx(0); setPlaying(true); }, [c]);
  useEffect(() => {
    if (view !== 'house' || !playing) return;
    if (idx >= c.steps.length - 1) { setPlaying(false); return; }
    const id = window.setTimeout(() => setIdx((i) => i + 1), 450);
    return () => window.clearTimeout(id);
  }, [view, playing, idx, c.steps.length]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {stats.map(([k, v, sub]) => (
          <div key={k} className="rounded-xl border bg-card p-3"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{k}</p><p className="font-serif text-base sm:text-xl font-bold tnum">{v}</p>{sub && <p className="text-[11px] leading-tight text-muted-foreground mt-0.5">{sub}</p>}</div>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-serif text-2xl sm:text-3xl text-[#13204b]">Your average day</h3>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl mt-0.5">Your energy profile, replicated from the figures you entered and shown hour by hour{b.existingPv > 0 ? ', including your existing solar' : ''}{b.tariff.mode === 'flat' ? ', shaped by when you said you use power' : ''}.{cl > 0 ? ` The curve is your main meter. Your controlled load (${clText} kWh a day) is on its own circuit and tariff, so it is counted in the totals and the dollars but not in the hour-by-hour picture.` : ''}{view === 'chart' && b.tariff.mode === 'tou' ? ' Shaded bands are your time brackets.' : ''}</p>
        </div>
        <div className="inline-flex rounded-full border-[3px] border-[#13204b] bg-white p-[3px] shadow-[3px_3px_0_#13204b]" role="group" aria-label="How to show your day">
          {([['house', 'House view', HouseIcon], ['chart', 'Chart', ChartSpline]] as const).map(([k, label, Icon]) => (
            <button key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k}
              className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-extrabold transition-colors', view === k ? 'bg-[#13204b] text-white' : 'text-[#13204b] hover:bg-[#ffc93c]/50')}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </div>
      </div>
      {view === 'chart'
        ? <div className="rounded-2xl border bg-card p-4 lg:p-5"><ProfileChart b={b} c={c} cl={cl} /></div>
        : <div className="rounded-2xl border bg-card p-4 lg:p-5 space-y-3">
          <div className="max-w-[360px] mx-auto"><Scene step={step} cap={0} existingPv={b.existingPv} newPv={0} selected={part} onSelect={setPart} /></div>
          <div className="flex items-center gap-3 max-w-2xl mx-auto">
            <button type="button" className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-[#13204b] text-white" aria-label={playing ? 'Pause house view' : idx >= c.steps.length - 1 ? 'Play house view again' : 'Play house view'}
              onClick={() => { if (!playing && idx >= c.steps.length - 1) setIdx(0); setPlaying((p) => !p); }}>
              {playing ? <Pause className="w-4 h-4" /> : idx >= c.steps.length - 1 ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <Slider min={0} max={c.steps.length - 1} step={1} value={[idx]} onValueChange={([v]) => { setIdx(v); setPlaying(false); }} aria-label="Profile time of day" />
            <span className="tnum font-bold text-sm w-16 text-right">{fmtTime(step.hour)}</span>
          </div>
        </div>}
      <div className="rounded-2xl border bg-card p-4 lg:p-5">
        <h3 className="font-serif text-lg font-bold">Your bill, broken down</h3>
        <p className="text-xs text-muted-foreground mb-3">What each part of your bill costs, per day and over your {b.days}-day bill.</p>
        <table className="w-full text-sm tnum">
          <thead className="text-xs text-muted-foreground"><tr><th className="pb-2 font-medium text-left" /><th className="pb-2 font-medium text-right whitespace-nowrap pl-3">Per day</th><th className="pb-2 font-medium text-right whitespace-nowrap pl-3">{b.days}-day bill</th></tr></thead>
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
