import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { Bill, Calibration, billLines, useKeys } from '../lib/bill';
import { PERIOD_META, Period, fmtTime, netCost } from '../lib/sim';
const dollarsC = (v: number) => `$${v.toFixed(2)}`;

const tick = (h: number) => (h === 12 ? 'noon' : h % 24 === 0 ? '12am' : h < 12 ? `${h}am` : `${h - 12}pm`);

function ProfileChart({ b, c }: { b: Bill; c: Calibration }) {
  const bands = b.tariff.mode === 'tou'
    ? b.tariff.hours.map((p, h) => ({ h, color: PERIOD_META[p].color }))
    : [];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={c.steps} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        {bands.map((x) => <ReferenceArea key={x.h} x1={x.h} x2={x.h + 1} fill={x.color} fillOpacity={0.09} stroke="none" />)}
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis dataKey="hour" type="number" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]} tickFormatter={tick} fontSize={11} stroke="hsl(var(--muted-foreground))" />
        <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" unit=" kW" width={52} />
        <Tooltip labelFormatter={(h) => fmtTime(Number(h))} formatter={(v: number) => `${v.toFixed(2)} kW`} />
        <Area type="monotone" dataKey="load" name="Home use" stroke="hsl(var(--primary))" strokeWidth={2} fill="hsl(var(--primary))" fillOpacity={0.12} isAnimationActive={false} />
        <Area type="monotone" dataKey="pv" name="Existing solar" stroke="hsl(var(--chart-1))" strokeWidth={2} fill="hsl(var(--chart-1))" fillOpacity={0.25} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function ProfileView({ b, c }: { b: Bill; c: Calibration }) {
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
      : { ok: true, text: `Replicated from the usage, exports and prices you entered — your figures are matched exactly (total ${dollarsC(bill.total)} over ${b.days} days) and every recommendation is tested against this profile. The shape of the day is an estimate; your totals are exactly as entered.` };
  const stats: [string, string][] = [
    ['Total home use', `${t.load.toFixed(1)} kWh/day`],
    ['Bought from grid', `${(t.gridHome).toFixed(1)} kWh/day`],
    ['From your own solar', `${(t.sunHome + t.battSun).toFixed(1)} kWh/day`],
    ['Exported', `${t.exportE.toFixed(1)} kWh/day`],
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-xl border bg-card p-3"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{k}</p><p className="font-serif text-base sm:text-xl font-bold tnum">{v}</p></div>
        ))}
      </div>
      <div className="rounded-2xl border bg-card p-4 lg:p-5 shadow-[var(--shadow-soft)]">
        <h3 className="font-serif text-lg font-bold">Your average day</h3>
        <p className="text-xs text-muted-foreground mb-3">Your energy profile, replicated from the figures you entered and shown hour by hour{b.existingPv > 0 ? ', including your existing solar' : ''}{b.tariff.mode === 'flat' ? ', shaped by when you said you use power' : ''}.{b.tariff.mode === 'tou' ? ' Shaded bands are your time brackets.' : ''}</p>
        <ProfileChart b={b} c={c} />
      </div>
      <div className="rounded-2xl border bg-card p-4 lg:p-5 shadow-[var(--shadow-soft)] overflow-x-auto">
        <h3 className="font-serif text-lg font-bold mb-3">Your average day, in dollars</h3>
        <table className="w-full text-xs sm:text-sm tnum">
          <thead className="text-xs text-muted-foreground text-left"><tr><th className="pb-2 font-medium">Bracket</th><th className="pb-2 font-medium text-right">Per day</th><th className="pb-2 font-medium text-right">Over {b.days} days</th><th className="pb-2 font-medium text-right">Cost/day</th></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k} className="border-t">
                <td className="py-2"><i className={`inline-block w-2.5 h-2.5 rounded-full mr-2 ${PERIOD_META[k].cls}`} />{PERIOD_META[k].label} <span className="text-muted-foreground">@ {b.tariff[k]}c</span></td>
                <td className="text-right">{c.model[k].toFixed(1)} kWh</td>
                <td className="text-right">{Math.round(c.model[k] * b.days)} kWh</td>
                <td className="text-right">${((c.model[k] * b.tariff[k]) / 100).toFixed(2)}</td>
              </tr>
            ))}
            <tr className="border-t"><td className="py-2">Daily supply</td><td /><td /><td className="text-right">${(b.tariff.supply / 100).toFixed(2)}</td></tr>
            {t.exportCredit > 0 && <tr className="border-t"><td className="py-2">Solar credit</td><td className="text-right">{t.exportE.toFixed(1)} kWh</td><td className="text-right">{Math.round(t.exportE * b.days)} kWh</td><td className="text-right">−${t.exportCredit.toFixed(2)}</td></tr>}
            <tr className="border-t font-bold"><td className="py-2">Total</td><td /><td className="text-right">${(modelDaily * b.days).toFixed(2)}</td><td className="text-right">${modelDaily.toFixed(2)}</td></tr>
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
