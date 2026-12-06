import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Search, ArrowUpDown } from 'lucide-react';
import type { EvaluatedSystem, Option } from '../lib/types';
import { dollars } from '../lib/sim';
import { Input } from '@project/components/ui/input';
import { Button } from '@project/components/ui/button';

const PAGE_SIZE = 25;
type SortKey = 'upfront' | 'yearlySaving' | 'saving10' | 'tenYear' | 'roi' | 'payback' | 'selfPct';
const columns: { key: SortKey; label: string; desc?: boolean; show: (o: Option) => string }[] = [
  { key: 'upfront', label: 'Upfront', show: (o) => dollars(o.upfront) },
  { key: 'yearlySaving', label: 'Year 1 saving / yr', show: (o) => dollars(o.yearlySaving) },
  { key: 'saving10', label: 'Year 10 saving / yr', show: (o) => dollars(o.saving10) },
  { key: 'tenYear', label: '10-year net', desc: true, show: (o) => dollars(o.tenYear) },
  { key: 'roi', label: '10-year ROI', desc: true, show: (o) => `${Math.round(o.roi)}%` },
  { key: 'payback', label: 'Payback', show: (o) => o.payback >= 50 ? '—' : `${o.payback.toFixed(1)} yrs` },
  { key: 'selfPct', label: 'Self-powered', desc: true, show: (o) => `${Math.floor(o.selfPct + 1e-6)}%` },
];

function SystemName({ o }: { o: Option }) {
  if (o.isNoUpgrade) return <span className="font-semibold">Keep current system</span>;
  return <span className="font-semibold">{o.newPv > 0 ? `+${o.newPv.toFixed(2)} kW solar` : 'No new solar'}<br />{o.cap > 0 ? `${o.cap.toFixed(1)} kWh battery · ${o.inverter} kW inverter` : 'No battery'}</span>;
}

function ProfileFigures({ title, p }: { title: string; p: EvaluatedSystem['year1Profile'] }) {
  const values: [string, string][] = [
    ['Household use', `${p.loadKwh.toFixed(1)} kWh/day`], ['Solar generation', `${p.pvKwh.toFixed(1)} kWh/day`],
    ['Grid to home', `${p.gridHomeKwh.toFixed(1)} kWh/day`], ['Grid to battery', `${p.batteryGridKwh.toFixed(1)} kWh/day`],
    ['Exported', `${p.exportKwh.toFixed(1)} kWh/day`], ['Modeled bill', `${dollars(p.dailyCost)}/day`],
    ['Self-powered', `${Math.floor(p.selfPct + 1e-6)}%`], ['Simulation steps', `${p.stepCount} × 3 minutes`],
  ];
  return <div className="rounded-lg border bg-background p-3"><h4 className="font-bold text-sm">{title}</h4><dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">{values.map(([k, v]) => <div key={k}><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{k}</dt><dd className="text-sm font-semibold tabular-nums">{v}</dd></div>)}</dl></div>;
}

function CandidateProfile({ item }: { item: EvaluatedSystem }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 font-bold text-primary underline underline-offset-2">
      {open ? 'Hide day output' : 'View day output'} <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div className="min-w-[640px] space-y-2 py-2">
      <p className="text-xs text-muted-foreground">Exact bill-season profile, simulated at 3-minute resolution. The 10-year day includes modeled usage growth, panel wear and battery fade.</p>
      <ProfileFigures title="Year 1 average day" p={item.year1Profile} />
      <ProfileFigures title="Year 10 average day" p={item.year10Profile} />
      <p className="text-xs text-muted-foreground">Four-season financial projection: year-one and year-ten savings are modeled, then savings are projected over ten years using the configured escalation and usage-growth assumptions.</p>
      <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted/50 p-3 sm:grid-cols-4">
        <div><dt className="text-[10px] uppercase text-muted-foreground">Year 1 modeled bill</dt><dd className="font-semibold">{dollars(item.option.cost)}/yr</dd></div>
        <div><dt className="text-[10px] uppercase text-muted-foreground">Year 10 modeled bill</dt><dd className="font-semibold">{dollars(item.option.cost10)}/yr</dd></div>
        <div><dt className="text-[10px] uppercase text-muted-foreground">Battery cycles/year</dt><dd className="font-semibold">{item.option.cap ? Math.round(item.option.cyclesYr) : '—'}</dd></div>
        <div><dt className="text-[10px] uppercase text-muted-foreground">Battery health at year 10</dt><dd className="font-semibold">{item.option.cap ? `${Math.round(item.option.health10 * 100)}%` : '—'}</dd></div>
      </dl>
    </div>}
  </>;
}

