import { BATT_EFF, maxPv, SUN_HOURS, SEASONS, Settings, Step, Tariff, Period, simulate, runDay, settledStart, totalsUpTo, DT, netCost, chargeRate, windowLabel, hourLabel, windowOf, withTimer } from './sim';
import { Prices, Home, Year, Config, Option, PickKey, Pick, GoalKey, GOAL_ORDER, GOAL_LABELS, SystemProfile, CandidateProfileEvaluation, EvaluatedSystem, ProfileDayResult, MIN_NEW_PV, BATTERY_SIZES, THREE_PHASE_CAP, inverterFor, panelKw, fmtKw, WARRANTY_HEALTH, INDEPENDENCE_TARGET, solarSuppliedSharePercent } from '../lib/types';
export type { Prices, Home, Year, Config, Option, PickKey, Pick };
export { MIN_NEW_PV, BATTERY_SIZES, THREE_PHASE_CAP, inverterFor, panelKw, fmtKw, WARRANTY_HEALTH };

/**
 * Solar is priced per kW by system size, the whole system at one rate: $900/kW up to 8 kW, $860/kW from 8.1 to 10.5 kW,
 * $825/kW above 10.5 kW. `prices.solarPerKw` is the base (up to 8 kW) rate; the bigger tiers keep the same proportions.
 */
export const solarRate = (prices: Prices, kw: number) =>
  prices.solarPerKw * (kw > 10.5 + 1e-6 ? 825 / 900 : kw > 8 + 1e-6 ? 860 / 900 : 1);
export const DEFAULT_PRICES: Prices = { solarPerKw: 900, battPerKwh: 10200 / 9, escalation: 3, usageGrowth: 2, panelW: 475 };

const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** New-solar sizes in whole panels, from MIN_NEW_PV up. Existing + new can't exceed 13.3 kW without a battery, or 15 kW with one. */
export function pvSizes(existingPv: number, p: Prices, hasBattery: boolean): number[] {
  const pk = panelKw(p);
  const out: number[] = [];
  // solar on its own (no battery) starts 4 panels above the minimum system
  for (let n = Math.ceil(MIN_NEW_PV / pk - 1e-9) + (hasBattery ? 0 : 4); n <= Math.floor((maxPv(hasBattery) - existingPv) / pk + 1e-9); n++) out.push(r3(n * pk));
  return out;
}
/** Next size down / up from a battery size (0 = no battery). */
export function neighbourCaps(cap: number) {
  const sizes = [0, ...BATTERY_SIZES];
  return { lower: [...sizes].reverse().find((c) => c < cap - 1e-6), higher: sizes.find((c) => c > cap + 1e-6) };
}
const CYCLE_FADE = 0.03 / 365; // 30% capacity loss in 10 years at 1 equivalent full cycle/day
const PANEL_WEAR = 0.995; // panels lose ~0.5%/yr

/** Remaining capacity after equivalent full-cycle throughput. Half a cycle/day gives 15% loss over 10 years; the 70% warranty floor still applies. */
export function batteryHealth(cyclesYr: number, years: number) {
  return Math.max(WARRANTY_HEALTH, 1 - years * cyclesYr * CYCLE_FADE);
}


/** Each season is one average day (the season's average solar, spread across the day by that season's shape).
 *  The day is run until the battery's overnight level settles, so it starts where the previous day ended. */
