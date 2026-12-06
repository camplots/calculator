import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { compareSystems } from 'zitejs/api';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { cn } from '@project/components/lib/utils';
import { Home, Option, Prices, fmtKw, modeledSelfPoweredLabel } from '../lib/types';
import { Settings, dollars } from '../lib/sim';
import { yrs } from './Recommend';

type Row = { label: string; a: number; b: number; fmt: (v: number) => string; deltaFmt?: (v: number) => string; good: 'up' | 'down' | 'none' };
const pct = (v: number) => `${Math.round(v)}%`;
const moneyDelta = (v: number) => `$${v.toFixed(2)}`;
const percentDelta = (v: number) => `${v.toFixed(2)}%`;
const sys = (o: Option) => `+${fmtKw(o.newPv)} kW solar · ${fmtKw(o.cap)} kWh battery${o.cap > 0 ? ` · ${o.inverter} kW` : ''}${o.gridCharge ? ' · bi-directional charging' : ''}`;

function rows(a: Option, b: Option): Row[] {
  return [
    { label: 'Upfront cost', a: a.upfront, b: b.upfront, fmt: dollars, deltaFmt: moneyDelta, good: 'down' },
    { label: 'Saving, year 1', a: a.yearlySaving, b: b.yearlySaving, fmt: dollars, deltaFmt: moneyDelta, good: 'up' },
    { label: 'Year 10 saving vs today (today’s rates)', a: a.saving10, b: b.saving10, fmt: dollars, deltaFmt: moneyDelta, good: 'up' },
    { label: 'Total 10-yr savings', a: a.tenYear + a.upfront, b: b.tenYear + b.upfront, fmt: dollars, deltaFmt: moneyDelta, good: 'up' },
    { label: '10-yr net return', a: a.tenYear, b: b.tenYear, fmt: dollars, deltaFmt: moneyDelta, good: 'up' },
    { label: '10-yr ROI', a: a.roi, b: b.roi, fmt: pct, deltaFmt: percentDelta, good: 'up' },
    { label: 'Payback', a: a.payback, b: b.payback, fmt: yrs, deltaFmt: (v) => `${v.toFixed(2)} yrs`, good: 'down' },
    { label: 'New bill, year 1', a: a.cost, b: b.cost, fmt: dollars, deltaFmt: moneyDelta, good: 'down' },
    { label: 'Modelled solar-supplied share', a: a.selfPct, b: b.selfPct, fmt: modeledSelfPoweredLabel, deltaFmt: percentDelta, good: 'up' },
    { label: 'Battery cycles / yr', a: a.cyclesYr, b: b.cyclesYr, fmt: (v) => `${Math.round(v)}`, deltaFmt: (v) => v.toFixed(2), good: 'down' },
    { label: 'Battery capacity at yr 10', a: a.health10 * 100, b: b.health10 * 100, fmt: pct, deltaFmt: percentDelta, good: 'up' },
  ];
}

function Delta({ r }: { r: Row }) {
  const d = r.b - r.a;
  const tiny = d === 0;
  const better = r.good === 'none' ? null : (r.good === 'up') === d > 0;
  const Icon = tiny ? Minus : d > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={cn('inline-flex items-center gap-1 font-semibold', tiny ? 'text-muted-foreground' : better ? 'text-emerald-700' : 'text-rose-700')}>
      <Icon className="w-3.5 h-3.5" />{tiny ? 'no change' : `${d > 0 ? '+' : '−'}${(r.deltaFmt ?? r.fmt)(Math.abs(d)).replace('−', '')}`}
    </span>
  );
}