export default function CalculatedSystems({ systems }: { systems: EvaluatedSystem[] }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('tenYear');
  const [descending, setDescending] = useState(true);
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return systems.filter(({ option: o }) => !q || `${o.isNoUpgrade ? 'keep current system' : ''} ${o.newPv.toFixed(2)} kw solar ${o.cap.toFixed(1)} kwh battery ${o.inverter} kw inverter`.includes(q))
      .sort((a, b) => (a.option[sort] - b.option[sort]) * (descending ? -1 : 1));
  }, [systems, query, sort, descending]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const changeSort = (key: SortKey) => { if (sort === key) setDescending((v) => !v); else { setSort(key); setDescending(columns.find((c) => c.key === key)?.desc ?? false); } setPage(0); };
  return <section className="mt-8 rounded-2xl border-2 border-[#13204b]/20 bg-card p-3 sm:p-5" aria-labelledby="calculated-systems-title">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><h2 id="calculated-systems-title" className="font-serif text-xl font-extrabold text-[#13204b] sm:text-2xl">Every calculated system</h2>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">All {systems.length.toLocaleString()} eligible systems the calculator tested, including keeping your current setup. These are calculated comparisons, not saved or quoted systems.</p></div>
      <label className="relative block w-full sm:max-w-xs"><span className="sr-only">Search calculated systems</span><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder="Search solar or battery size…" className="pl-9" /></label>
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Sorted by {columns.find((c) => c.key === sort)?.label.toLowerCase()} {descending ? 'highest first' : 'lowest first'} · Select a column to sort. Use “View day output” for each system’s year-one and year-ten profile simulation.</p>
    <div className="mt-3 overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
        <thead className="bg-muted/70"><tr><th className="sticky left-0 z-10 min-w-[210px] bg-muted/90 px-3 py-2">System</th>
          {columns.map((c) => <th key={c.key} className="whitespace-nowrap px-3 py-2"><button type="button" onClick={() => changeSort(c.key)} className="inline-flex items-center gap-1 font-bold hover:text-primary">{c.label}<ArrowUpDown className="h-3 w-3" /></button></th>)}
          <th className="min-w-[150px] px-3 py-2">Calculated profile</th></tr></thead>
        <tbody>{visible.map((item) => <tr key={`${item.option.isNoUpgrade ? 'current' : 'candidate'}-${item.option.newPv}-${item.option.cap}-${item.option.inverter}`} className="border-t align-top hover:bg-muted/30">
          <td className="sticky left-0 z-10 bg-card px-3 py-3"><SystemName o={item.option} /></td>
          {columns.map((c) => <td key={c.key} className="whitespace-nowrap px-3 py-3 tabular-nums">{c.show(item.option)}</td>)}
          <td className="px-3 py-3"><CandidateProfile item={item} /></td>
        </tr>)}
          {!visible.length && <tr><td colSpan={columns.length + 2} className="px-4 py-10 text-center text-muted-foreground">No systems match “{query}”.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">Showing {filtered.length ? page * PAGE_SIZE + 1 : 0}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length.toLocaleString()} systems</p>
      <div className="flex items-center gap-2"><Button size="sm" variant="outline" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}><ChevronLeft className="mr-1 h-4 w-4" />Previous</Button>
        <span className="min-w-16 text-center text-xs tabular-nums">Page {page + 1} of {pageCount}</span>
        <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button></div>
    </div>
  </section>;
}