/** `seasonal` false is an optional average-day mode for explicit callers; production recommendations use all four seasons. */
export function annual(s: Settings, seasonal = true, onDay?: (steps: Step[], day: Settings) => void): Year {
  const modelTariff = s.tariff;
  const modelSettings = s;
  const y: Year = { cost: 0, selfPct: 0, gridChargeKwh: 0, gridChargeCost: 0, peakKwh: 0, fillSeasons: 0, winterSelfPct: 0, battKwh: 0 };
  const anchorSun = s.season ? SEASONS.find((x) => x.key === s.season)!.sun : SUN_HOURS;
  const solarMultiplier = s.sunHours === undefined ? 1 : s.sunHours / anchorSun;
  const days: { sun: number; key?: (typeof SEASONS)[number]['key'] }[] = seasonal
    ? SEASONS.map((x) => ({ key: x.key, sun: x.sun * solarMultiplier }))
    : [{ sun: (s.sunHours ?? SUN_HOURS) }];
  const w = 1 / days.length;
  for (const season of days) {
    const day = { ...modelSettings, sunHours: season.sun, season: season.key };
    // Settle the overnight battery level for this season so results don't depend on an arbitrary starting charge.
    const steps: Step[] = runDay(day, settledStart((c) => runDay(day, c), s.cap));
    onDay?.(steps, day); // lets the breakdown reuse these exact days instead of running them again
    const t = totalsUpTo(steps, steps.length - 1, modelTariff);
    const self = solarSuppliedSharePercent(t) / 100;
    y.cost += netCost(t) * 365 * w;
    y.selfPct += self * 100 * w;
    y.gridChargeKwh += t.chargeGrid * w;
    y.gridChargeCost += t.gridChargeCost * 365 * w;
    y.peakKwh += t.byPeriod.peak * w;
    y.battKwh += (t.battSun + t.battOld + t.battGrid) * w;
    if (s.cap > 0 && t.maxSoc >= s.cap * 0.97) y.fillSeasons += seasonal ? 1 : SEASONS.length; // the battery fills completely on this average day
    if (!seasonal || season.key === 'winter') y.winterSelfPct = self * 100;
  }
  return y;
}

/** Today's bill: the year-one figures, and the same four seasonal days averaged into a line-by-line breakdown. */
type Baselines = { y1: Year; profile: ProfileDayResult };

const baseSettings = (h: Home, tariff: Tariff, threePhase = false): Settings =>
  ({ existingPv: h.existingPv, newPv: 0, cap: 0, gridCharge: false, inverter: 5, exportLimit: threePhase ? 15 : 5, threePhase, loadScale: h.loadScale, loadProfileKw: h.loadProfileKw, sunHours: h.sunHours, season: h.season, tariff });

/** Year-10 household: usage has grown, panels have worn, and batteries have faded. */
function year10(h: Home, prices: Prices, s: Settings, newCapHealth: number): Settings {
  const g = Math.pow(1 + prices.usageGrowth / 100, 9);
  const wear = Math.pow(PANEL_WEAR, 9);
  return {
    ...s, loadScale: h.loadScale.map((x) => x * g), loadProfileKw: h.loadProfileKw?.map((x) => x * g), existingPv: s.existingPv * wear, newPv: s.newPv * wear,
    cap: s.cap * newCapHealth,
  };
}

export function baselines(h: Home, tariff = h.tariff, threePhase = false, seasonal = true): Baselines {
  // today's arrangement: any controlled load stays on its own tariff, so that moving it to a timer counts as part of the saving
  // Keep the existing system's export limit aligned with the home's phase configuration.
  const b = baseSettings(h, withTimer(tariff, false), threePhase);
  const days: ProfileDayResult[] = [];
  const y1 = annual(b, seasonal, (steps, day) => days.push(profileOf(steps, day)));
  return { y1, profile: averageDays(days) };
}

/** The current-system reference bill, averaged across all four seasons, anchors every year-one and year-ten savings comparison. */
export function projectionBaselines(h: Home, _prices: Prices, tariff = h.tariff, threePhase = false): Baselines {
  return baselines(h, tariff, threePhase, true);
}

/**
 * Installed battery price after rebates sits on one straight line through two points: $10,200 at 9 kWh and $25,000 at 48 kWh
 * (about $379.49 for every extra kWh; the smallest battery offered is 9.6 kWh). Any capacity reads its price straight off that line, at full resolution — the line
 * continues the same way below 9 kWh and above 48 kWh. `prices.battPerKwh` is the per-kWh rate at 9 kWh; a real battery quote
 * scales the whole line proportionally.
 */
