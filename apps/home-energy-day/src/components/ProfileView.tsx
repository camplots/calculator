import { Area, AreaChart, CartesianGrid, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Bill, Calibration, billLines, tariffOf, useKeys } from '../lib/bill';
import { PERIOD_META, Period, clOutsideKwh, fmtTime, netCost } from '../lib/sim';

const dollarsC = (v: number) => `$${v.toFixed(2)}`;
const money = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const QUARTER_DAYS = 91;
const tick = (h: number) => (h === 12 ? 'noon' : h % 24 === 0 ? '12am' : h < 12 ? `${h}am` : `${h - 12}pm`);

function ProfileChart({ b, c, cl }: { b: Bill; c: Calibration; cl: number }) {
  const keys = useKeys(b.tariff);
  const data = c.steps.map((s) => {
    const bracket = b.tariff.mode === 'tou' ? b.tariff.hours[Math.floor(s.hour) % 24] : null;
    return {
      ...s,
      peakImports: bracket === 'peak' ? s.gridHome : 0,
      shoulderImports: bracket === 'shoulder' ? s.gridHome : 0,
      offpeakImports: bracket === 'offpeak' ? s.gridHome : 0,
    };
  });
  const bands = b.tariff.mode === 'tou' ? b.tariff.hours.map((p, h) => ({ h, color: PERIOD_META[p].color })) : [];
  const imports = keys.filter((k) => k !== 'flat');
  const importKey: Record<string, string> = { peak: 'peakImports', shoulder: 'shoulderImports', offpeak: 'offpeakImports' };
  return (
    <>
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          {bands.map((x) => <ReferenceArea key={x.h} x1={x.h} x2={x.h + 1} fill={x.color} fillOpacity={0.2} stroke="none" />)}
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="hour" type="number" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]} tickFormatter={tick} fontSize={11} stroke="hsl(var(--muted-foreground))" />
          <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" unit=" kW" width={52} />
          <Tooltip labelFormatter={(h) => fmtTime(Number(h))} formatter={(v: number) => `${v.toFixed(2)} kW`} />
          {imports.map((k) => <Area key={k} type="linear" dataKey={importKey[k]} name={`${PERIOD_META[k as Period].label} grid purchases`} stroke={PERIOD_META[k as Period].color} strokeWidth={1.5} fill={PERIOD_META[k as Period].color} fillOpacity={0.3} isAnimationActive={false} />)}
          <Area type="monotone" dataKey="load" name={cl > 0 ? 'Home use (main meter)' : 'Calibrated household use'} stroke="#13204b" strokeWidth={3} fill="#13204b" fillOpacity={0.06} isAnimationActive={false} />
          {b.existingPv > 0 && <Line type="monotone" dataKey="pv" name="Solar used, stored or exported" stroke="#d99b00" strokeWidth={2.5} dot={false} isAnimationActive={false} />}
          {b.existingPv > 0 && <Line type="monotone" dataKey="solarPotential" name="Panel output before export/inverter limits" stroke="#b56b00" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
        </AreaChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#13204b]" />Calibrated household use</span>
        {imports.map((k) => <span key={k}><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: PERIOD_META[k as Period].color }} />{PERIOD_META[k as Period].label} grid purchases · {c.model[k].toFixed(1)} kWh/day</span>)}
        {b.existingPv > 0 && <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#d99b00]" />Solar used, stored or exported</span>}
        {b.existingPv > 0 && <span><i className="mr-1.5 inline-block w-3 border-t-2 border-dashed border-[#b56b00] align-middle" />Panel output before limits</span>}
      </div>
    </>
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
      : { ok: true, text: `Matches your bill: ${money(bill.total)} over ${b.days} days. This profile is based on the figures you entered from your bill.` };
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
  const totalPeriod = note.ok ? bill.total : modelDaily * b.days;
  const solarPotential = t.pv + t.curtailed + t.clipped;
  const stats: [string, string, string?][] = [
    ['Total home use', `${(t.load + cl).toFixed(1)} kWh/day`, cl > 0 ? `${t.load.toFixed(1)} main meter + ${clText} controlled load` : 'Includes power used directly from your solar'],
    ['Bought from grid', `${(t.gridHome + cl).toFixed(1)} kWh/day`, cl > 0 ? `Includes ${clText} kWh on your separate controlled-load circuit` : 'This is what your bill’s usage brackets measure'],
    ...(b.existingPv > 0 ? ([
      ['Solar to home', `${t.sunHome.toFixed(1)} kWh/day`, 'Used directly as it is generated'],
      ['Battery to home', `${(t.battSun + t.battOld + t.battGrid).toFixed(1)} kWh/day`, 'Energy delivered from the battery'],
      ['Solar to battery', `${t.chargeSun.toFixed(1)} kWh/day`, 'Stored for later use'],
      ['Panel energy available', `${solarPotential.toFixed(1)} kWh/day`, `${(t.curtailed + t.clipped).toFixed(1)} kWh/day curtailed or clipped by system limits`],
      ['Exported', `${t.exportE.toFixed(1)} kWh/day`],
    ] as [string, string, string][]) : []),
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
        {stats.map(([k, v, sub]) => (
          <div key={k} className="rounded-xl border bg-card p-3"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{k}</p><p className="font-serif text-base sm:text-xl font-bold tnum">{v}</p>{sub && <p className="text-[11px] leading-tight text-muted-foreground mt-0.5">{sub}</p>}</div>
        ))}
      </div>
      <p className="rounded-xl border border-[#13204b]/15 bg-card/70 px-3 py-2 text-xs text-muted-foreground">
        Grid purchases and total home use are different: solar used at home never appears as a grid charge. The chart separates grid purchases in each time bracket from the full household-use curve.
      </p>
      <section className="rounded-2xl border bg-card p-4 lg:p-5">
        <h3 className="font-serif text-2xl sm:text-3xl text-[#13204b]">Your average day</h3>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 mb-3">Estimated household use, billed grid imports by time bracket, and existing solar output across an average day.{cl > 0 ? ` Your controlled load (${clText} kWh a day) is separate and appears in the totals and bill breakdown, not the curve.` : ''}</p>
        <ProfileChart b={b} c={c} cl={cl} />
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
