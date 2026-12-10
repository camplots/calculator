import type { ProfileDayResult } from '../lib/types';
import { dollars } from '../lib/sim';

const DAYS = 365;

/** The bill line by line, per year: what it is today, what it would be with the system, and the difference. */
export default function BillComparison({ today, system }: { today: ProfileDayResult; system: ProfileDayResult }) {
  const imports = (p: ProfileDayResult, k: 'peak' | 'shoulder' | 'offpeak') => p.importByPeriod[k];
  type Row = { label: string; today: number; system: number; kwh?: [number, number] };
  const rows: Row[] = system.tariffMode === 'tou'
    ? (['peak', 'shoulder', 'offpeak'] as const).map((k) => ({
      label: { peak: 'Peak imports', shoulder: 'Shoulder imports', offpeak: 'Off-peak imports' }[k],
      today: imports(today, k).cost * DAYS, system: imports(system, k).cost * DAYS,
      kwh: [imports(today, k).kwh * DAYS, imports(system, k).kwh * DAYS] as [number, number],
    }))
    : [{ label: 'Imports', today: today.mainMeterImports.cost * DAYS, system: system.mainMeterImports.cost * DAYS, kwh: [today.mainMeterImports.kwh * DAYS, system.mainMeterImports.kwh * DAYS] as [number, number] }];
  rows.push({ label: 'Export credit', today: -today.exportCredit * DAYS, system: -system.exportCredit * DAYS });
  rows.push({ label: 'Supply charge', today: today.supplyCost * DAYS, system: system.supplyCost * DAYS });
  if (today.controlledLoadCost > 0 || system.controlledLoadCost > 0) rows.push({ label: 'Controlled load', today: today.controlledLoadCost * DAYS, system: system.controlledLoadCost * DAYS });
  const total: Row = { label: 'Bill per year', today: today.dailyCost * DAYS, system: system.dailyCost * DAYS };
  const money = (v: number) => `${v < 0 ? '−' : ''}${dollars(Math.abs(v))}`;
  const kwh = (v: number) => `${Math.round(v).toLocaleString('en-AU')} kWh`;
  const cell = 'py-1.5 text-right tnum';
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border-2 border-[#13204b]/15 bg-background/80 px-3 py-2 text-left">
      <table className="w-full min-w-[320px] text-xs sm:text-sm">
        <thead>
          <tr className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            <th className="py-1.5 text-left font-bold">Your bill, per year</th><th className="py-1.5 text-right font-bold">Today</th><th className="py-1.5 text-right font-bold">With this system</th><th className="py-1.5 text-right font-bold">Saving</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-[#13204b]/10">
              <td className="py-1.5 text-left">{r.label}{r.kwh && <span className="block text-[10px] text-muted-foreground tnum">{kwh(r.kwh[0])} → {kwh(r.kwh[1])}</span>}</td>
              <td className={cell}>{money(r.today)}</td><td className={cell}>{money(r.system)}</td><td className={cell}>{money(r.today - r.system)}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-[#13204b]/40 font-bold">
            <td className="py-1.5 text-left">{total.label}</td>
            <td className={cell}>{money(total.today)}</td><td className={cell}>{money(total.system)}</td><td className={cell}>{money(total.today - total.system)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