export const BATT_SCALE_MIN_KWH = 9;
export const BATT_SCALE_MAX_KWH = 48;
export const BATT_PRICE_MIN = 10200;
export const BATT_PRICE_MAX = 25000;
export const BATT_RATE_MIN = BATT_PRICE_MIN / BATT_SCALE_MIN_KWH;
const BATT_SLOPE = (BATT_PRICE_MAX - BATT_PRICE_MIN) / (BATT_SCALE_MAX_KWH - BATT_SCALE_MIN_KWH);
/** Total price on the line for a battery of this size, before any quote scaling. */
export const battLinePrice = (kWh: number) => (kWh <= 0 ? 0 : BATT_PRICE_MIN + (kWh - BATT_SCALE_MIN_KWH) * BATT_SLOPE);
export const battDiscount = (kWh: number) => (kWh <= 0 ? 1 : battLinePrice(kWh) / (kWh * BATT_RATE_MIN));
/** Per-kWh rate at a given battery size for the chosen 9 kWh anchor. */
export const battRate = (prices: Prices, kWh: number) => prices.battPerKwh * battDiscount(kWh);
/** Installed cost after rebates: solar plus battery. The battery price includes its inverter, whatever its size. */
export function costOf(h: Home, prices: Prices, c: Config) {
  return Math.round((c.newPv * solarRate(prices, c.newPv) + c.cap * prices.battPerKwh * battDiscount(c.cap)) / 20) * 20;
}

function paybackFrom(years: number[], upfront: number) {
  let cum = 0;
  for (let i = 0; i < years.length; i++) {
    if (years[i] > 0 && cum + years[i] >= upfront) return i + (upfront - cum) / years[i];
    cum += years[i];
  }
  const last = years[years.length - 1];
  return last > 0 ? Math.min(99, years.length + (upfront - cum) / last) : 99;
}

/** Ten-year projection: usage growth, price rises, panel wear and cycle-dependent battery fade. */
export function project(h: Home, prices: Prices, base: Baselines, s: Settings, r1: Year, upfront: number, seasonal = true, onDay10?: (steps: Step[], day: Settings) => void): Option {
  const cyclesYr = s.cap > 0 ? (r1.battKwh * 365) / s.cap : 0;
  const health10 = s.cap > 0 ? batteryHealth(cyclesYr, 10) : 1;
  const r10 = annual(year10(h, prices, s, batteryHealth(cyclesYr, 9)), seasonal, onDay10);
  const s1 = base.y1.cost - r1.cost;
  // Year-10 system savings stay anchored to the bill today; the future no-upgrade bill is not a system-comparison baseline.
  // Escalation is applied below to the savings cash flow, not to a projected year-10 bill.
  const s10 = upfront === 0 && s1 === 0 ? 0 : base.y1.cost - r10.cost;
  const years = Array.from({ length: 10 }, (_, y) => (s1 + ((s10 - s1) * y) / 9) * Math.pow(1 + prices.escalation / 100, y));
  const accumulatedSavings10 = years.reduce((a, b) => a + b, 0);
  const tenYear = accumulatedSavings10 - upfront;
  return {
    ...r1, newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase, panelKw: panelKw(prices), upfront,
    selfPct: Math.min(r1.selfPct, r10.selfPct), yearlySaving: s1, saving10: s10, cost10: r10.cost, years, tenYear, payback: paybackFrom(years, upfront),
    roi: upfront > 0 ? (tenYear / upfront) * 100 : 0, cyclesYr, health10,
  };
}

