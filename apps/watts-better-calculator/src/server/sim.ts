import { sunShare, ShapeKey, productionHours } from '../lib/sunShape';

export const STEPS = 480; // 3-minute steps
const FULL_STEPS = STEPS;
export const DT = 24 / STEPS;
export const MAX_PV = 13.3; // largest total array (existing + new) when there is no battery
export const MAX_PV_BATT = 15; // largest total array when a battery is part of the system
export const maxPv = (hasBattery: boolean) => (hasBattery ? MAX_PV_BATT : MAX_PV);
export const EXPORT_LIMIT = 5;
/**
 * The most AC power the inverter can deliver to the home and grid (kW). Solar beyond it is lost on a system without a battery;
 * with a battery the extra can go straight into the battery as DC while the inverter runs at its limit.
 */
export const INVERTER_AC_KW = 10;
export const BATT_EFF = 0.977; // round-trip efficiency (2.3% lost), applied when charging

export type Period = 'peak' | 'shoulder' | 'offpeak';

/**
 * A controlled load: a separate circuit (usually hot water) that the network switches on at set times, normally overnight, on its own
 * cheaper rate and with its own daily supply charge. It doesn't touch the home's solar or battery. On a daytime timer it moves onto the
 * main supply instead: the controlled load rate and supply charge stop, and the same energy runs in the middle of the day, from solar first.
 */
export type ControlledLoad = {
  kWhPerDay: number; // energy it uses a day
  rate: number; // c/kWh on the controlled load tariff
  supply: number; // c/day controlled load supply charge
  timer: boolean; // true: moved to the main supply on a daytime timer
};
export const CL_ELEMENT_KW = 3.6; // a typical hot water element: the most it can draw
export const CL_MIN_HOURS = 4; // the timer is set to run over at least this many hours, so the load is spread across the middle of the day
export const CL_MAX_HOURS = 8;
export const CL_CENTRE = 12.5; // the timer window is centred on the middle of the solar day

export type Tariff = {
  mode: 'flat' | 'tou';
  flat: number; // c/kWh
  peak: number;
  shoulder: number;
  offpeak: number;
  hours: Period[]; // 24 entries
  feedIn: number; // c/kWh (first tier when feedInTier is set)
  feedInTier?: { firstKwh: number; rate2: number }; // two-stage feed-in: feedIn for the first kWh each day, rate2 after
  supply: number; // c/day
  gridChargeRate?: number; // c/kWh charged for imports (incl. battery top-ups) inside the grid-charging window
  window?: { start: number; end: number }; // grid-charging window, whole hours (defaults to the 11am–2pm Solar Sharer window)
  freeCapKwh?: number; // kWh a day that get the window price; anything above it is billed at the normal bracket rate
  controlled?: ControlledLoad; // the home's controlled load, if it has one
};

/** The same tariff with the controlled load on a daytime timer (or back overnight). A tariff with no controlled load is returned as it is. */
export const withTimer = (t: Tariff, timer: boolean): Tariff => (t.controlled && t.controlled.timer !== timer ? { ...t, controlled: { ...t.controlled, timer } } : t);

/** What the controlled load costs a day on its own tariff (energy + its supply charge), in dollars. */
export const clTariffDay = (t: Tariff) => (t.controlled && t.controlled.kWhPerDay > 0 ? (t.controlled.kWhPerDay * t.controlled.rate + t.controlled.supply) / 100 : 0);

/**
 * kWh a day the controlled load uses on its own circuit, outside the simulated home use (the simulated load is the main meter only).
 * Zero when there is no controlled load, or once it is on a daytime timer, because it is then already part of the home's use.
 * Add it to the simulated figures wherever the whole home's daily use is shown, so the total matches the bill.
 */
export const clOutsideKwh = (t: Tariff) => (t.controlled && !t.controlled.timer && t.controlled.kWhPerDay > 0 ? t.controlled.kWhPerDay : 0);

