import { DEFAULT_HOURS, MAX_PV_BATT, Period, SEASONS, SeasonKey, Tariff, Settings, Step, Totals } from './sim';

export type UseKey = Period | 'flat';
export type Bill = {
  days: number;
  season: SeasonKey;
  tariff: Tariff;
  use: Record<UseKey, number>; // kWh bought over the bill period
  exported: number; // kWh over the bill period
  existingPv: number;
  invoiceTotal: number | null; // $ from the bill, for a cross-check
  hasSolar?: boolean | null; // answered the 'Do you have existing solar?' question
  threePhase?: boolean | null; // answered the 3-phase question: null until answered, and plans saved before the question existed have none (single-phase)
  invoiceChoice?: 'replicated' | 'invoice';
  pattern?: Pattern; // single-rate only: when the household mostly uses power
  controlled?: Controlled | null; // a controlled load (usually hot water) on its own tariff, if the bill has one
  startDate?: string | null; // the billing period's first and last day (YYYY-MM-DD), which set `days` and `season`
  endDate?: string | null;
  solarFromBill?: 'found' | 'none' | null; // an uploaded bill showed solar exports, or showed none
  pvSizeEstimated?: boolean; // the visitor didn't know their solar size, so it was estimated from their exports
};

/** A figure the visitor hasn't entered yet. The form shows it blank and the checks ask for it. */
export const BLANK = NaN;
const given = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Days in a billing period, counting both the first and last day (as bills do). */
export function daysBetween(start: string, end: string): number | null {
  const a = Date.parse(`${start}T00:00:00Z`), b = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return Math.round((b - a) / 86_400_000) + 1;
}
/** The last day of a period that starts on `start` and runs `days` days. */
export function endFrom(start: string, days: number): string | null {
  const a = Date.parse(`${start}T00:00:00Z`);
  if (!Number.isFinite(a) || !(days >= 1)) return null;
  return new Date(a + (Math.round(days) - 1) * 86_400_000).toISOString().slice(0, 10);
}
/** The season a billing period mostly covers, from its middle day. */
export function seasonOfPeriod(start: string, days: number): SeasonKey | undefined {
  const a = Date.parse(`${start}T00:00:00Z`);
  if (!Number.isFinite(a)) return;
  const m = new Date(a + ((Math.max(1, days) - 1) / 2) * 86_400_000).getUTCMonth();
  return m === 11 || m <= 1 ? 'summer' : m <= 4 ? 'autumn' : m <= 7 ? 'winter' : 'spring';
}

/** Typical existing system sizes, offered as choices (kW of panels). */
export const SOLAR_SIZES = [3, 5, 6.6, 8, 10, 13.3];
/** The calculator models up to this much solar in total; anything bigger is talked through in the chat. */
export const SOLAR_CHAT_KW = 13.3;
/**
 * For a visitor who doesn't know their system size: the smallest standard size that could make the exports on their bill in that
 * season (beyond the largest standard size, rounded up to 0.1 kW). Null when there are no exports to go on.
 */
export function pvFromExports(b: Bill): number | null {
  const days = given(b.days) && b.days > 0 ? b.days : null;
  if (!days || !given(b.exported) || b.exported <= 0) return null;
  const sun = SEASONS.find((s) => s.key === b.season)!.sun;
  const least = b.exported / days / sun;
  return SOLAR_SIZES.find((kw) => kw >= least - 1e-9) ?? Math.min(MAX_PV_BATT, Math.ceil(least * 10) / 10);
}

/**
 * The bill with anything not entered set to 0 (brackets the bill doesn't use, exports with no solar), for the calculations and
 * for sending to the server. Only used once the checks below have passed.
 */
/** Typical retail solar feed-in rate (c/kWh), used when the bill has no solar so no rate was entered — new panels will still earn it. */
export const DEFAULT_FEED_IN = 3;