/** A three-minute simulation of one candidate, with explicit solar basis and source-resolved household flows. */
function profileDayResult(s: Settings): ProfileDayResult {
  return profileOf(simulate({ ...s, coarse: false, tariff: s.tariff }), s);
}
/** The figures behind one simulated day. */
function profileOf(steps: Step[], s: Settings): ProfileDayResult {
  const tariff = s.tariff;
  const t = totalsUpTo(steps, steps.length - 1, tariff);
  const arrayKw = s.existingPv + s.newPv;
  const seasonLabel = s.season ? SEASONS.find((season) => season.key === s.season)?.label ?? s.season : 'Annual average';
  return {
    stepCount: steps.length, loadKwh: t.load, pvKwh: t.pv,
    solarPotentialKwh: t.pv + t.curtailed + t.clipped,
    solarDirectKwh: t.sunHome, solarToBatteryKwh: t.chargeSun,
    batterySolarToHomeKwh: t.battSun, batteryCarryToHomeKwh: t.battOld, batteryCarrySolarKwh: t.battOldSun,
    batteryGridToHomeKwh: t.battGrid, gridHomeKwh: t.gridHome,
    batteryGridKwh: t.chargeGrid, exportKwh: t.exportE, clippedKwh: t.clipped, curtailedKwh: t.curtailed,
    arrayKw, sunHoursPerKwDay: s.sunHours ?? SUN_HOURS, seasonLabel,
    dailyCost: netCost(t), tariffMode: tariff.mode,
    importByPeriod: {
      peak: { kwh: t.byPeriod.peak, cost: t.byPeriodCost.peak },
      shoulder: { kwh: t.byPeriod.shoulder, cost: t.byPeriodCost.shoulder },
      offpeak: { kwh: t.byPeriod.offpeak, cost: t.byPeriodCost.offpeak },
    },
    mainMeterImports: { kwh: t.gridHome + t.chargeGrid, cost: t.importCost },
    exportCredit: t.exportCredit, supplyCost: t.supplyCost, controlledLoadCost: t.clCost,
    selfPct: solarSuppliedSharePercent(t),
  };
}

/**
 * The annual-average breakdown: the four seasonal days averaged. These are the very days `annual()` ran for the card's headline
 * numbers, so the figures reconcile with them. (One day at the 4.2 kWh/kW/day average would give a different answer,
 * because batteries fill and solar spills non-linearly.)
 */
function averageDays(days: ProfileDayResult[]): ProfileDayResult {
  const n = days.length;
  const mean = (pick: (r: ProfileDayResult) => number) => days.reduce((sum, r) => sum + pick(r), 0) / n;
  const period = (p: Period) => ({ kwh: mean((r) => r.importByPeriod[p].kwh), cost: mean((r) => r.importByPeriod[p].cost) });
  const first = days[0];
  return {
    stepCount: first.stepCount, loadKwh: mean((r) => r.loadKwh), pvKwh: mean((r) => r.pvKwh),
    solarPotentialKwh: mean((r) => r.solarPotentialKwh), solarDirectKwh: mean((r) => r.solarDirectKwh), solarToBatteryKwh: mean((r) => r.solarToBatteryKwh),
    batterySolarToHomeKwh: mean((r) => r.batterySolarToHomeKwh), batteryCarryToHomeKwh: mean((r) => r.batteryCarryToHomeKwh), batteryCarrySolarKwh: mean((r) => r.batteryCarrySolarKwh),
    batteryGridToHomeKwh: mean((r) => r.batteryGridToHomeKwh), gridHomeKwh: mean((r) => r.gridHomeKwh),
    batteryGridKwh: mean((r) => r.batteryGridKwh), exportKwh: mean((r) => r.exportKwh), clippedKwh: mean((r) => r.clippedKwh), curtailedKwh: mean((r) => r.curtailedKwh),
    arrayKw: first.arrayKw, sunHoursPerKwDay: mean((r) => r.sunHoursPerKwDay), seasonLabel: 'Annual average',
    dailyCost: mean((r) => r.dailyCost), tariffMode: first.tariffMode,
    importByPeriod: { peak: period('peak'), shoulder: period('shoulder'), offpeak: period('offpeak') },
    mainMeterImports: { kwh: mean((r) => r.mainMeterImports.kwh), cost: mean((r) => r.mainMeterImports.cost) },
    exportCredit: mean((r) => r.exportCredit), supplyCost: mean((r) => r.supplyCost), controlledLoadCost: mean((r) => r.controlledLoadCost),
    selfPct: mean((r) => r.selfPct),
  };
}

