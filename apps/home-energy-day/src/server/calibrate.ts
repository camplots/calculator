import { Bill, Calibration, UseKey, patternShape, tariffOf, useKeys } from '../lib/bill';
import { DT, SEASONS, STEPS, Settings, Step, loadAt, simulate, totalsUpTo } from './sim';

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
    steps.forEach((s) => { const h = Math.floor(s.hour); buy[h] += s.gridHome * DT; exp[h] += s.exportKw * DT; load[h] += s.load * DT; pv[h] += s.solarMade * DT; });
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