export function solidBill(b: Bill): Bill {
  const z = (v: number) => (given(v) ? v : 0);
  return {
    ...b,
    days: given(b.days) ? b.days : 91,
    exported: z(b.exported), existingPv: z(b.existingPv),
    use: { flat: z(b.use.flat), peak: z(b.use.peak), shoulder: z(b.use.shoulder), offpeak: z(b.use.offpeak) },
    tariff: { ...b.tariff, flat: z(b.tariff.flat), peak: z(b.tariff.peak), shoulder: z(b.tariff.shoulder), offpeak: z(b.tariff.offpeak), feedIn: given(b.tariff.feedIn) && (b.tariff.feedIn > 0 || z(b.existingPv) > 0) ? b.tariff.feedIn : DEFAULT_FEED_IN, supply: z(b.tariff.supply) },
  };
}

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
  tariff: { mode: 'tou', flat: 33, peak: 45, shoulder: 30, offpeak: 22, hours: DEFAULT_HOURS, feedIn: 3, supply: 133 },
  use: { flat: 1800, peak: 640, shoulder: 760, offpeak: 420 },
  exported: 0, existingPv: 0, invoiceTotal: null, pattern: 'balanced', hasSolar: null,
};

/** Where every visitor starts: no figures filled in (so none of ours can slip through), the standard Energex time-of-use hours. */
export const START_BILL: Bill = {
  days: BLANK, season: 'spring',
  tariff: { mode: 'tou', flat: BLANK, peak: BLANK, shoulder: BLANK, offpeak: BLANK, hours: DEFAULT_HOURS, feedIn: BLANK, supply: BLANK },
  use: { flat: BLANK, peak: BLANK, shoulder: BLANK, offpeak: BLANK },
  exported: BLANK, existingPv: BLANK, invoiceTotal: null, pattern: 'balanced', hasSolar: null, threePhase: null,
  startDate: null, endDate: null, solarFromBill: null, pvSizeEstimated: false,
};

export const useKeys = (t: Tariff): UseKey[] =>
  t.mode === 'flat' ? ['flat'] : (['peak', 'shoulder', 'offpeak'] as const).filter((period) => t.hours.includes(period));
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
  // no solar (or no feed-in entered yet): no credit, rather than a blank rate making the whole total unknown
  const credit = given(b.exported) && b.exported > 0 && given(b.tariff.feedIn) ? feedInCredit(b.tariff, b.exported / Math.max(1, b.days)) * b.days : 0;
  const c = b.controlled && b.controlled.kWh > 0 ? { kWh: b.controlled.kWh, rate: b.controlled.rate, energy: (b.controlled.kWh * b.controlled.rate) / 100, supply: (b.days * b.controlled.supply) / 100 } : null;
  const controlled = c ? { ...c, cost: c.energy + c.supply } : null;
  return { lines, energy, supply, credit, controlled, total: energy + supply - credit + (controlled?.cost ?? 0), kWh: lines.reduce((a, l) => a + l.kWh, 0) };
}

/** The parts of the bill form, in the order a visitor fills them in. */
export type BillSection = 'solar' | 'period' | 'usage' | 'controlled' | 'system';
export const BILL_SECTIONS: BillSection[] = ['solar', 'period', 'usage', 'controlled', 'system'];