/** Full evaluation of one specific system (used for the comparison report). */
/** `baseTariff`: the plan the savings are measured against (default: the same plan). Pass today's plan when the system runs on a
 *  different one, so the saving includes the switch. */
export function evaluate(h: Home, prices: Prices, c: Config, tariff: Tariff, baseTariff: Tariff = tariff) {
  // Keep year-one and ten-year savings on the same four-season basis for every evaluated system.
  const base = projectionBaselines(h, prices, baseTariff, c.threePhase);
  const s: Settings = { ...baseSettings(h, tariff), ...c };
  return { o: project(h, prices, base, s, annual(s, true), costOf(h, prices, c), true), baseline: base.y1 };
}

/** What moving the controlled load to a daytime timer is worth with one particular system: the same system with the timer on, less with it off ($ a year, and over ten years). */
export function timerValue(h: Home, prices: Prices, c: Config, tariff: Tariff) {
  const off = evaluate(h, prices, c, withTimer(tariff, false)).o;
  const on = evaluate(h, prices, c, withTimer(tariff, true)).o;
  return { yearly: on.yearlySaving - off.yearlySaving, ten: on.tenYear - off.tenYear };
}

const sameSystem = (a: Option, b: Option) => Math.abs(a.newPv - b.newPv) < 1e-6 && Math.abs(a.cap - b.cap) < 1e-6 && a.inverter === b.inverter && a.gridCharge === b.gridCharge;
// Each category ranks every tested system on its own measure, compared exactly. There are no tolerance bands and no tie-break rules:
// the scores are continuous, so two different systems should never score the same. `bySize` is only there so a sort is deterministic
// if two scores ever were identical. For overall, break even and ROI the tests check that no winner relies on it.
const bySize = (a: Option, b: Option) =>
  a.upfront - b.upfront || a.cap - b.cap || a.newPv - b.newPv
  || Number(a.gridCharge) - Number(b.gridCharge) || a.inverter - b.inverter;
/** Best overall: the highest 10-year gain, being bill savings over 10 years less the cost today. */
const byOverall = (a: Option, b: Option) => b.tenYear - a.tenYear || bySize(a, b);
/** Fastest break even: the shortest time to earn back the cost today. */
const byPayback = (a: Option, b: Option) => a.payback - b.payback || bySize(a, b);
/** Strongest ROI: 10-year savings against the cost today. */
const byRoi = (a: Option, b: Option) => b.roi - a.roi || bySize(a, b);
/**
 * Most energy independent: the cheapest system that gets close to 100% (INDEPENDENCE_TARGET or more).
 * If no system gets that far, the one that supplies the most. Where the solar is the limit, a bigger battery adds nothing and several
 * systems supply exactly the same share: the cheapest of those is the one that does the job for the least money.
 */