/** When the daytime timer runs and how hard it draws: the energy is spread evenly across a window of at least 4 hours centred on the middle of the day (longer if the element couldn't deliver it in 4). */
export function clWindow(t: Tariff): { from: number; to: number; kw: number } | null {
  const c = t.controlled;
  if (!c || c.kWhPerDay <= 0) return null;
  const hours = Math.min(CL_MAX_HOURS, Math.max(CL_MIN_HOURS, c.kWhPerDay / CL_ELEMENT_KW));
  return { from: CL_CENTRE - hours / 2, to: CL_CENTRE + hours / 2, kw: c.kWhPerDay / hours };
}

/** Average kW the controlled load draws on the main supply in the step starting at `hour`: zero unless it is on a daytime timer. */
export function clKwAt(t: Tariff, hour: number, dt = DT) {
  if (!t.controlled?.timer) return 0;
  const w = clWindow(t);
  if (!w) return 0;
  const overlap = Math.min(hour + dt, w.to) - Math.max(hour, w.from);
  return overlap > 0 ? (w.kw * overlap) / dt : 0;
}

export const DEFAULT_WINDOW = { start: 11, end: 14 };
export const windowOf = (t: Tariff) => t.window ?? DEFAULT_WINDOW;
export const hourLabel = (h: number) => {
  const x = ((h % 24) + 24) % 24;
  return x === 0 ? '12am' : x === 12 ? '12pm' : x < 12 ? `${x}am` : `${x - 12}pm`;
};
export const windowLabel = (t: Tariff) => `${hourLabel(windowOf(t).start)}–${hourLabel(windowOf(t).end)}`;

/** Default time-of-use hours: the standard Energex residential TOU (tariff 6900) — peak 4pm–9pm, off-peak 11am–4pm, shoulder 9pm–11am. */
export const DEFAULT_HOURS: Period[] = Array.from({ length: 24 }, (_, h) =>
  h >= 16 && h < 21 ? 'peak' : h >= 11 && h < 16 ? 'offpeak' : 'shoulder',
);

export const SUN_HOURS = 4.2; // annual average kWh per kW of panels per day (Brisbane)
export type SeasonKey = 'summer' | 'autumn' | 'winter' | 'spring';
// How the seasons compare (summer best, winter leanest), then scaled so the four seasons average exactly SUN_HOURS.
const SEASON_RATIO: Record<SeasonKey, number> = { summer: 5.0, autumn: 3.9, winter: 3.4, spring: 4.7 };
const RATIO_MEAN = (SEASON_RATIO.summer + SEASON_RATIO.autumn + SEASON_RATIO.winter + SEASON_RATIO.spring) / 4;
/** `sun` = kWh per kW of panels in an average day of the season. */
export const SEASONS: { key: SeasonKey; label: string; sun: number }[] = [
  { key: 'summer', label: 'Summer', sun: (SEASON_RATIO.summer * SUN_HOURS) / RATIO_MEAN },
  { key: 'autumn', label: 'Autumn', sun: (SEASON_RATIO.autumn * SUN_HOURS) / RATIO_MEAN },
  { key: 'winter', label: 'Winter', sun: (SEASON_RATIO.winter * SUN_HOURS) / RATIO_MEAN },
  { key: 'spring', label: 'Spring', sun: (SEASON_RATIO.spring * SUN_HOURS) / RATIO_MEAN },
];

export type Settings = {
  existingPv: number;
  newPv: number;
  cap: number;
  gridCharge: boolean;
  inverter: number; // kW, battery charge/discharge rate
  loadScale?: number[]; // legacy 24 hourly multipliers
  loadProfileKw?: number[]; // calibrated power demand at each three-minute sample (480 values)
  sunHours?: number; // kWh per kW for the simulated day
  season?: SeasonKey; // which season's day shape to use (when the solar arrives); omitted = an average day of the year
  tariff: Tariff;
  exportLimit?: number; // kW — 5 kW on single-phase homes
  /** Optional coarse simulation mode: 48 thirty-minute blocks. The recommendation optimiser always uses all 480 three-minute steps. */
  coarse?: boolean;
  threePhase?: boolean; // 3-phase supply: batteries over 24 kWh step up to a 20 kW inverter, and the export limit is higher
};