/** What still needs fixing, by part of the form. */
export function billErrorsBy(b: Bill): Record<BillSection, string[]> {
  const out: Record<BillSection, string[]> = { solar: [], period: [], usage: [], controlled: [], system: [] };
  const t = b.tariff;
  if (b.hasSolar == null) out.solar.push(b.solarFromBill === 'none' ? 'Let us know whether you have solar panels (your bill shows no solar exports).' : 'Let us know whether you have solar panels.');
  if (b.threePhase === null) out.solar.push('Let us know whether your home has 3-phase power.');

  if (!given(b.days)) out.period.push('Enter the dates your bill covers.');
  else if (!(b.days >= 1 && b.days <= 400)) out.period.push('Billing period should be 1–400 days.');
  if (!given(t.supply)) out.usage.push('Enter the daily supply charge.');
  else if (!(t.supply > 0 && t.supply < 500)) out.usage.push('Daily supply charge should be between 0 and 500 c/day.');

  const keys = useKeys(t);
  if (keys.some((k) => !given(t[k]))) out.usage.push('Enter the price for each time bracket.');
  else if (keys.some((k) => !(t[k] > 0 && t[k] < 200))) out.usage.push('Each usage rate should be between 0 and 200 c/kWh.');
  if (keys.some((k) => !given(b.use[k]))) out.usage.push('Enter the kWh for each time bracket (0 if your bill shows none).');
  else if (keys.some((k) => !(b.use[k] >= 0))) out.usage.push('Usage can’t be negative.');
  else if (keys.reduce((a, k) => a + b.use[k], 0) <= 0) out.usage.push('Enter the kWh you bought in at least one time bracket.');
  if (t.mode === 'tou') keys.forEach((k) => { if (b.use[k] > 0 && !t.hours.includes(k as Period)) out.usage.push(`You entered ${k} usage but no hours are marked ${k}.`); });

  if (b.controlled) {
    const c = b.controlled;
    const d = given(b.days) ? b.days : 1;
    if (![c.kWh, c.rate, c.supply].every(given)) out.controlled.push('Enter the controlled load usage, price and supply charge (or choose “No controlled load”).');
    else {
      if (!(c.kWh >= 0 && c.kWh <= 40 * Math.max(1, d))) out.controlled.push('Controlled load usage looks wrong for this billing period.');
      if (!(c.rate >= 0 && c.rate < 200)) out.controlled.push('The controlled load rate should be between 0 and 200 c/kWh.');
      if (!(c.supply >= 0 && c.supply < 500)) out.controlled.push('The controlled load supply charge should be 0–500 c/day.');
    }
  }

  if (b.hasSolar) {
    if (!given(t.feedIn)) out.system.push('Enter your feed-in rate.');
    else if (!(t.feedIn >= 0 && t.feedIn < 100)) out.system.push('Feed-in rate should be 0–100 c/kWh.');
    if (!given(b.exported)) out.system.push('Enter the solar you exported (0 if your bill shows none).');
    if (!given(b.existingPv) || b.existingPv <= 0) out.system.push('Choose the size of your solar system.');
    else if (!(b.existingPv <= MAX_PV_BATT)) out.system.push(`Existing solar should be 0–${MAX_PV_BATT} kW.`);
    else if (given(b.exported) && given(b.days) && b.exported / Math.max(1, b.days) > solarPerDay(b) * 1.05) out.system.push('Exports are higher than your solar could produce in this season — check the solar size or export figure.');
  } else if (b.hasSolar === false) {
    if (given(b.exported) && b.exported > 0) out.system.push('You entered solar exports — tell us you have solar and add its size.');
  }
  return out;
}

export function billErrors(b: Bill): string[] {
  const by = billErrorsBy(b);
  return BILL_SECTIONS.flatMap((k) => by[k]);
}

export type Calibration = {
  /** 24 hourly scale values retained for older saved plans and integrations. */
  loadScale: number[];
  /** The calibrated household demand, sampled as average kW in each of 480 three-minute intervals. */
  loadProfileKw: number[];
  steps: Step[]; totals: Totals; settings: Settings;
  target: Record<UseKey, number>; model: Record<UseKey, number>; // grid imports in kWh/day by bill bracket
  exportTarget: number; exportModel: number; // kWh/day; exports are checked against the seasonal solar model, not forced by distorting household use
  unmatched: string[]; // bill import brackets or export totals the bounded profile could not reproduce
  modelNotes: string[]; // limits that cannot be resolved from a bill-period total
};

/** Rough daily output of the existing solar in the bill's season. */
export const solarPerDay = (b: Bill) => b.existingPv * SEASONS.find((s) => s.key === b.season)!.sun;