const byIndependence = (a: Option, b: Option) => {
  const aReaches = a.selfPct >= INDEPENDENCE_TARGET, bReaches = b.selfPct >= INDEPENDENCE_TARGET;
  if (aReaches !== bReaches) return aReaches ? -1 : 1;
  if (aReaches) return a.upfront - b.upfront || bySize(a, b);
  return b.selfPct - a.selfPct || bySize(a, b);
};
/** How each category ranks two systems: a negative number means `a` is the better one. */
export const GOAL_COMPARE: Record<GoalKey, (a: Option, b: Option) => number> = {
  overall: byOverall, payback: byPayback, roi: byRoi, independence: byIndependence,
};
const winner = (pool: Option[], better: (a: Option, b: Option) => number) => [...pool].sort(better)[0];
/** Plain-language reason shown under each category's system. */
const goalBlurb = (key: GoalKey, o: Option) => {
  if (key === 'overall') return o.tenYear > 0 ? 'The biggest gain over 10 years: bill savings minus what the system costs today.' : 'Loses the least over 10 years. Bill savings don’t fully cover the system cost in that time.';
  if (key === 'payback') return o.payback < 10 ? 'Earns back what you spend today sooner than any other system tested.' : 'Closest to earning its cost back of all the systems tested, but it takes more than 10 years.';
  if (key === 'roi') return o.tenYear > 0 ? 'The most back over 10 years for every dollar spent today.' : 'Loses the least for every dollar spent today. It doesn’t earn its cost back within 10 years.';
  return o.selfPct >= INDEPENDENCE_TARGET
    ? 'The lowest-cost system that supplies close to all of your household use from solar and battery.'
    : 'No system tested gets close to 100%. This one supplies the most of your household use from solar and battery.';
};

export function optimise(h: Home, prices: Prices, gridCharge: boolean, threePhase = false) {
  // the 5 kW export limit applies to single-phase homes; 3-phase homes can export more
  const base = { ...baseSettings(h, h.tariff), exportLimit: threePhase ? 15 : 5, threePhase };
  // Evaluate every candidate against the same four-season baseline used across its full 10-year projection.
  const bl = baselines(h, h.tariff, threePhase, true);
  const night = nightUse(h);
  // every battery size is tried, with no required margin over the home's evening and night use: a bigger battery is only picked
  // where it earns its place, through bigger savings or more energy independence
  const caps = [0, ...BATTERY_SIZES];
  // solar comes in whole panels; going over 13.3 kW in total (up to 15 kW) needs a battery in the system
  // a battery can't be installed without solar: with no existing solar, every battery comes with at least the minimum new system
  const pvNoBatt = [0, ...pvSizes(h.existingPv, prices, false)];
  const pvWithBatt = [...(h.existingPv > 0 ? [0] : []), ...pvSizes(h.existingPv, prices, true)];
  // Run every valid system combination against the calibrated hourly load profile using the full 3-minute,
  // four-season model, then carry that same resolution through the 10-year projection.
  const all: Option[] = [];
  const profileEvaluations: CandidateProfileEvaluation[] = [];
  const evaluatedSystems: EvaluatedSystem[] = [];
  for (const cap of caps) {
    const inverter = inverterFor(cap, threePhase);
    for (const newPv of cap > 0 ? pvWithBatt : pvNoBatt) {
      if (newPv === 0 && cap === 0) continue;
      // Every valid combination is tested, including extra panels alone on a home that already exports. Leaving those out hid the
      // best option for some homes: a small solar-only add-on can beat every battery system on payback, ROI and 10-year result.
      const s: Settings = { ...base, newPv, cap, inverter, gridCharge };
      // the four seasonal days behind the headline figures are kept, so the breakdown is built from the same runs
      const days1: ProfileDayResult[] = [], days10: ProfileDayResult[] = [];
      const r1 = annual(s, true, (steps, day) => days1.push(profileOf(steps, day)));
      const option = project(h, prices, bl, s, r1, costOf(h, prices, s), true, (steps, day) => days10.push(profileOf(steps, day)));
      all.push(option);
      const cyclesYr = s.cap > 0 ? (r1.battKwh * 365) / s.cap : 0;
      const profileBase: Settings = { ...s, sunHours: h.sunHours ?? SUN_HOURS, season: h.season };
      const year1Profile = profileDayResult(profileBase);
      const year10Profile = profileDayResult(year10(h, prices, profileBase, batteryHealth(cyclesYr, 9)));
      const year1AnnualProfile = averageDays(days1);
      const year10AnnualProfile = averageDays(days10);
      profileEvaluations.push({ newPv, cap, inverter, year1: year1Profile, year10: year10Profile });
      evaluatedSystems.push({ option, year1Profile, year10Profile, year1AnnualProfile, year10AnnualProfile });
    }
  }
  if (!all.length) throw new Error('No eligible upgrade combinations were found for these inputs.');
  const roiTop3 = [...all].sort(byRoi).slice(0, 3);
  // Every category is worked out on its own, from every system tested. A system is never held back because another category
  // already took it, and "keep the current system" is never a candidate: each category always gets a real upgrade.
  const goalPicks: Pick[] = GOAL_ORDER.map((key) => {
    const o = winner(all, GOAL_COMPARE[key]);
    return { key, keys: [key], label: GOAL_LABELS[key], blurb: goalBlurb(key, o), o };
  });
  const goals = Object.fromEntries(goalPicks.map((p) => [p.key, p.o])) as Record<GoalKey, Option>;
  const best = goals.overall;
  // One card per system: when the same system leads more than one category it appears once, carrying each category's name.
  const picks: Pick[] = [];
  for (const p of goalPicks) {
    const same = picks.find((x) => sameSystem(x.o, p.o));
    if (same) {
      same.keys.push(p.key);
      same.label = `${same.label} · ${p.label}`;
      same.blurb = `${same.blurb} ${p.blurb}`;
    } else picks.push({ ...p, keys: [...p.keys] });
  }
  return { best, baseline: bl.y1, todayProfile: bl.profile, picks, goalPicks, roiTop3, night, profileEvaluations, evaluatedSystems, goals };
}