// JSON with object keys sorted, so two tariffs holding the same values compare equal whatever order their keys were written in
const stable = (v: unknown): string => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`;
};
const near = (a: number | undefined, b: number | undefined) => Math.abs((a ?? 0) - (b ?? 0)) < 1e-6;

/**
 * Whether the visitor really changed the system from the one they picked: solar, battery, inverter, phase, grid charging,
 * existing solar or the tariff. Picking a recommended system (a preference) is never a change on its own, and a setting flipped
 * back to where it was, or the same values saved in a different shape, doesn't count. Only a real change earns a side-by-side
 * comparison in the reports.
 */
export const isTweaked = (rec: Settings, cur: Settings) =>
  !near(rec.newPv, cur.newPv) || !near(rec.cap, cur.cap) || !near(rec.existingPv, cur.existingPv)
  || ((rec.cap > 0 || cur.cap > 0) && !near(rec.inverter, cur.inverter))
  || !!rec.threePhase !== !!cur.threePhase || !!rec.gridCharge !== !!cur.gridCharge
  || stable(rec.tariff) !== stable(cur.tariff);

export type Step = {
  /** Actual solar generated and allocated to the home, battery or grid after inverter/export curtailment. */
  hour: number; pv: number;
  solarMade: number;
  /** Modeled panel output available before inverter, battery and export constraints. */
  solarPotential: number; load: number;
  sunHome: number; battSun: number; battOld: number; battGrid: number; gridHome: number;
  /** The part of `battOld` (energy carried in from earlier days) that was charged from solar. The rest of `battOld` was charged from the grid. */
  battOldSun: number;
  exportKw: number; curtailed: number; chargeSun: number; chargeGrid: number;
  /** Solar the inverter couldn't pass on and the battery couldn't take (kW), lost above the inverter's AC limit. `pv` excludes it. */
  clipped: number;
  socOld: number; socSun: number; socGrid: number;
  /** The part of `socOld` that was charged from solar. */
  socOldSun: number;
  price: number; efficiencyLoss: number;
};

export const periodAt = (t: Tariff, hour: number): Period => t.hours[Math.floor(hour) % 24];
export function rateAt(t: Tariff, hour: number) {
  return t.mode === 'flat' ? t.flat : t[periodAt(t, hour)];
}
export const chargeRate = (t: Tariff) => t.gridChargeRate ?? rateAt(t, windowOf(t).start);
export const inWindowHour = (t: Tariff, hour: number) => hour >= windowOf(t).start && hour < windowOf(t).end;
/** Price of grid power at this hour — a special window price (e.g. free) applies to all imports in the window when the plan has one. */
export const priceAt = (t: Tariff, hour: number) => (t.gridChargeRate !== undefined && inWindowHour(t, hour) ? t.gridChargeRate : rateAt(t, hour));

/** Cost in cents of importing `kWh` in this step. Window imports share one daily cap (`acc`): kWh beyond it are billed at the normal bracket rate. */
function importCents(t: Tariff, hour: number, kWh: number, acc: { used: number }) {
  if (kWh <= 0) return 0;
  if (t.gridChargeRate !== undefined && inWindowHour(t, hour)) {
    const cheap = Math.max(0, Math.min(kWh, (t.freeCapKwh ?? Infinity) - acc.used));
    acc.used += kWh;
    return cheap * t.gridChargeRate + (kWh - cheap) * rateAt(t, hour);
  }
  return kWh * rateAt(t, hour);
}

/** Solar output (kW) in step `i`: the array's kWh for the day (size × kWh per kW) spread by the season's day shape. */
function solarAt(i: number, pv: number, sunHours: number, season: SeasonKey | undefined, DT: number) {
  return (pv * sunHours * sunShare(season as ShapeKey | undefined, i * DT, (i + 1) * DT)) / DT;
}

export function loadAt(hour: number) {
  const morning = 1.3 * Math.exp(-Math.pow((hour - 7.2) / 1.1, 2));
  const evening = 2.6 * Math.exp(-Math.pow((hour - 18.8) / 1.8, 2));
  const midday = 0.35 * Math.exp(-Math.pow((hour - 13) / 2.5, 2));
  return 0.4 + morning + evening + midday;
}

/** Hourly load multipliers are knots at each hour's centre, joined by straight lines — so the day's load curve has no steps or spikes at hour or bracket edges. */
export function scaleAt(sc: number[] | undefined, h: number) {
  if (!sc) return 1;
  const x = h - 0.5;
  const i0 = Math.floor(x);
  const f = x - i0;
  const a = sc[((i0 % 24) + 24) % 24];
  const b = sc[(((i0 + 1) % 24) + 24) % 24];
  return a + (b - a) * f;
}
const loadFor = (s: Settings, h: number) => {
  if (!s.loadProfileKw?.length) return loadAt(h) * scaleAt(s.loadScale, h);
  const x = (h / 24) * s.loadProfileKw.length - 0.5;
  const lo = Math.floor(x), f = x - lo;
  const a = s.loadProfileKw[((lo % s.loadProfileKw.length) + s.loadProfileKw.length) % s.loadProfileKw.length];
  const b = s.loadProfileKw[(((lo + 1) % s.loadProfileKw.length) + s.loadProfileKw.length) % s.loadProfileKw.length];
  return a + (b - a) * f;
};

/** Stored energy carried into a day, split by where it was charged from. */
export type Carry = { sun: number; grid: number };
/** What the battery holds at the end of a day, ready to start the next one. */
export const carryFrom = (last: Step): Carry => ({ sun: last.socOldSun + last.socSun, grid: last.socOld - last.socOldSun + last.socGrid });
/** Runs the day from `start` until the battery's overnight level settles, so a bigger battery isn't credited or penalised by its starting charge. */
export function settledStart(run: (c: Carry) => Step[], cap: number): Carry {
  let start: Carry = { sun: cap * 0.3, grid: 0 };
  for (let i = 0; i < 20; i++) {
    const day = run(start);
    const next = carryFrom(day[day.length - 1]);
    const moved = Math.abs(next.sun - start.sun) + Math.abs(next.grid - start.grid);
    start = next;
    if (moved < 0.01) break;
  }
  return start;
}

function runDay(s: Settings, startOld: Carry) {
  const STEPS = s.coarse ? 48 : FULL_STEPS;
  const DT = 24 / STEPS;
  const pvSize = s.existingPv + s.newPv;
  const sunHours = s.sunHours ?? SUN_HOURS;
  // four pools: carried in from earlier days (solar-origin, grid-origin), charged from solar today, charged from the grid today
  let oldSun = startOld.sun, oldGrid = startOld.grid, sun = 0, grid = 0;
  const out: Step[] = [];
  const rateE = s.inverter * DT;
  const acCap = s.cap > 0 ? Math.max(INVERTER_AC_KW, s.inverter) : INVERTER_AC_KW;
  for (let i = 0; i < STEPS; i++) {
    const hour = (i * 24) / STEPS;
    const made = solarAt(i, pvSize, sunHours, s.season, DT);
    const load = loadFor(s, hour + DT / 2) + clKwAt(s.tariff, hour, DT); // + the controlled load, when it's on a daytime timer
    const room = () => Math.max(0, s.cap - (oldSun + oldGrid + sun + grid));
    // Pool existing and added solar: the home gets solar first, then surplus charges the battery, then exports.
    // Solar above the inverter's AC limit can still charge the battery directly as DC.
    const ac = Math.min(made, acCap);
    let dcExtra = made - ac;
    // solar always covers the home first, then fills the battery, then exports
    const sunHome = Math.min(ac, load);
    let surplus = ac - sunHome;
    let deficit = load - sunHome;

    const inWindow = s.gridCharge && s.cap > 0 && inWindowHour(s.tariff, hour);
    // the battery takes the DC extra first (it has nowhere else to go), then AC surplus, within its charge rate
    const cDc = s.cap > 0 ? Math.max(0, Math.min(dcExtra * DT, room() / BATT_EFF, rateE)) : 0;
    sun += cDc * BATT_EFF;
    dcExtra -= cDc / DT;
    const cAc = Math.max(0, Math.min(surplus * DT, room() / BATT_EFF, rateE - cDc));
    sun += cAc * BATT_EFF;
    surplus -= cAc / DT;
    const cE = cDc + cAc;
    // grid only tops up whatever room solar leaves in the grid-charging window (no export while it's charging)
    let chargeGrid = 0;
    if (inWindow) {
      const e = Math.max(0, Math.min(rateE - cE, room() / BATT_EFF));
      grid += e * BATT_EFF;
      chargeGrid = e / DT;
    }

    let battSun = 0, battOldSun = 0, battOldGrid = 0, battGrid = 0;
    const soc = oldSun + oldGrid + sun + grid;
    const dE = inWindow ? 0 : Math.min(deficit * DT, soc, rateE);
    if (dE > 0) {
      // the battery gives up each pool in proportion to what it holds
      const fos = oldSun / soc, fog = oldGrid / soc, fs = sun / soc, fg = grid / soc;
      oldSun -= dE * fos; oldGrid -= dE * fog; sun -= dE * fs; grid -= dE * fg;
      battOldSun = (dE * fos) / DT; battOldGrid = (dE * fog) / DT; battSun = (dE * fs) / DT; battGrid = (dE * fg) / DT;
      deficit -= dE / DT;
    }
    const battOld = battOldSun + battOldGrid;
    const exportKw = Math.min(surplus, s.exportLimit ?? EXPORT_LIMIT);
    const curtailed = Math.max(0, surplus - exportKw);
    const solarMade = Math.max(0, made - dcExtra - curtailed);
    out.push({
      hour, pv: solarMade, solarMade, solarPotential: made, load, sunHome, battSun, battOld, battOldSun, battGrid,
      gridHome: Math.max(0, deficit), exportKw, curtailed,
      chargeSun: cE / DT, chargeGrid, clipped: dcExtra,
      socOld: oldSun + oldGrid, socSun: sun, socGrid: grid, socOldSun: oldSun, price: priceAt(s.tariff, hour), efficiencyLoss: (cE / DT + chargeGrid) * (1 - BATT_EFF),
    });
  }
  return out;
}

export { runDay };
export function simulate(s: Settings): Step[] {
  return runDay(s, settledStart((c) => runDay(s, c), s.cap));
}

export type Totals = {
  load: number; pv: number; sunHome: number; battSun: number; battOld: number; battOldSun: number; battGrid: number;
  gridHome: number; exportE: number; curtailed: number; clipped: number; chargeGrid: number; chargeSun: number;
  importCost: number; gridChargeCost: number; exportCredit: number; supplyCost: number; noSolarCost: number;
  /** The controlled load on its own tariff (energy + its supply charge): zero when it has been moved to a daytime timer, because it is then part of the home's own use. */
  clCost: number;
  byPeriod: Record<Period, number>; byPeriodCost: Record<Period, number>; maxSoc: number;
};

export function totalsUpTo(steps: Step[], idx: number, t: Tariff): Totals {
  const r: Totals = {
    load: 0, pv: 0, sunHome: 0, battSun: 0, battOld: 0, battOldSun: 0, battGrid: 0, gridHome: 0, exportE: 0, curtailed: 0, clipped: 0,
    chargeGrid: 0, chargeSun: 0, importCost: 0, gridChargeCost: 0, exportCredit: 0, supplyCost: 0, noSolarCost: 0, clCost: 0,
    byPeriod: { peak: 0, shoulder: 0, offpeak: 0 }, byPeriodCost: { peak: 0, shoulder: 0, offpeak: 0 }, maxSoc: 0,
  };
  const DT = 24 / steps.length; // Uses the actual input length: normally 480 three-minute steps, or 48 in explicit coarse mode.
  const n = Math.min(idx + 1, steps.length);
  const bought = { used: 0 }, noSolar = { used: 0 }; // window imports share a daily cap (home + battery top-ups)
  for (let i = 0; i < n; i++) {
    const s = steps[i];
    r.load += s.load * DT; r.pv += s.solarMade * DT; r.sunHome += s.sunHome * DT;
    r.battSun += s.battSun * DT; r.battOld += s.battOld * DT; r.battOldSun += s.battOldSun * DT; r.battGrid += s.battGrid * DT;
    r.gridHome += s.gridHome * DT; r.exportE += s.exportKw * DT; r.curtailed += s.curtailed * DT; r.clipped += s.clipped * DT;
    r.chargeGrid += s.chargeGrid * DT; r.chargeSun += s.chargeSun * DT;
    const period = periodAt(t, s.hour);
    const homeImportCost = importCents(t, s.hour, s.gridHome * DT, bought) / 100;
    const batteryImportCost = importCents(t, s.hour, s.chargeGrid * DT, bought) / 100;
    r.importCost += homeImportCost;
    r.gridChargeCost += batteryImportCost;
    r.byPeriodCost[period] += homeImportCost + batteryImportCost;
    const e = s.exportKw * DT;
    if (t.feedInTier) {
      const first = Math.max(0, Math.min(e, t.feedInTier.firstKwh - r.exportE + e));
      r.exportCredit += (first * t.feedIn + (e - first) * t.feedInTier.rate2) / 100;
    } else r.exportCredit += (e * t.feedIn) / 100;
    // "no solar" is today's arrangement: the home's own load bought from the grid, with the controlled load on its own tariff (added below)
    r.noSolarCost += importCents(t, s.hour, Math.max(0, s.load - clKwAt(t, s.hour, DT)) * DT, noSolar) / 100;
    r.byPeriod[period] += (s.gridHome + s.chargeGrid) * DT;
    r.maxSoc = Math.max(r.maxSoc, s.socOld + s.socSun + s.socGrid);
  }
  r.importCost += r.gridChargeCost;
  // Daily fixed charges accrue with the elapsed fraction of the modelled day, at either supported resolution.
  const elapsedDayFraction = steps.length > 0 ? n / steps.length : 0;
  r.supplyCost = (t.supply / 100) * elapsedDayFraction;
  r.noSolarCost += r.supplyCost;
  const clToday = clTariffDay(t) * elapsedDayFraction;
  r.clCost = t.controlled?.timer ? 0 : clToday;
  r.noSolarCost += clToday;
  return r;
}

export function totalsSeries(steps: Step[], t: Tariff): Totals[] {
  const r: Totals = {
    load: 0, pv: 0, sunHome: 0, battSun: 0, battOld: 0, battOldSun: 0, battGrid: 0, gridHome: 0, exportE: 0, curtailed: 0, clipped: 0,
    chargeGrid: 0, chargeSun: 0, importCost: 0, gridChargeCost: 0, exportCredit: 0, supplyCost: 0, noSolarCost: 0, clCost: 0,
    byPeriod: { peak: 0, shoulder: 0, offpeak: 0 }, byPeriodCost: { peak: 0, shoulder: 0, offpeak: 0 }, maxSoc: 0,
  };
  const snapshots: Totals[] = [];
  const dt = 24 / steps.length;
  const bought = { used: 0 }, noSolar = { used: 0 };
  let homeCost = 0, noSolarEnergy = 0;
  const copy = () => ({ ...r, byPeriod: { ...r.byPeriod }, byPeriodCost: { ...r.byPeriodCost } });
  snapshots.push(copy());
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i], n = i + 1;
    r.load += s.load * dt; r.pv += s.solarMade * dt; r.sunHome += s.sunHome * dt;
    r.battSun += s.battSun * dt; r.battOld += s.battOld * dt; r.battOldSun += s.battOldSun * dt; r.battGrid += s.battGrid * dt;
    r.gridHome += s.gridHome * dt; r.exportE += s.exportKw * dt; r.curtailed += s.curtailed * dt; r.clipped += s.clipped * dt;
    r.chargeGrid += s.chargeGrid * dt; r.chargeSun += s.chargeSun * dt;
    const period = periodAt(t, s.hour);
    const homeImportCost = importCents(t, s.hour, s.gridHome * dt, bought) / 100;
    const batteryImportCost = importCents(t, s.hour, s.chargeGrid * dt, bought) / 100;
    homeCost += homeImportCost;
    r.gridChargeCost += batteryImportCost;
    r.byPeriodCost[period] += homeImportCost + batteryImportCost;
    r.importCost = homeCost + r.gridChargeCost;
    const e = s.exportKw * dt;
    if (t.feedInTier) {
      const first = Math.max(0, Math.min(e, t.feedInTier.firstKwh - r.exportE + e));
      r.exportCredit += (first * t.feedIn + (e - first) * t.feedInTier.rate2) / 100;
    } else r.exportCredit += (e * t.feedIn) / 100;
    noSolarEnergy += importCents(t, s.hour, Math.max(0, s.load - clKwAt(t, s.hour, dt)) * dt, noSolar) / 100;
    r.byPeriod[period] += (s.gridHome + s.chargeGrid) * dt;
    r.maxSoc = Math.max(r.maxSoc, s.socOld + s.socSun + s.socGrid);
    const elapsedDayFraction = steps.length > 0 ? n / steps.length : 0;
    r.supplyCost = (t.supply / 100) * elapsedDayFraction;
    const clToday = clTariffDay(t) * elapsedDayFraction;
    r.clCost = t.controlled?.timer ? 0 : clToday;
    r.noSolarCost = noSolarEnergy + r.supplyCost + clToday;
    snapshots.push(copy());
  }
  return snapshots;
}

export const netCost = (t: Totals) => t.importCost - t.exportCredit + t.supplyCost + t.clCost;

export type Milestone = { hour: number; label: string; tone: 'sun' | 'battery' | 'grid' | 'night' };

/**
 * The day's key moments. With `season`, solar production starts and finishes at that season's typical times (to the minute),
 * rather than at the edge of a 3-minute step.
 */
export function milestones(steps: Step[], cap: number, t?: Tariff, season?: SeasonKey): Milestone[] {
  const m: Milestone[] = [];
  const stepHours = steps.length ? 24 / steps.length : 0;
  const timerWindow = t?.controlled?.timer ? clWindow(t) : null;
  if (timerWindow) {
    m.push({ hour: timerWindow.from, label: 'Controlled load timer starts (hot water on solar)', tone: 'sun' });
    m.push({ hour: timerWindow.to, label: 'Controlled load timer finishes', tone: 'sun' });
  }
  const soc = (s: Step) => s.socOld + s.socSun + s.socGrid;
  const first = steps.findIndex((s) => s.solarMade > 0.05);
  const lastIdx = steps.length - 1 - [...steps].reverse().findIndex((s) => s.solarMade > 0.05);
  const prod = first >= 0 ? productionHours(season) : null;
  if (first >= 0) m.push({ hour: prod ? prod.start : steps[first].hour, label: 'Solar production starts', tone: 'sun' });
  const cover = steps.findIndex((s) => s.solarMade >= s.load && s.load > 0);
  if (cover >= 0) m.push({ hour: steps[cover].hour, label: 'Solar covers the whole home', tone: 'sun' });
  const exp = steps.findIndex((s) => s.exportKw > 0.05);
  if (exp >= 0) m.push({ hour: steps[exp].hour, label: 'Exporting to the grid begins', tone: 'grid' });
  const cl = steps.findIndex((s) => s.curtailed > 0.05);
  if (cl >= 0) m.push({ hour: steps[cl].hour, label: 'Export limit reached — some solar cannot be sent to the grid', tone: 'grid' });
  const gc = steps.findIndex((s) => s.chargeGrid > 0.05);
  if (gc >= 0) m.push({ hour: steps[gc].hour, label: 'Battery starts charging from the grid', tone: 'grid' });
  if (cap > 0) {
    const full = steps.findIndex((s) => soc(s) >= cap * 0.995);
    m.push(full >= 0
      ? { hour: steps[full].hour + stepHours, label: 'Battery reaches full charge', tone: 'battery' }
      : { hour: -1, label: 'Battery never reaches full today', tone: 'battery' });
  }
  if (lastIdx >= 0 && first >= 0) m.push({ hour: prod ? prod.end : steps[lastIdx].hour + stepHours, label: 'Solar production finishes', tone: 'sun' });
  const startDis = steps.findIndex((s, i) => i > (first < 0 ? 0 : first) && s.battSun + s.battOld + s.battGrid > 0.05 && s.solarMade < s.load);
  if (startDis >= 0 && steps[startDis].hour > 12) m.push({ hour: steps[startDis].hour, label: 'Battery takes over the evening load', tone: 'battery' });
  if (cap > 0) {
    const empty = steps.findIndex((s, i) => i > 0 && soc(s) < 0.05 && soc(steps[i - 1]) >= 0.05);
    m.push(empty >= 0
      ? { hour: steps[empty].hour + stepHours, label: 'Battery fully depleted — grid takes over', tone: 'night' }
      : null as unknown as Milestone);
    if (empty < 0) {
      // the reading just before the day restarts at 7am: the battery's lowest point of the night
      const pre = steps.filter((s) => s.hour < 7).pop();
      const left = pre ? soc(pre) : 0;
      m.push({ hour: 6 + 59 / 60, label: `Battery at its lowest level, holding ${left.toFixed(1)} kWh`, tone: 'battery' });
    }
  }
  const key = (h: number) => (h < 0 ? 99 : (h - 7 + 24) % 24);
  return m.filter(Boolean).sort((a, b) => key(a.hour) - key(b.hour));
}

export function fmtTime(hour: number) {
  const mins = Math.round((((hour % 24) + 24) % 24) * 60) % (24 * 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
export const kw = (v: number) => `${v.toFixed(1)} kW`;
export const kwh = (v: number) => `${v.toFixed(1)} kWh`;
export const money = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`;
export const dollars = (v: number) => `${v < 0 ? '−' : ''}$${Math.round(Math.abs(v)).toLocaleString()}`;

export const SOURCES = [
  { key: 'sunHome', label: 'Sun, straight to home', color: 'hsl(var(--chart-1))' },
  { key: 'battSun', label: 'Sun, via battery', color: 'hsl(var(--chart-2))' },
  { key: 'battOld', label: 'Left from yesterday', color: 'hsl(var(--chart-3))' },
  { key: 'battGrid', label: 'Grid, via battery', color: 'hsl(var(--chart-4))' },
  { key: 'gridHome', label: 'Grid, straight to home', color: 'hsl(var(--chart-5))' },
] as const;

/** Rate colours — the same red / amber / teal everywhere (rate clock, charts, tables and the PDF report). */
export const PERIOD_META: Record<Period | 'flat', { label: string; cls: string; color: string }> = {
  peak: { label: 'Peak', cls: 'bg-[#ef5b5b]', color: '#ef5b5b' },
  shoulder: { label: 'Shoulder', cls: 'bg-[#f7b538]', color: '#f7b538' },
  offpeak: { label: 'Off-peak', cls: 'bg-[#2eb8a6]', color: '#2eb8a6' },
  flat: { label: 'All day', cls: 'bg-[#7cc4ff]', color: '#7cc4ff' },
};
export const NAVY = '#13204b';
