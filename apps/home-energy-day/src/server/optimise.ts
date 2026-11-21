import { addedSolarToBattery, BATT_EFF, maxPv, SUN_HOURS, SEASONS, Settings, Step, Tariff, simulate, runDay, totalsUpTo, DT, netCost, chargeRate, windowLabel, hourLabel, windowOf, withTimer } from './sim';
import { Prices, Home, Year, Config, Option, PickKey, Pick, MIN_NEW_PV, BATTERY_SIZES, THREE_PHASE_CAP, inverterFor, panelKw, fmtKw, WARRANTY_HEALTH } from '../lib/types';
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
const CAL_FADE = 0.01; // %/yr lost to age alone
const CYCLE_FADE = 0.02 / 365; // per full cycle — 1 cycle/day reaches the 70% warranty floor at 10 years
const PANEL_WEAR = 0.995; // panels lose ~0.5%/yr
const OLD_BATT_HEALTH = 0.8; // an existing battery is already partway through its life

/** Remaining capacity share after `years` at `cyclesYr` full cycles a year — bigger batteries cycle less and fade slower. */
export function batteryHealth(cyclesYr: number, years: number) {
  return Math.max(WARRANTY_HEALTH, 1 - years * (CAL_FADE + cyclesYr * CYCLE_FADE));
}


/** Each season is one average day (the season's average solar, spread across the day by that season's shape).
 *  The day is run until the battery's overnight level settles, so it starts where the previous day ended. */