/** Re-run each shortlisted combination on the household's calibrated bill-season profile for the Energy Profile comparison. */
export function profileSystems(h: Home, r: ReturnType<typeof optimise>, threePhase = false): SystemProfile[] {
  const options: Option[] = [];
  for (const o of [...r.roiTop3, ...r.picks.map((p) => p.o)]) {
    if (!options.some((x) => sameSystem(x, o))) options.push(o);
  }
  return options.map((o) => {
    const t = simulate({
      ...baseSettings(h, h.tariff, o.threePhase ?? threePhase),
      newPv: o.newPv, cap: o.cap, inverter: o.inverter, gridCharge: o.gridCharge,
      exportLimit: o.exportLimit ?? (threePhase ? 15 : 5), threePhase: o.threePhase ?? threePhase,
      loadScale: h.loadScale, loadProfileKw: h.loadProfileKw, sunHours: h.sunHours ?? SUN_HOURS, season: h.season,
      tariff: h.tariff,
    });
    return {
      newPv: o.newPv, cap: o.cap, inverter: o.inverter,
      steps: t.map(({ hour, load, pv, sunHome, battSun, battOld, battOldSun, battGrid, gridHome, exportKw }) => ({ hour, load, pv, sunHome, battSun, battOld, battOldSun, battGrid, gridHome, exportKw })),
    };
  });
}

/** kWh the home uses from 3pm to 7am on an average day — what a battery has to carry. */
export function nightUse(h: Home) {
  const steps = simulate({ ...baseSettings(h, h.tariff), cap: 0 });
  return steps.reduce((a, s) => a + (s.hour >= 15 || s.hour < 7 ? Math.max(0, s.load - s.pv) * DT : 0), 0);
}

