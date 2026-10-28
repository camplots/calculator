import { DEFAULT_HOURS, DT, loadAt, MAX_PV_BATT, Period, SEASONS, SeasonKey, Settings, Tariff, simulate, totalsUpTo, STEPS, Step, Totals } from './sim';

export type UseKey = Period | 'flat';
export type Bill = {
  days: number;
  season: SeasonKey;
  tariff: Tariff;
  use: Record<UseKey, number>; // kWh bought over the bill period
  exported: number; // kWh over the bill period
  existingPv: number;
  existingBatt: number;
  invoiceTotal: number | null; // $ from the bill, for a cross-check
  hasSolar?: boolean | null; // answered the 'Do you have existing solar?' question
  invoiceChoice?: 'replicated' | 'invoice';
  pattern?: Pattern; // single-rate only: when the household mostly uses power
  controlled?: Controlled | null; // a controlled load (usually hot water) on its own tariff, if the bill has one
};

/** The controlled load as it appears on the bill: totals for the bill period, prices with GST. */
export type Controlled = { kWh: number; rate: number; supply: number };
export const DEFAULT_CONTROLLED = (days: number): Controlled => ({ kWh: Math.round(6 * days), rate: 25, supply: 15 });

/** The bill's tariff for the calculator, with its controlled load (if any) on its own tariff, or moved to a daytime timer when `timer` is true. */
export const tariffOf = (b: Bill, timer = false): Tariff =>
  b.controlled && b.controlled.kWh > 0 && b.days > 0
    ? { ...b.tariff, controlled: { kWhPerDay: b.controlled.kWh / b.days, rate: b.controlled.rate, supply: b.controlled.supply, timer } }
    : b.tariff;

export type Pattern = 'balanced' | 'away' | 'home';
export const PATTERNS: { key: Pattern; label: string; note: string }[] = [
  { key: 'balanced', label: 'Spread across the day', note: 'Someone’s often home; use is fairly even day and night' },
  { key: 'away', label: 'Mostly out during the day', note: 'Most power is used mornings, evenings and overnight' },
  { key: 'home', label: 'Mostly home during the day', note: 'Lots of daytime use — working from home, retired, kids at home' },
];

/** Per-day slider ceilings, scaled to the number of days on the bill. */
export const PER_DAY_MAX = { flat: 80, tou: 60, export: 50 };
export const rangeFor = (days: number) => {
  const d = Math.max(1, days);
  return { flat: PER_DAY_MAX.flat * d, tou: PER_DAY_MAX.tou * d, export: PER_DAY_MAX.export * d, step: d <= 3 ? 0.1 : d <= 14 ? 0.5 : 1 };
};

/** Gentle, conservative hourly shapes (kW) for single-rate homes — no big double peak. */
export function patternShape(p: Pattern, h: number) {
  const g = (c: number, w: number) => Math.exp(-Math.pow((h + 0.5 - c) / w, 2));
  if (p === 'away') return 0.45 + 0.35 * g(7, 1.3) + 0.8 * g(19, 2.6) - 0.1 * g(13, 3);
  if (p === 'home') return 0.5 + 0.2 * g(7.5, 1.5) + 0.45 * g(12.5, 3.5) + 0.5 * g(18.5, 2.5);
  return 0.5 + 0.25 * g(7.5, 1.5) + 0.25 * g(13, 3.5) + 0.55 * g(18.5, 2.6);
}

export const DEFAULT_BILL: Bill = {
  days: 91, season: 'spring',
  tariff: { mode: 'tou', flat: 33, peak: 45, shoulder: 30, offpeak: 22, hours: DEFAULT_HOURS, feedIn: 5, supply: 133 },
  use: { flat: 1800, peak: 640, shoulder: 760, offpeak: 420 },
  exported: 0, existingPv: 0, existingBatt: 0, invoiceTotal: null, pattern: 'balanced', hasSolar: null,
};

export const useKeys = (t: Tariff): UseKey[] => (t.mode === 'flat' ? ['flat'] : ['peak', 'shoulder', 'offpeak']);
const rateOf = (t: Tariff, k: UseKey) => t[k];