/** `seasonal` false: one average day of the year stands for the whole year (the recommendation stage). The full report runs the four seasons. */
export function annual(s: Settings, seasonal = true): Year {
  const y: Year = { cost: 0, selfPct: 0, gridChargeKwh: 0, gridChargeCost: 0, peakKwh: 0, fillSeasons: 0, winterSelfPct: 0, battKwh: 0 };
  const days: { sun: number; key?: (typeof SEASONS)[number]['key'] }[] = seasonal ? SEASONS : [{ sun: SUN_HOURS }];
  const w = 1 / days.length;
  for (const season of days) {
    const day = { ...s, sunHours: season.sun, season: season.key };
    let start = s.cap * 0.3;
    let steps: Step[] = [];
    // Settle the overnight battery level for this season so results don't depend on an arbitrary starting charge.
    for (let pass = 0; pass < 20; pass++) {
      steps = runDay(day, start);
      const last = steps[steps.length - 1];
      const next = last.socOld + last.socSun + last.socGrid;
      if (Math.abs(next - start) < 0.01) break;
      start = next;
    }
    const t = totalsUpTo(steps, steps.length - 1, s.tariff);
    const self = t.load > 0 ? (t.load - t.gridHome - t.battGrid) / t.load : 0;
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

type Baselines = { y1: Year; y10: Year };

const baseSettings = (h: Home, tariff: Tariff, threePhase = false): Settings =>
  ({ existingPv: h.existingPv, newPv: 0, cap: h.existingBatt, gridCharge: false, inverter: 5, exportLimit: threePhase ? 15 : 5, threePhase, loadScale: h.loadScale, tariff });

/** Year-10 household: usage has grown, panels have worn, and batteries have faded. */
function year10(h: Home, prices: Prices, s: Settings, newCapHealth: number): Settings {
  const g = Math.pow(1 + prices.usageGrowth / 100, 9);
  const wear = Math.pow(PANEL_WEAR, 9);
  const newCap = Math.max(0, s.cap - h.existingBatt);
  return {
    // decided on today's home, so it can't flip part-way through the ten years
    ...s, newToBatt: addedSolarToBattery(s), loadScale: h.loadScale.map((x) => x * g), existingPv: s.existingPv * wear, newPv: s.newPv * wear,
    cap: Math.min(s.cap, h.existingBatt) * OLD_BATT_HEALTH + newCap * newCapHealth,
  };
}

export function baselines(h: Home, prices: Prices, tariff = h.tariff, threePhase = false, seasonal = true): Baselines {
  // today's arrangement: any controlled load stays on its own tariff, so that moving it to a timer counts as part of the saving
  // Keep the existing system's export limit aligned with the home's phase configuration.
  const b = baseSettings(h, withTimer(tariff, false), threePhase);
  return { y1: annual(b, seasonal), y10: annual(year10(h, prices, b, 1), seasonal) };
}

/** Year-one savings follow the recommendation's average day; the ten-year baseline still averages all four seasons. */
export function projectionBaselines(h: Home, prices: Prices, tariff = h.tariff, threePhase = false): Baselines {
  const averageDay = baselines(h, prices, tariff, threePhase, false);
  const allSeasons = baselines(h, prices, tariff, threePhase, true);
  return { y1: averageDay.y1, y10: allSeasons.y10 };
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
  const newCap = Math.max(0, c.cap - h.existingBatt);
  return Math.round((c.newPv * solarRate(prices, c.newPv) + newCap * prices.battPerKwh * battDiscount(newCap)) / 20) * 20;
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
export function project(h: Home, prices: Prices, base: Baselines, s: Settings, r1: Year, upfront: number, seasonal = true): Option {
  const cyclesYr = s.cap > 0 ? (r1.battKwh * 365) / s.cap : 0;
  const health10 = s.cap > h.existingBatt ? batteryHealth(cyclesYr, 10) : 1;
  const r10 = annual(year10(h, prices, s, batteryHealth(cyclesYr, 9)), seasonal);
  const s1 = base.y1.cost - r1.cost;
  const s10 = base.y10.cost - r10.cost;
  const years = Array.from({ length: 10 }, (_, y) => (s1 + ((s10 - s1) * y) / 9) * Math.pow(1 + prices.escalation / 100, y));
  const tenYear = years.reduce((a, b) => a + b, 0) - upfront;
  return {
    ...r1, newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase, panelKw: panelKw(prices), upfront,
    yearlySaving: s1, saving10: s10, cost10: r10.cost, years, tenYear, payback: paybackFrom(years, upfront),
    roi: upfront > 0 ? (tenYear / upfront) * 100 : 0, cyclesYr, health10,
  };
}

/** Full evaluation of one specific system (used for the comparison report). */
/** `baseTariff`: the plan the savings are measured against (default: the same plan). Pass today's plan when the system runs on a
 *  different one, so the saving includes the switch. */
export function evaluate(h: Home, prices: Prices, c: Config, tariff: Tariff, baseTariff: Tariff = tariff) {
  // Keep year-one savings on the same average-day basis used by the recommendation cards;
  // retain all four seasons for the longer projection.
  const base = projectionBaselines(h, prices, baseTariff, c.threePhase);
  const s: Settings = { ...baseSettings(h, tariff), ...c };
  return { o: project(h, prices, base, s, annual(s, false), costOf(h, prices, c)), baseline: base.y1 };
}

/** What moving the controlled load to a daytime timer is worth with one particular system: the same system with the timer on, less with it off ($ a year, and over ten years). */
export function timerValue(h: Home, prices: Prices, c: Config, tariff: Tariff) {
  const off = evaluate(h, prices, c, withTimer(tariff, false)).o;
  const on = evaluate(h, prices, c, withTimer(tariff, true)).o;
  return { yearly: on.yearlySaving - off.yearlySaving, ten: on.tenYear - off.tenYear };
}

/** "Best overall" may step up to a bigger battery while it stays within this share of the best 10-year return. */
export const BIGGER_BATTERY_MARGIN = 0.02;
/** Best overall, heavy overnight use: the battery covers the night's use plus this much room for usage growth and battery fade. */
export const OVERNIGHT_HEADROOM = 1.1;

const sameSystem = (a: Option, b: Option) => Math.abs(a.newPv - b.newPv) < 1e-6 && Math.abs(a.cap - b.cap) < 1e-6 && a.inverter === b.inverter && a.gridCharge === b.gridCharge;
// Treat sub-dollar score differences as a numerical tie, then prefer the lower upfront cost.
const compareDollars = (a: number, b: number) => Math.abs(a - b) < 1 ? 0 : a - b;

export function optimise(h: Home, prices: Prices, gridCharge: boolean, threePhase = false) {
  // the 5 kW export limit applies to single-phase homes; 3-phase homes can export more
  const base = { ...baseSettings(h, h.tariff), exportLimit: threePhase ? 15 : 5, threePhase };
  // the recommendation stage runs one average day of the year; the seasons are run for the full report
  const bl = baselines(h, prices, h.tariff, threePhase, false);
  const night = nightUse(h);
  const exporting = h.existingPv > 0 && simulate({ ...base, cap: h.existingBatt }).reduce((a, st) => a + st.exportKw * DT, 0) > 0.5;
  // every battery size is tried, with no required margin over the home's evening and night use: a bigger battery is only picked
  // where it earns its place, through bigger savings or more energy independence
  const caps = [h.existingBatt, ...BATTERY_SIZES.filter((c) => c > h.existingBatt + 1e-6)];
  // solar comes in whole panels; going over 13.3 kW in total (up to 15 kW) needs a battery in the system
  // a battery can't be installed without solar: with no existing solar, every battery comes with at least the minimum new system
  const pvNoBatt = [0, ...pvSizes(h.existingPv, prices, false)];
  const pvWithBatt = [...(h.existingPv > 0 ? [0] : []), ...pvSizes(h.existingPv, prices, true)];
  // Evaluate every valid combination through the same full projection used to show its savings.
  // A short-list based on year-one estimates can miss a system that wins after usage growth, price rises, wear and battery fade.
  const all: Option[] = [];
  for (const cap of caps) {
    const inverter = inverterFor(cap, threePhase);
    for (const newPv of cap > 0 ? pvWithBatt : pvNoBatt) {
      if (newPv === 0 && cap === h.existingBatt) continue;
      // already exporting: extra panels alone would mostly export at the low feed-in rate — only offer them with a battery
      if (exporting && newPv > 0 && cap === h.existingBatt) continue;
      // quick first pass in 30-minute blocks to rank every combination; the systems picked are re-run in 3-minute blocks below
      const s = { ...base, newPv, cap, inverter, gridCharge, coarse: true };
      const r1 = annual(s, false);
      all.push(project(h, prices, bl, s, r1, costOf(h, prices, s), false));
    }
  }
  all.sort((a, b) => b.tenYear - a.tenYear || a.upfront - b.upfront);
  // every figure shown comes from the detailed 3-minute model; the quick pass above only narrows the field
  const refined = new Map<Option, Option>();
  const fine = (o: Option) => {
    let r = refined.get(o);
    if (!r) {
      const s: Settings = { ...base, newPv: o.newPv, cap: o.cap, inverter: o.inverter, gridCharge: o.gridCharge };
      r = project(h, prices, bl, s, annual(s, false), o.upfront, false);
      refined.set(o, r);
    }
    return r;
  };
  /** The winner on one measure: the quick pass short-lists the leaders, the detailed model decides between them. */
  const winner = (pool: Option[], better: (a: Option, b: Option) => number) =>
    [...pool].sort(better).slice(0, 12).sort((x, y) => better(fine(x), fine(y)))[0];

  // The three categories. Each is decided on its own measure and nothing else, on the home's current plan.
  // 1. Best return over 10 years: the most dollars ahead after ten years.
  const roi = winner(all, (x, y) => compareDollars(y.tenYear, x.tenYear) || x.upfront - y.upfront);
  // 2. Fastest break even: the shortest time to pay itself off.
  const paying = all.filter((o) => o.yearlySaving > 0);
  const fastest = paying.length ? winner(paying, (x, y) => x.payback - y.payback || x.upfront - y.upfront) : roi;
  // 3. Most energy independent: covers the most of the home's own use (the cheaper system where two are level).
  const independence = winner(all, (x, y) => (Math.abs(y.selfPct - x.selfPct) > 0.05 ? y.selfPct - x.selfPct : x.upfront - y.upfront));

  // Best overall is its own pick and doesn't have to be any of the three. It starts from the best return, then looks wider:
  // the battery rebate only comes once, a battery that cycles less lasts longer, spare capacity adds independence, and the
  // electricity plan is worked through with the customer after this stage. Its figures here are still on the current plan,
  // so its return can look weaker than the best-return system. That is expected.
  let best = roi;
  if (roi.cap > h.existingBatt + 1e-6) {
    const floor = roi.tenYear - Math.abs(roi.tenYear) * BIGGER_BATTERY_MARGIN;
    const bigger = all.filter((o) => Math.abs(o.newPv - roi.newPv) < 1e-6 && o.cap > roi.cap + 1e-6 && o.gridCharge === roi.gridCharge).sort((x, y) => x.cap - y.cap);
    for (const o of bigger) {
      if (o.tenYear < floor) break;
      best = o;
    }
  }
  // heavy overnight use with solar already at the maximum: the battery is sized to carry the night (with room for usage growth
  // and battery fade), because the right plan and grid charging will fill what solar can't.
  const maxNew = pvWithBatt[pvWithBatt.length - 1] ?? 0;
  let overnight = false;
  if (!gridCharge && best.newPv >= maxNew - 1e-6 && night * OVERNIGHT_HEADROOM > best.cap + 1e-6) {
    const bigEnough = BATTERY_SIZES.filter((c) => c >= night * OVERNIGHT_HEADROOM - 1e-6);
    const target = bigEnough.length ? Math.min(...bigEnough) : Math.max(...BATTERY_SIZES);
    const o = all.find((x) => Math.abs(x.newPv - best.newPv) < 1e-6 && Math.abs(x.cap - target) < 1e-6 && x.gridCharge === best.gridCharge);
    if (o && o.cap > best.cap + 1e-6) { best = o; overnight = true; }
  }
  const raw: { key: PickKey; label: string; blurb: string; o: Option }[] = [
    { key: 'overall', label: 'Best overall', blurb: overnight
      ? 'Battery sized for your overnight use. Your solar is at the maximum, so filling it every day relies on grid charging or a different electricity plan, which we work through with you next. Figures shown are on your current plan.'
      : 'Our pick for your home, allowing for the electricity plan we work through with you next. Figures shown are on your current plan.', o: best },
    { key: 'roi', label: 'Best return over 10 years', blurb: 'The most dollars ahead after ten years.', o: roi },
    { key: 'payback', label: 'Fastest break even', blurb: 'Pays itself off in the shortest time.', o: fastest },
    { key: 'independence', label: 'Most energy independent', blurb: 'Covers the most of your own use from sun and battery.', o: independence },
  ];
  // no duplicate cards: when one system fits several, show it once with every label
  const picks: Pick[] = [];
  for (const p of raw) {
    const dup = picks.find((x) => sameSystem(x.o, p.o));
    if (dup) {
      dup.keys.push(p.key);
      dup.label = `${dup.label} · ${p.label}`;
    } else picks.push({ ...p, keys: [p.key] });
  }
  const savingsQuick = [...all].sort((x, y) => compareDollars(y.yearlySaving, x.yearlySaving) || x.upfront - y.upfront)[0] ?? best;
  for (const p of picks) p.o = fine(p.o);
  return { best: fine(best), baseline: bl.y1, picks, night, goals: { savings: fine(savingsQuick), independence: fine(independence), payback: fine(fastest), roi: fine(roi), overall: fine(best) } };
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
  const out: string[] = [];
  if (windowSaving > 1) out.push(`The ${rate === 0 ? '$0' : `${rate}c`} ${win} window alone is worth about $${Math.round(windowSaving)} a year on your current usage, before any upgrade. Savings below are measured on top of that.`);
  if (t.freeCapKwh) out.push(`$0 power is capped at ${t.freeCapKwh} kWh a day — your home’s use and the battery’s top-up share that allowance, and anything above it is billed at your normal rate.`);
  if (b.gridChargeKwh < 0.5) {
    out.push(`The recommended solar array already fills the battery before ${hourLabel(w.end)} on most days, so grid charging only kicks in occasionally (about ${b.gridChargeKwh.toFixed(1)} kWh a day, ~$${Math.round(b.gridChargeCost)} a year).`);
    out.push(`Your own solar is effectively worth only your ${t.feedIn}c feed-in rate, which is cheaper than ${rate}c from the grid — so panels remain the cheaper way to fill the battery.`);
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