/** Plain-language reasons why allowing a midday grid top-up changes the recommendation. */
export function explainGridCharge(a: Option, b: Option, t: Tariff, windowSaving = 0, solarPerKw = DEFAULT_PRICES.solarPerKw) {
  const rate = chargeRate(t);
  const win = windowLabel(t);
  const w = windowOf(t);
  const peak = t.mode === 'flat' ? t.flat : t.peak;
  const exportRate = t.feedInTier ? `${t.feedIn}c for the first ${t.feedInTier.firstKwh} kWh/day, then ${t.feedInTier.rate2}c` : `${t.feedIn}c`;
  const out: string[] = [];
  if (windowSaving > 1) out.push(`The ${rate === 0 ? '$0' : `${rate}c`} ${win} window alone is worth about $${Math.round(windowSaving)} a year on your current usage, before any upgrade. Savings below are measured on top of that.`);
  if (t.freeCapKwh) out.push(`$0 power is capped at ${t.freeCapKwh} kWh a day — your home’s use and the battery’s top-up share that allowance, and anything above it is billed at your normal rate.`);
  if (b.gridChargeKwh < 0.5) {
    out.push(`The recommended solar array already fills the battery before ${hourLabel(w.end)} on most days, so grid charging only kicks in occasionally (about ${b.gridChargeKwh.toFixed(1)} kWh a day, ~$${Math.round(b.gridChargeCost)} a year).`);
    out.push(`Your own solar earns ${exportRate} on exports, compared with ${rate}c for grid charging — so the comparison uses your bill’s actual feed-in rates.`);
    out.push('Grid charging becomes valuable if you can’t fit or afford more panels, if your roof is shaded, or if your plan offers a very low or $0 midday rate — try a lower window price above.');
    return out;
  }
  out.push(`The battery buys about ${b.gridChargeKwh.toFixed(1)} kWh a day from the grid between ${hourLabel(w.start)} and ${hourLabel(w.end)} at ${rate}c/kWh — roughly $${Math.round(b.gridChargeCost)} a year. After about ${((1 - BATT_EFF) * 100).toFixed(1)}% battery losses that energy effectively costs ${(rate / BATT_EFF).toFixed(1)}c, versus ${peak}c at peak.`);
  const dPv = b.newPv - a.newPv;
  out.push(`New solar at $${solarPerKw}/kW makes about ${(SUN_HOURS * 3650).toLocaleString()} kWh per kW over 10 years — roughly ${((solarPerKw / (SUN_HOURS * 3650)) * 100).toFixed(1)}c/kWh before wear and losses — versus ${rate}c/kWh from the grid window with no outlay. So panels are only added where they offset daytime and shoulder/peak use, not to fill the battery.`);
  out.push(`Outlay: ${b.upfront < a.upfront ? `$${Math.round(a.upfront - b.upfront).toLocaleString()} less` : `$${Math.round(b.upfront - a.upfront).toLocaleString()} more`} up front ($${Math.round(b.upfront).toLocaleString()} vs $${Math.round(a.upfront).toLocaleString()}), paying back in ${b.payback.toFixed(1)} vs ${a.payback.toFixed(1)} years.`);
  if (dPv < -0.3) out.push(`You need ${Math.abs(dPv).toFixed(1)} kW less new solar: the panels no longer have to fill the battery on their own, so they're sized for daytime use instead.`);
  else if (dPv > 0.3) out.push(`It still pays to add ${dPv.toFixed(1)} kW more solar — extra panels keep earning on daytime use and exports even with grid top-ups.`);
  else out.push('Solar sizing barely changes — the panels are already sized around your daytime use and exports rather than battery filling.');
  const dCap = b.cap - a.cap;
  if (dCap > 1) out.push(`A bigger battery (${b.cap.toFixed(0)} vs ${a.cap.toFixed(0)} kWh) becomes worthwhile because it can be reliably filled with cheap midday power, even in winter, then cover evening peak-rate use.`);
  else if (dCap < -1) out.push(`A smaller battery (${b.cap.toFixed(0)} vs ${a.cap.toFixed(0)} kWh) is enough because it's topped up every afternoon.`);
  else out.push('Battery size stays about the same; the top-up mainly makes it fill more reliably.');
  out.push(`On an average day the battery fills completely in ${b.fillSeasons} of 4 seasons with top-ups, versus ${a.fillSeasons} of 4 on solar alone.`);
  if (rate >= peak * 0.85) out.push(`Heads-up: your window rate (${rate}c) is close to your peak rate (${peak}c), so grid charging barely beats just buying at peak.`);
  return out;
}
