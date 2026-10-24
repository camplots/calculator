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
function patternShape(p: Pattern, h: number) {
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

/** Fit tuning (exported so it can be tested). The first fit stays smooth (multipliers kept within min–max, blended with their
 *  neighbours, pulled back towards a reference shape). If that can't land on the bill figures, a second pass relaxes the limits
 *  (hardMin–hardMax) so the figures are still matched exactly. */
export const CAL_TUNING = { min: 0.25, max: 6, blend: 0.3, prior: 0.15, hardMin: 0.02, hardMax: 60 };
type Clamp = (v: number) => number;
const clampSmooth: Clamp = (v) => Math.min(CAL_TUNING.max, Math.max(CAL_TUNING.min, v));
const clampHard: Clamp = (v) => Math.min(CAL_TUNING.hardMax, Math.max(CAL_TUNING.hardMin, v));
/** Circular neighbour blend, so the fitted load curve can't spike in a single hour. */
const blend = (sc: number[], w: number) => sc.map((v, h) => (1 - w) * v + (w / 2) * (sc[(h + 23) % 24] + sc[(h + 1) % 24]));
const FIT_ITERATIONS = 120, SMOOTH_UNTIL = 90, POLISH_ITERATIONS = 300, TOLERANCE = 0.02; // TOLERANCE in kWh/day

/** Build the typical daily load (the "energy profile") from the figures entered from the bill: the kWh bought in each time bracket
 *  AND the solar exported — whatever existing solar makes but isn't exported is used at home as it's produced.
 *  The profile always lands on the entered figures. It's kept smooth wherever the figures allow; where they only fit with a peaky
 *  afternoon or evening (usually a sign of an unusual figure or bracket hours), `stretched` says which brackets. */
export function calibrate(b: Bill): Calibration {
  const t = tariffOf(b); // with the controlled load (if any) on its own tariff: the profile is of the home's own use, so it adds no load, only its cost
  const keys = useKeys(t);
  const keyAt = (h: number): UseKey => (t.mode === 'flat' ? 'flat' : t.hours[h % 24]);
  const target = { flat: 0, peak: 0, shoulder: 0, offpeak: 0 } as Record<UseKey, number>;
  keys.forEach((k) => { target[k] = b.use[k] / b.days; });
  const expTarget = b.existingPv > 0 ? b.exported / b.days : 0;
  const sun = SEASONS.find((s) => s.key === b.season)!.sun;
  const base: Settings = { existingPv: b.existingPv, newPv: 0, cap: 0, gridCharge: false, inverter: 5, sunHours: sun, season: b.season, tariff: t };
  const flat = t.mode === 'flat';
  const scale = Array.from({ length: 24 }, (_, h) => (flat ? patternShape(b.pattern ?? 'balanced', h) / loadAt(h + 0.5) : 1));
  const hourly = (steps: Step[]) => {
    const buy = Array(24).fill(0) as number[], exp = Array(24).fill(0) as number[], load = Array(24).fill(0) as number[], pv = Array(24).fill(0) as number[];
    steps.forEach((s) => { const h = Math.floor(s.hour); buy[h] += s.gridHome * DT; exp[h] += s.exportKw * DT; load[h] += s.load * DT; pv[h] += s.pv * DT; });
    return { buy, exp, load, pv };
  };
  const measure = (steps: Step[]) => {
    const m = { flat: 0, peak: 0, shoulder: 0, offpeak: 0 } as Record<UseKey, number>;
    steps.forEach((s) => { m[keyAt(Math.floor(s.hour))] += s.gridHome * DT; });
    return m;
  };
  let steps = simulate({ ...base, loadScale: scale });

  // exports: raise/lower use in the hours the panels are producing so exported solar matches the bill
  const exportsStep = (hr: ReturnType<typeof hourly>, clamp: Clamp) => {
    const mE = hr.exp.reduce((a, v) => a + v, 0);
    const delta = mE - expTarget;
    if (Math.abs(delta) <= 0.005) return;
    const pv2 = hr.pv.reduce((a, v) => a + v * v, 0);
    for (let h = 0; h < 24; h++) {
      if (hr.pv[h] <= 0.01) continue;
      const share = delta > 0 && mE > 0.01 ? hr.exp[h] / mE : (hr.pv[h] * hr.pv[h]) / pv2;
      if (share <= 0) continue;
      const want = Math.max(0.02, hr.load[h] + delta * share);
      scale[h] = clamp(scale[h] * (want / Math.max(0.01, hr.load[h])));
    }
  };
  // A home that already exports solar in the day is, by definition, buying its power when the panels aren't producing. So, to be
  // conservative, any extra use needed to reach the kWh bought in a bracket goes in the hours the existing panels are NOT making
  // real power (wherever the bracket has such hours): the new battery has to carry what's bought, and new panels get no daytime
  // purchases to "save". A bracket made up only of producing hours (e.g. 11am-4pm) can't be moved, so it stays where it is.
  const conserve = b.existingPv > 0 && expTarget > 0.05;
  // purchases: reshape each bracket's hours so the kWh bought match the bill.
  // Adding use is spread across the bracket's dark hours (favouring hours with less sun, where extra use is actually bought);
  // removing use comes out of the hours that currently buy.
  const purchasesStep = (hr: ReturnType<typeof hourly>, clamp: Clamp) => {
    const m = measure(steps);
    const peakPv = Math.max(...hr.pv, 0);
    const producing = (h: number) => conserve && hr.pv[h] > 0.15 * peakPv; // hours when the existing panels are making real power (not the first and last light)
    keys.forEach((k) => {
      const hrs = Array.from({ length: 24 }, (_, h) => h).filter((h) => keyAt(h) === k);
      const dark = hrs.filter((h) => !producing(h));
      const buying = hrs.filter((h) => hr.buy[h] > 0.001);
      if (target[k] <= 0) { buying.forEach((h) => { scale[h] = clamp(scale[h] * 0.5); }); return; }
      const gap = target[k] - m[k];
      const use = gap > 0 || !buying.length ? (dark.length ? dark : hrs) : buying;
      // single rate: scale evenly so the chosen usage pattern keeps its shape
      const wt = (h: number) => (flat ? hr.load[h] : gap > 0 ? hr.load[h] / (1 + hr.pv[h]) : (buying.length ? hr.buy[h] : hr.load[h]));
      const pool = use.reduce((a, h) => a + wt(h), 0) || 1;
      use.forEach((h) => {
        const w = wt(h) / pool;
        const want = Math.max(0.02, hr.load[h] + gap * w);
        scale[h] = clamp(scale[h] * (want / Math.max(0.01, hr.load[h])));
      });
    });
  };

  // settle a smooth daytime-use shape that matches the bill's exports, then use it as the reference shape
  if (b.existingPv > 0) {
    for (let it = 0; it < 30; it++) {
      exportsStep(hourly(steps), clampSmooth);
      blend(scale, CAL_TUNING.blend).forEach((v, h) => { scale[h] = clampSmooth(v); });
      steps = simulate({ ...base, loadScale: scale });
    }
  }
  const ref = [...scale];
  for (let it = 0; it < FIT_ITERATIONS; it++) {
    const hr = hourly(steps);
    if (b.existingPv > 0) exportsStep(hr, clampSmooth);
    purchasesStep(hr, clampSmooth);
    // smooth (the last passes are un-smoothed so the totals still land on the bill)
    if (it < SMOOTH_UNTIL) {
      blend(scale, CAL_TUNING.blend).forEach((v, h) => { scale[h] = clampSmooth(v); });
      // gentle pull back towards the reference shape, so night and evening use doesn't collapse to nothing
      if (CAL_TUNING.prior > 0) scale.forEach((v, h) => { scale[h] = clampSmooth((1 - CAL_TUNING.prior) * v + CAL_TUNING.prior * ref[h]); });
    }
    steps = simulate({ ...base, loadScale: scale });
  }

  // The bill figures are the truth. If a smooth profile couldn't land on them, keep going with relaxed limits until it does.
  const off = (): string[] => {
    const m = measure(steps);
    const out: string[] = keys.filter((k) => Math.abs(target[k] - m[k]) > TOLERANCE);
    if (b.existingPv > 0 && Math.abs(hourly(steps).exp.reduce((a, v) => a + v, 0) - expTarget) > TOLERANCE) out.push('exports');
    return out;
  };
  const stretched = off();
  let unmatched = stretched;
  if (stretched.length) {
    for (let it = 0; it < POLISH_ITERATIONS && unmatched.length; it++) {
      const hr = hourly(steps);
      if (b.existingPv > 0) exportsStep(hr, clampHard);
      purchasesStep(hr, clampHard);
      steps = simulate({ ...base, loadScale: scale });
      unmatched = off();
    }
  }
  const settings = { ...base, loadScale: [...scale] };
  return { loadScale: [...scale], steps, settings, totals: totalsUpTo(steps, STEPS - 1, t), target, model: measure(steps), stretched, unmatched };
}

/** Rough daily output of the existing solar in the bill's season. */
export const solarPerDay = (b: Bill) => b.existingPv * SEASONS.find((s) => s.key === b.season)!.sun;
