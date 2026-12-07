import { Part } from './Scene';
import { Step, Totals, kw, kwh, fmtTime } from '../lib/sim';

export function liveSentence(s: Step) {
  const t = fmtTime(s.hour);
  const batt = s.battSun + s.battOld + s.battGrid;
  if (s.solarMade > 0.05) {
    let tail = '';
    if (s.chargeSun > 0.05) tail += ` ${kw(s.chargeSun)} is filling the battery.`;
    if (s.exportKw > 0.05) tail += ` ${kw(s.exportKw)} is going to the grid.`;
    if (s.gridHome > 0.05) tail += ` The grid tops up ${kw(s.gridHome)}.`;
    if (batt > 0.05) tail += ` The battery adds ${kw(batt)}.`;
    return `At ${t} your panels make ${kw(s.solarMade)} and your home uses ${kw(s.load)}.${tail}`;
  }
  if (batt > 0.05) return `At ${t} the sun is down. Your battery is supplying ${kw(batt)} of your home's ${kw(s.load)}${s.gridHome > 0.05 ? `, with ${kw(s.gridHome)} from the grid` : ''}.`;
  return `At ${t} the sun is down and your home is drawing ${kw(s.gridHome)} from the grid.`;
}

export default function DetailCard({ part, s, t, cap }: { part: Part; s: Step; t: Totals; cap: number }) {
  const soc = s.socOld + s.socSun + s.socGrid;
  const pct = (v: number) => (t.load > 0 ? `${Math.round((v / t.load) * 100)}%` : '0%');
  const content: Record<Part, { title: string; lines: string[] }> = {
    home: {
      title: 'Your home',
      lines: [`Using ${kw(s.load)} right now — ${kwh(t.load)} so far today.`,
        `Where it came from: ${pct(t.sunHome)} sun direct, ${pct(t.battSun + t.battOldSun)} sun via battery, ${pct(t.battOld - t.battOldSun + t.battGrid)} grid via battery, ${pct(t.gridHome)} grid.`],
    },
    solar: {
      title: 'Solar panels',
      lines: [`Actually generating ${kw(s.solarMade)} now — ${kwh(t.pv)} generated so far today.`,
        `${kwh(t.sunHome)} went to the home, ${kwh(t.chargeSun)} into the battery and ${kwh(t.exportE)} to the grid. ${t.curtailed + t.clipped > 0.05 ? `${kwh(t.curtailed + t.clipped)} of available panel output was curtailed by the export limit or clipped by the inverter.` : 'The generated amount counts only energy used, stored or exported.'}`],
    },
    battery: {
      title: 'Battery',
      lines: [`Holding ${kwh(soc)} of ${kwh(cap)} (${Math.round((soc / cap) * 100)}%).`,
        `Inside: ${kwh(s.socSun)} from your sun, ${kwh(s.socGrid)} from the grid, ${kwh(s.socOld)} left from yesterday.`],
    },
    grid: {
      title: 'Grid & meter',
      lines: [`Right now: ${s.exportKw > 0.05 ? `exporting ${kw(s.exportKw)}` : s.gridHome + s.chargeGrid > 0.05 ? `importing ${kw(s.gridHome + s.chargeGrid)}` : 'idle'} at ${s.price}c/kWh.`,
        `Today so far: ${kwh(t.gridHome + t.chargeGrid)} bought (${kwh(t.chargeGrid)} into the battery), ${kwh(t.exportE)} sold.`],
    },
  };
  const c = content[part];
  return (
    <div className="rounded-2xl bg-card border p-4 shadow-[var(--shadow-soft)]">
      <h3 className="font-serif text-lg font-bold mb-1.5">{c.title}</h3>
      <div className="space-y-1.5 text-sm">{c.lines.map((l) => <p key={l}>{l}</p>)}</div>
      <p className="text-xs text-muted-foreground mt-2.5">Tap the roof, house, battery or pole to switch.</p>
    </div>
  );
}
