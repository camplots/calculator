import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Search, ArrowUpDown } from 'lucide-react';
import { modeledSelfPoweredLabel, type EvaluatedSystem, type Option } from '../lib/types';
import { dollars, SEASONS } from '../lib/sim';
import { Input } from '@project/components/ui/input';
import { Button } from '@project/components/ui/button';

const PAGE_SIZE = 25;
type SortKey = 'upfront' | 'yearlySaving' | 'saving10' | 'tenYear' | 'roi' | 'payback' | 'selfPct';
const columns: { key: SortKey; label: string; desc?: boolean; show: (o: Option) => string }[] = [
  { key: 'upfront', label: 'Upfront', show: (o) => dollars(o.upfront) },
  { key: 'yearlySaving', label: 'Year 1 saving / yr', show: (o) => dollars(o.yearlySaving) },
  { key: 'saving10', label: 'Year 10 saving vs today', show: (o) => dollars(o.saving10) },
  { key: 'tenYear', label: '10-year net', desc: true, show: (o) => dollars(o.tenYear) },
  { key: 'roi', label: '10-year ROI', desc: true, show: (o) => `${Math.round(o.roi)}%` },
  { key: 'payback', label: 'Payback', show: (o) => o.payback >= 50 ? '—' : `${o.payback.toFixed(1)} yrs` },
  { key: 'selfPct', label: 'Modelled solar-supplied share', desc: true, show: (o) => modeledSelfPoweredLabel(o.selfPct) },
];

function SystemName({ o }: { o: Option }) {
  if (o.isNoUpgrade) return <span className="font-semibold">Keep current system</span>;
  return <span className="font-semibold">{o.newPv > 0 ? `+${o.newPv.toFixed(2)} kW solar` : 'No new solar'}<br />{o.cap > 0 ? `${o.cap.toFixed(1)} kWh battery · ${o.inverter} kW inverter` : 'No battery'}</span>;
}

function FigureGroup({ title, values }: { title: string; values: [string, string][] }) {
  return <div className="rounded-lg border bg-background p-3"><h5 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</h5><dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-3">{values.map(([label, value]) => <div key={label}><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="text-sm font-semibold tabular-nums">{value}</dd></div>)}</dl></div>;
}

