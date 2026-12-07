/** Public presentation types and lightweight UI helpers. Energy-model implementation lives in ../server/sim. */
export const STEPS = 480;
export const DT = 24 / STEPS;
export const MAX_PV = 13.3;
export const MAX_PV_BATT = 15;
export const NAVY = '#13204b';
export const DEFAULT_WINDOW = { start: 11, end: 14 };
export const DEFAULT_HOURS: Period[] = Array.from({ length: 24 }, (_, h) =>
  h >= 16 && h < 21 ? 'peak' : h >= 11 && h < 16 ? 'offpeak' : 'shoulder',
);

export type Period = 'peak' | 'shoulder' | 'offpeak';
export type SeasonKey = 'summer' | 'autumn' | 'winter' | 'spring';
export type ControlledLoad = { kWhPerDay: number; rate: number; supply: number; timer: boolean };
export type Tariff = {
  mode: 'flat' | 'tou'; flat: number; peak: number; shoulder: number; offpeak: number; hours: Period[];
  feedIn: number; feedInTier?: { firstKwh: number; rate2: number }; supply: number;
  gridChargeRate?: number; window?: { start: number; end: number }; freeCapKwh?: number; controlled?: ControlledLoad;
};
export type Settings = {
  existingPv: number; newPv: number; cap: number; gridCharge: boolean; inverter: number;
  loadScale?: number[]; loadProfileKw?: number[]; sunHours?: number; season?: SeasonKey; tariff: Tariff;
  exportLimit?: number; threePhase?: boolean; coarse?: boolean;
};
export type Step = {
  hour: number; pv: number; solarMade: number; solarPotential: number; load: number; sunHome: number; battSun: number; battOld: number; battOldSun: number; battGrid: number;
  gridHome: number; exportKw: number; curtailed: number; chargeSun: number; chargeGrid: number; clipped: number;
  socOld: number; socSun: number; socGrid: number; socOldSun: number; price: number; efficiencyLoss: number;
};
export type Totals = {
  load: number; pv: number; sunHome: number; battSun: number; battOld: number; battOldSun: number; battGrid: number;
  gridHome: number; exportE: number; curtailed: number; clipped: number; chargeGrid: number; chargeSun: number;
  importCost: number; gridChargeCost: number; exportCredit: number; supplyCost: number; noSolarCost: number;
  clCost: number; byPeriod: Record<Period, number>; maxSoc: number;
};
export type Milestone = { hour: number; label: string; tone: 'sun' | 'battery' | 'grid' | 'night' };

export const SEASONS: { key: SeasonKey; label: string; sun: number }[] = [
  { key: 'summer', label: 'Summer', sun: (5.0 * 4.2) / 4.25 },
  { key: 'autumn', label: 'Autumn', sun: (3.9 * 4.2) / 4.25 },
  { key: 'winter', label: 'Winter', sun: (3.4 * 4.2) / 4.25 },
  { key: 'spring', label: 'Spring', sun: (4.7 * 4.2) / 4.25 },
];
export const PERIOD_META: Record<Period | 'flat', { label: string; cls: string; color: string }> = {
  peak: { label: 'Peak', cls: 'bg-[#ef5b5b]', color: '#ef5b5b' },
  shoulder: { label: 'Shoulder', cls: 'bg-[#f7b538]', color: '#f7b538' },
  offpeak: { label: 'Off-peak', cls: 'bg-[#2eb8a6]', color: '#2eb8a6' },
  flat: { label: 'All day', cls: 'bg-[#7cc4ff]', color: '#7cc4ff' },
};
export const SOURCES = [
  { key: 'sunHome', label: 'Sun, straight to home', color: 'hsl(var(--chart-1))' },
  { key: 'battSun', label: 'Sun, via battery', color: 'hsl(var(--chart-2))' },
  { key: 'battOld', label: 'Left from yesterday', color: 'hsl(var(--chart-3))' },
  { key: 'battGrid', label: 'Grid, via battery', color: 'hsl(var(--chart-4))' },
  { key: 'gridHome', label: 'Grid, straight to home', color: 'hsl(var(--chart-5))' },
] as const;

export const maxPv = (hasBattery: boolean) => (hasBattery ? MAX_PV_BATT : MAX_PV);
export const withTimer = (t: Tariff, timer: boolean): Tariff =>
  t.controlled && t.controlled.timer !== timer ? { ...t, controlled: { ...t.controlled, timer } } : t;
export const windowOf = (t: Tariff) => t.window ?? DEFAULT_WINDOW;
export const hourLabel = (h: number) => {
  const x = ((h % 24) + 24) % 24;
  return x === 0 ? '12am' : x === 12 ? '12pm' : x < 12 ? `${x}am` : `${x - 12}pm`;
};
export const windowLabel = (t: Tariff) => `${hourLabel(windowOf(t).start)}–${hourLabel(windowOf(t).end)}`;
export const periodAt = (t: Tariff, hour: number): Period => t.hours[Math.floor(hour) % 24];
export const netCost = (t: Totals) => t.importCost - t.exportCredit + t.supplyCost + t.clCost;
export const clOutsideKwh = (t: Tariff) => (t.controlled && !t.controlled.timer && t.controlled.kWhPerDay > 0 ? t.controlled.kWhPerDay : 0);
export function clWindow(t: Tariff): { from: number; to: number; kw: number } | null {
  const c = t.controlled;
  if (!c || c.kWhPerDay <= 0) return null;
  const hours = Math.min(8, Math.max(4, c.kWhPerDay / 3.6));
  return { from: 12.5 - hours / 2, to: 12.5 + hours / 2, kw: c.kWhPerDay / hours };
}
export const clTariffDay = (t: Tariff) => (t.controlled && t.controlled.kWhPerDay > 0 ? (t.controlled.kWhPerDay * t.controlled.rate + t.controlled.supply) / 100 : 0);
export const kw = (v: number) => `${v.toFixed(1)} kW`;
export const kwh = (v: number) => `${v.toFixed(1)} kWh`;
export const money = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`;
export const dollars = (v: number) => `${v < 0 ? '−' : ''}$${Math.round(Math.abs(v)).toLocaleString()}`;
export function fmtTime(hour: number) {
  const mins = Math.round((((hour % 24) + 24) % 24) * 60) % (24 * 60);
  const h = Math.floor(mins / 60), m = mins % 60, h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
const stable = (v: unknown): string => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`;
};
const near = (a: number | undefined, b: number | undefined) => Math.abs((a ?? 0) - (b ?? 0)) < 1e-6;
export const isTweaked = (rec: Settings, cur: Settings) =>
  !near(rec.newPv, cur.newPv) || !near(rec.cap, cur.cap) || !near(rec.existingPv, cur.existingPv)
  || ((rec.cap > 0 || cur.cap > 0) && !near(rec.inverter, cur.inverter))
  || !!rec.threePhase !== !!cur.threePhase || !!rec.gridCharge !== !!cur.gridCharge
  || stable(rec.tariff) !== stable(cur.tariff);