/** $ earned for one day's exports, honouring a two-stage feed-in. */
export function feedInCredit(t: Tariff, kWhPerDay: number) {
  if (!t.feedInTier) return (kWhPerDay * t.feedIn) / 100;
  const first = Math.min(kWhPerDay, t.feedInTier.firstKwh);
  return (first * t.feedIn + (kWhPerDay - first) * t.feedInTier.rate2) / 100;
}

export function billLines(b: Bill) {
  const lines = useKeys(b.tariff).map((k) => ({ key: k, kWh: b.use[k], rate: rateOf(b.tariff, k), cost: (b.use[k] * rateOf(b.tariff, k)) / 100 }));
  const energy = lines.reduce((a, l) => a + l.cost, 0);
  const supply = (b.days * b.tariff.supply) / 100;
  const credit = feedInCredit(b.tariff, b.exported / Math.max(1, b.days)) * b.days;
  const c = b.controlled && b.controlled.kWh > 0 ? { kWh: b.controlled.kWh, rate: b.controlled.rate, energy: (b.controlled.kWh * b.controlled.rate) / 100, supply: (b.days * b.controlled.supply) / 100 } : null;
  const controlled = c ? { ...c, cost: c.energy + c.supply } : null;
  return { lines, energy, supply, credit, controlled, total: energy + supply - credit + (controlled?.cost ?? 0), kWh: lines.reduce((a, l) => a + l.kWh, 0) };
}

export function billErrors(b: Bill): string[] {
  const e: string[] = [];
  const t = b.tariff;
  if (!(b.days >= 1 && b.days <= 400)) e.push('Billing period should be 1–400 days.');
  const keys = useKeys(t);
  if (keys.some((k) => !(t[k] > 0 && t[k] < 200))) e.push('Each usage rate should be between 0 and 200 c/kWh.');
  if (keys.some((k) => !(b.use[k] >= 0))) e.push('Usage can’t be negative.');
  if (keys.reduce((a, k) => a + b.use[k], 0) <= 0) e.push('Enter the kWh you bought in at least one time bracket.');
  if (t.mode === 'tou') keys.forEach((k) => { if (b.use[k] > 0 && !t.hours.includes(k as Period)) e.push(`You entered ${k} usage but no hours are marked ${k}.`); });
  if (!(t.supply >= 0 && t.supply < 500)) e.push('Daily supply charge should be 0–500 c/day.');
  if (b.hasSolar && !(t.feedIn >= 0 && t.feedIn < 100)) e.push('Feed-in rate should be 0–100 c/kWh.');
  if (b.controlled) {
    const c = b.controlled;
    if (!(c.kWh >= 0 && c.kWh <= 40 * Math.max(1, b.days))) e.push('Controlled load usage looks wrong for this billing period.');
    if (!(c.rate >= 0 && c.rate < 200)) e.push('The controlled load rate should be between 0 and 200 c/kWh.');
    if (!(c.supply >= 0 && c.supply < 500)) e.push('The controlled load supply charge should be 0–500 c/day.');
  }
  if (b.hasSolar == null) e.push('Let us know whether you have existing solar.');
  if (b.exported > 0 && b.existingPv <= 0) e.push('You entered solar exports — add your existing solar size.');
  if (b.exported / Math.max(1, b.days) > solarPerDay(b) * 1.05) e.push('Exports are higher than your solar could produce in this season — check the solar size or export figure.');
  if (!(b.existingPv >= 0 && b.existingPv <= MAX_PV_BATT)) e.push(`Existing solar should be 0–${MAX_PV_BATT} kW.`);
  return e;
}

export type Calibration = {
  loadScale: number[]; steps: Step[]; totals: Totals; settings: Settings;
  target: Record<UseKey, number>; model: Record<UseKey, number>; // kWh/day bought
  /** Brackets (or 'exports') that a smooth profile couldn't match, so the fit had to get peaky to honour the bill figures. */
  stretched: string[];
  /** Brackets (or 'exports') still off after that — only when the figures are physically impossible (e.g. exports above what the panels make). */
  unmatched: string[];
};

/** Rough daily output of the existing solar in the bill's season. */
export const solarPerDay = (b: Bill) => b.existingPv * SEASONS.find((s) => s.key === b.season)!.sun;