export function ProfileFigures({ title, p }: { title: string; p: EvaluatedSystem['year1Profile'] }) {
  const kwh = (v: number) => `${v.toFixed(1)} kWh/day`;
  const money = (v: number) => `$${v.toFixed(2)}`;
  const importText = (item: { kwh: number; cost: number }) => `${kwh(item.kwh)} · ${money(item.cost)} · ${item.kwh > 0 ? `${(item.cost / item.kwh * 100).toFixed(1)}¢/kWh effective` : '—'}`;
  const seasonalBasis = SEASONS.map((season) => `${season.label} ${season.sun.toFixed(2)}`).join(' · ');
  const importRows: [string, string][] = p.tariffMode === 'tou' ? [
    ['Peak imports', importText(p.importByPeriod.peak)],
    ['Shoulder imports', importText(p.importByPeriod.shoulder)],
    ['Off-peak imports', importText(p.importByPeriod.offpeak)],
  ] : [['Flat-rate imports', importText(p.mainMeterImports)]];
  const basisNote = p.seasonLabel === 'Annual average'
    ? 'This is the annual-average solar profile, using 4.2 kWh/kW/day.'
    : `This is the visitor’s ${p.seasonLabel} bill-season yield, shown separately from the annual average.`;
  return <div className="space-y-2 rounded-lg border bg-background p-3">
    <div><h4 className="font-bold text-sm">{title}</h4>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Panel-side estimate: {p.arrayKw.toFixed(2)} kW × {p.sunHoursPerKwDay.toFixed(2)} kWh/kW/day = {kwh(p.solarPotentialKwh)} before inverter and export limits. {basisNote} Model seasonal yields (kWh/kW/day): {seasonalBasis}; their four-season mean is 4.20. At 10 kW that is 42 kWh/day before limits.</p></div>
    <div className="grid gap-2 sm:grid-cols-2">
      <FigureGroup title="What supplied household use" values={[
        ['Total household use', kwh(p.loadKwh)], ['Solar direct to home', kwh(p.solarDirectKwh)],
        ['Battery: solar charged today', kwh(p.batterySolarToHomeKwh)], ['Battery carry-in (origin unknown)', kwh(p.batteryCarryToHomeKwh)],
        ['Battery: grid charged', kwh(p.batteryGridToHomeKwh)], ['Grid direct to home', kwh(p.gridHomeKwh)],
      ]} />
      <FigureGroup title="Panel output and destinations" values={[
        ['Panel energy before limits', kwh(p.solarPotentialKwh)], ['Solar energy allocated', kwh(p.pvKwh)],
        ['Solar to battery (charge input)', kwh(p.solarToBatteryKwh)], ['Exported to grid', kwh(p.exportKwh)],
        ['Inverter clipping', kwh(p.clippedKwh)], ['Export-limit curtailment', kwh(p.curtailedKwh)],
      ]} />
      <FigureGroup title={p.tariffMode === 'tou' ? 'Main-meter imports by TOU bracket' : 'Main-meter flat-rate imports'} values={importRows} />
      <FigureGroup title="Daily bill reconciliation" values={[
        ['Main-meter import cost', money(p.tariffMode === 'tou' ? Object.values(p.importByPeriod).reduce((sum, row) => sum + row.cost, 0) : p.mainMeterImports.cost)],
        ['Export credit', `−${money(p.exportCredit)}`], ['Main supply charge', money(p.supplyCost)],
        ['Controlled load · separate tariff', money(p.controlledLoadCost)], ['Modeled net bill', `${money(p.dailyCost)}/day`],
      ]} />
      <FigureGroup title="Battery and household" values={[
        ['Grid energy into battery', kwh(p.batteryGridKwh)], ['Modelled use from solar', modeledSelfPoweredLabel(p.selfPct)],
        ['Simulation resolution', `${p.stepCount} × 3 minutes`],
      ]} />
    </div>
    <p className="text-[11px] leading-relaxed text-muted-foreground">TOU bracket rows include direct home imports and any grid-to-battery charging, valued at the actual interval rates (including any special window price/cap). Export credit, supply and separately metered controlled-load costs are itemized in the bill reconciliation.</p>
    <p className="text-[11px] leading-relaxed text-muted-foreground">Household-use check: direct solar + battery-to-home flows + grid-to-home flows equal modeled use. Battery carry-in is prior-day stored energy of unknown origin and is not credited as solar-supplied. This modeled-day share is not a promise of off-grid or year-round independence; actual weather and usage vary.</p>
  </div>;
}

function CandidateProfile({ item }: { item: EvaluatedSystem }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 font-bold text-primary underline underline-offset-2">
      {open ? 'Hide day output' : 'View day output'} <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div className="space-y-2 py-2">
      <p className="text-xs text-muted-foreground">The main day outputs use the 4.2 kWh/kW/day annual-average solar basis and the same calibrated household demand profile, simulated at 3-minute resolution. Year 10 also includes modeled usage growth, panel wear and battery fade. Financial rankings separately evaluate all four seasonal profiles.</p>
      <ProfileFigures title="Year 1 · annual-average day" p={item.year1AnnualProfile} />
      <ProfileFigures title="Year 10 · annual-average day" p={item.year10AnnualProfile} />
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-semibold">Show visitor bill-season profile ({item.year1Profile.seasonLabel})</summary>
        <div className="mt-3 space-y-2">
          <ProfileFigures title="Year 1 · bill-season day" p={item.year1Profile} />
          <ProfileFigures title="Year 10 · bill-season day" p={item.year10Profile} />
        </div>
      </details>
      <p className="text-xs text-muted-foreground">Year 1 and Year 10 savings both use today’s bill as the reference, at today’s tariff rates. Electricity price rises apply only to the savings stream used for the 10-year net, payback and ROI—not to a projected year-10 no-upgrade bill.</p>
      <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted/50 p-3 sm:grid-cols-4">
        <div><dt className="text-[10px] uppercase text-muted-foreground">Year 1 modeled bill</dt><dd className="font-semibold">{dollars(item.option.cost)}/yr</dd></div>
        <div><dt className="text-[10px] uppercase text-muted-foreground">Year 10 system bill · today’s rates</dt><dd className="font-semibold">{dollars(item.option.cost10)}/yr</dd></div>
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
      .sort((a, b) => (a.option[sort] - b.option[sort]) * (descending ? -1 : 1)
        || a.option.upfront - b.option.upfront || a.option.cap - b.option.cap || a.option.newPv - b.option.newPv
        || Number(a.option.gridCharge) - Number(b.option.gridCharge) || a.option.inverter - b.option.inverter);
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
