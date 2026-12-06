import { modeledSelfPoweredLabel, type EvaluatedSystem } from '../lib/types';
import { dollars, SEASONS } from '../lib/sim';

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