function summary(a: Option, b: Option) {
  const out: string[] = [];
  const dNet = b.tenYear - a.tenYear;
  if (dNet > 0) out.push(`Your version returns ${dollars(dNet)} more over 10 years than the recommendation.`);
  else if (dNet < 0) out.push(`Your version returns ${dollars(-dNet)} less over 10 years than the recommendation.`);
  else {
    const versionPreferred = b.roi !== a.roi ? b.roi > a.roi
      : b.upfront !== a.upfront ? b.upfront < a.upfront
        : b.cap !== a.cap ? b.cap < a.cap : b.newPv < a.newPv;
    out.push(`${versionPreferred ? 'Your version' : 'The recommendation'} has the edge on ROI, upfront cost and system size when net return is level.`);
  }
  const dUp = b.upfront - a.upfront;
  if (Math.abs(dUp) > 50) out.push(`It costs ${dollars(Math.abs(dUp))} ${dUp > 0 ? 'more' : 'less'} up front, and pays back in ${yrs(b.payback)} vs ${yrs(a.payback)}.`);
  if (b.cap > 0 && a.cap > 0 && Math.abs(b.cap - a.cap) > 0.5) {
    out.push(b.cap > a.cap
      ? `The larger battery cycles ${Math.round(b.cyclesYr)} times a year vs ${Math.round(a.cyclesYr)}, so it fades slower (~${Math.round(b.health10 * 100)}% vs ${Math.round(a.health10 * 100)}% at year 10) and has headroom as your usage grows.`
      : `The smaller battery works harder (${Math.round(b.cyclesYr)} vs ${Math.round(a.cyclesYr)} cycles a year), so it fades faster (~${Math.round(b.health10 * 100)}% vs ${Math.round(a.health10 * 100)}% at year 10) and has less room for growing usage.`);
  }
  if (b.saving10 - b.yearlySaving > a.saving10 - a.yearlySaving + 30) out.push('Its savings grow faster over time as your usage increases.');
  return out;
}

export default function CompareReport({ open, onOpenChange, home, prices, rec, cur }: {
  open: boolean; onOpenChange: (v: boolean) => void; home: Home; prices: Prices; rec: Settings; cur: Settings;
}) {
  const [data, setData] = useState<{ a: Option; b: Option; rs: Row[]; notes: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    setData(null); setFailed(false);
    compareSystems({ home, prices, rec, cur })
      .then(({ a, b }) => { if (live) setData({ a, b, rs: rows(a, b), notes: summary(a, b) }); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open, home, prices, rec, cur]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">Compare your systems</DialogTitle>
          <DialogDescription>See how your changes compare with the recommendation over 10 years.</DialogDescription>
        </DialogHeader>
        {!data && !failed && <p className="text-sm text-muted-foreground flex items-center gap-2 py-6"><Loader2 className="w-4 h-4 animate-spin" />Projecting ten years for both systems…</p>}
        {failed && <p className="text-sm text-destructive py-6">Couldn’t build the comparison. Please close and try again.</p>}
        {data && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-muted/60 p-3"><p className="text-[11px] uppercase font-bold tracking-wide text-muted-foreground">Recommended</p><p className="font-semibold">{sys(data.a)}</p></div>
              <div className="rounded-xl bg-accent/15 p-3"><p className="text-[11px] uppercase font-bold tracking-wide text-accent">Your version</p><p className="font-semibold">{sys(data.b)}</p></div>
            </div>
            <ul className="space-y-1 text-sm list-disc pl-5">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            <table className="w-full text-xs sm:text-sm tnum">
              <thead className="text-xs text-muted-foreground"><tr><th className="text-left font-medium pb-1"></th><th className="text-right font-medium pb-1">Rec.</th><th className="text-right font-medium pb-1">Yours</th><th className="text-right font-medium pb-1">Change</th></tr></thead>
              <tbody>{data.rs.map((r) => (
                <tr key={r.label} className="border-t align-top"><td className="py-1.5 pr-2 leading-tight">{r.label}</td><td className="text-right py-1.5 whitespace-nowrap">{r.fmt(r.a)}</td><td className="text-right py-1.5 font-semibold whitespace-nowrap pl-2">{r.fmt(r.b)}</td><td className="text-right text-[11px] py-1.5 pl-2 whitespace-nowrap"><Delta r={r} /></td></tr>
              ))}</tbody>
            </table>
            <div>
              <p className="font-semibold text-sm mb-1">Savings by year</p>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={data.a.years.map((v, i) => ({ y: `Y${i + 1}`, rec: Math.round(v), you: Math.round(data.b.years[i]) }))} margin={{ left: -10, right: 4 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="y" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip formatter={(v: number) => dollars(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="rec" name="Recommended" fill="hsl(var(--muted-foreground))" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="you" name="Your version" fill="hsl(var(--accent))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[11px] text-muted-foreground">Both systems’ year-one and year-ten savings use today’s bill as the reference; price rises ({prices.escalation}%/yr) are applied to savings only in the ten-year cash-flow. Usage growth ({prices.usageGrowth}%/yr), panel wear and cycle-based battery fade are modeled. Solar-supplied share is an estimate, not a promise of off-grid or year-round independence.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
