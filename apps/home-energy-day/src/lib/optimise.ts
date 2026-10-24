import { maxPv, SUN_HOURS, SEASONS, cloudFactor, Settings, Tariff, simulate, runDay, totalsUpTo, STEPS, DT, netCost, chargeRate, windowLabel, hourLabel, windowOf, withTimer } from './sim';

export type Prices = { solarPerKw: number; battPerKwh: number; inverterPerKw: number; escalation: number; usageGrowth: number; panelW: number };
export const DEFAULT_PRICES: Prices = { solarPerKw: 1000, battPerKwh: 1100, inverterPerKw: 250, escalation: 3, usageGrowth: 2, panelW: 475 };
export type Home = { existingPv: number; existingBatt: number; loadScale: number[]; tariff: Tariff };

/** Smallest new solar system we'll recommend (kW). Systems are built from whole panels, so with 475 W panels this is 8 panels (3.8 kW). */
export const MIN_NEW_PV = 3.6;
/** Usable battery sizes (kWh) we recommend: 9.6–25.6 in 3.2 kWh steps, plus 16–48 in 8 kWh steps — together they give finer sizing at the small end and still reach 48 kWh. */
export const BATTERY_SIZES = [9.6, 12.8, 16, 19.2, 22.4, 24, 25.6, 32, 40, 48];
/** In 3-phase homes, batteries over this size step up to a 20 kW inverter. */
export const THREE_PHASE_CAP = 24;

/** Inverter for a battery size: 10 kW on single-phase; 3-phase steps up to 20 kW above 24 kWh. (No battery: size doesn't matter.) */
export const inverterFor = (cap: number, threePhase: boolean) => (cap <= 0 ? 5 : threePhase && cap > THREE_PHASE_CAP + 1e-6 ? 20 : 10);

/** Panel size in kW. */
export const panelKw = (p: Prices) => Math.max(0.1, p.panelW / 1000);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** New-solar sizes in whole panels, from MIN_NEW_PV up. Existing + new can't exceed 13.3 kW without a battery, or 15 kW with one. */
export function pvSizes(existingPv: number, p: Prices, hasBattery: boolean): number[] {
  const pk = panelKw(p);
  const out: number[] = [];
  for (let n = Math.ceil(MIN_NEW_PV / pk - 1e-9); n <= Math.floor((maxPv(hasBattery) - existingPv) / pk + 1e-9); n++) out.push(r3(n * pk));
  return out;
}
/** Next size down / up from a battery size (0 = no battery). */
export function neighbourCaps(cap: number) {
  const sizes = [0, ...BATTERY_SIZES];
  return { lower: [...sizes].reverse().find((c) => c < cap - 1e-6), higher: sizes.find((c) => c > cap + 1e-6) };
}
export const fmtKw = (v: number) => `${+v.toFixed(2)}`;
/** Typical warranty: at least 70% of capacity after 10 years. */
export const WARRANTY_HEALTH = 0.7;
const CAL_FADE = 0.01; // %/yr lost to age alone
const CYCLE_FADE = 0.02 / 365; // per full cycle — 1 cycle/day reaches the 70% warranty floor at 10 years
const PANEL_WEAR = 0.995; // panels lose ~0.5%/yr
const OLD_BATT_HEALTH = 0.8; // an existing battery is already partway through its life

/** Remaining capacity share after `years` at `cyclesYr` full cycles a year — bigger batteries cycle less and fade slower. */
export function batteryHealth(cyclesYr: number, years: number) {
  return Math.max(WARRANTY_HEALTH, 1 - years * (CAL_FADE + cyclesYr * CYCLE_FADE));
}

export type Year = {
  cost: number; selfPct: number; gridChargeKwh: number; gridChargeCost: number;
  peakKwh: number; fillSeasons: number; winterSelfPct: number; battKwh: number;
};

const CLOUDY_SHARE: Record<string, number> = { summer: 0.4, autumn: 0.3, winter: 0.2, spring: 0.25 };

/** Each season is a run of sunny and overcast days in a row, with the battery carried from one day to the next —
 *  so a bigger battery can bank surplus from sunny days for cloudy ones. */
export function annual(s: Settings): Year {
  const y: Year = { cost: 0, selfPct: 0, gridChargeKwh: 0, gridChargeCost: 0, peakKwh: 0, fillSeasons: 0, winterSelfPct: 0, battKwh: 0 };
  const N = 8;
  for (const season of SEASONS) {
    const share = CLOUDY_SHARE[season.key];
    const cloudyN = Math.max(1, Math.round(share * N));
    const days = Array.from({ length: N }, (_, i) => (Math.floor((i + 1) * cloudyN / N) > Math.floor(i * cloudyN / N) ? 75 : 0));
    // the clear-day level that makes sunny and overcast days together average the season's figure exactly (so the year averages 4.2)
    const sunHours = season.sun / (days.reduce((a, c) => a + cloudFactor(season.key, c), 0) / N);
    let soc = s.cap * 0.5;
    let cloudyFull = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const cloud of days) {
        const steps = runDay({ ...s, cloud, sunHours, season: season.key }, soc);
        const last = steps[STEPS - 1];
        soc = last.socOld + last.socSun + last.socGrid;
        if (pass === 0) continue;
        const t = totalsUpTo(steps, STEPS - 1, s.tariff);
        const w = 1 / (N * 4);
        const self = t.load > 0 ? (t.load - t.gridHome - t.battGrid) / t.load : 0;
        y.cost += netCost(t) * 365 * w;
        y.selfPct += self * 100 * w;
        y.gridChargeKwh += t.chargeGrid * w;
        y.gridChargeCost += t.gridChargeCost * 365 * w;
        y.peakKwh += t.byPeriod.peak * w;
        y.battKwh += (t.battSun + t.battOld + t.battGrid) * w;
        if (cloud > 0 && s.cap > 0 && t.maxSoc >= s.cap * 0.97) cloudyFull = true;
        if (season.key === 'winter') y.winterSelfPct += (self * 100) / N;
      }
    }
    if (cloudyFull) y.fillSeasons++;
  }
  return y;
}

export type Config = { newPv: number; cap: number; inverter: number; gridCharge: boolean; exportLimit?: number; threePhase?: boolean };
export type Option = Year & Config & {
  panelKw: number; upfront: number; yearlySaving: number; saving10: number; payback: number; tenYear: number; roi: number;
  cyclesYr: number; health10: number; years: number[]; cost10: number;
};
type Baselines = { y1: Year; y10: Year };

const baseSettings = (h: Home, tariff: Tariff): Settings =>
  ({ existingPv: h.existingPv, newPv: 0, cap: h.existingBatt, cloud: 0, gridCharge: false, inverter: 5, loadScale: h.loadScale, tariff });

/** Year-10 household: usage has grown, panels have worn, and batteries have faded. */
function year10(h: Home, prices: Prices, s: Settings, newCapHealth: number): Settings {
  const g = Math.pow(1 + prices.usageGrowth / 100, 9);
  const wear = Math.pow(PANEL_WEAR, 9);
  const newCap = Math.max(0, s.cap - h.existingBatt);
  return {
    ...s, loadScale: h.loadScale.map((x) => x * g), existingPv: s.existingPv * wear, newPv: s.newPv * wear,
    cap: Math.min(s.cap, h.existingBatt) * OLD_BATT_HEALTH + newCap * newCapHealth,
  };
}

export function baselines(h: Home, prices: Prices, tariff = h.tariff): Baselines {
  // today's arrangement: any controlled load stays on its own tariff, so that moving it to a timer counts as part of the saving
  const b = baseSettings(h, withTimer(tariff, false));
  return { y1: annual(b), y10: annual(year10(h, prices, b, 1)) };
}

/**
 * Sliding scale for the installed battery price (after rebates). `prices.battPerKwh` is the rate at 9 kWh ($1,100/kWh by default);
 * the rate then falls in a straight line to $750/kWh at 48 kWh (750/1100 of the 9 kWh rate). Below 9 kWh it stays at the 9 kWh
 * rate and above 48 kWh at the 48 kWh rate. Editing the 9 kWh rate in Assumptions moves the whole scale in proportion.
 */
export const BATT_SCALE_MIN_KWH = 9;
export const BATT_SCALE_MAX_KWH = 48;
export const BATT_RATE_MIN = 1100; // $/kWh at BATT_SCALE_MIN_KWH
export const BATT_RATE_MAX = 750; // $/kWh at BATT_SCALE_MAX_KWH
export const battDiscount = (kWh: number) => {
  const t = Math.min(1, Math.max(0, (kWh - BATT_SCALE_MIN_KWH) / (BATT_SCALE_MAX_KWH - BATT_SCALE_MIN_KWH)));
  return 1 - t * (1 - BATT_RATE_MAX / BATT_RATE_MIN);
};
/** Per-kWh rate at a given battery size for the chosen 9 kWh rate. */
export const battRate = (prices: Prices, kWh: number) => prices.battPerKwh * battDiscount(kWh);
export function costOf(h: Home, prices: Prices, c: Config) {
  const newCap = Math.max(0, c.cap - h.existingBatt);
  return c.newPv * prices.solarPerKw + newCap * prices.battPerKwh * battDiscount(newCap)
    + (c.cap > h.existingBatt ? Math.max(0, c.inverter - 10) * prices.inverterPerKw : 0);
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
function project(h: Home, prices: Prices, base: Baselines, s: Settings, r1: Year, upfront: number): Option {
  const cyclesYr = s.cap > 0 ? (r1.battKwh * 365) / s.cap : 0;
  const health10 = s.cap > h.existingBatt ? batteryHealth(cyclesYr, 10) : 1;
  const r10 = annual(year10(h, prices, s, batteryHealth(cyclesYr, 9)));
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
export function evaluate(h: Home, prices: Prices, c: Config, tariff: Tariff) {
  const base = baselines(h, prices, tariff);
  const s: Settings = { ...baseSettings(h, tariff), ...c };
  return { o: project(h, prices, base, s, annual(s), costOf(h, prices, c)), baseline: base.y1 };
}

/** What moving the controlled load to a daytime timer is worth with one particular system: the same system with the timer on, less with it off ($ a year, and over ten years). */
export function timerValue(h: Home, prices: Prices, c: Config, tariff: Tariff) {
  const off = evaluate(h, prices, c, withTimer(tariff, false)).o;
  const on = evaluate(h, prices, c, withTimer(tariff, true)).o;
  return { yearly: on.yearlySaving - off.yearlySaving, ten: on.tenYear - off.tenYear };
}

export type PickKey = 'payback' | 'independence' | 'roi';
/** One recommended system. If the same system wins more than one measure it appears once, with all its labels (`keys`). */
export type Pick = { key: PickKey; keys: PickKey[]; label: string; blurb: string; o: Option };
const sameSystem = (a: Option, b: Option) => Math.abs(a.newPv - b.newPv) < 1e-6 && Math.abs(a.cap - b.cap) < 1e-6 && a.inverter === b.inverter && a.gridCharge === b.gridCharge;

export function optimise(h: Home, prices: Prices, gridCharge: boolean, threePhase = false) {
  // the 5 kW export limit applies to single-phase homes; 3-phase homes can export more
  const base = { ...baseSettings(h, h.tariff), exportLimit: threePhase ? 15 : 5, threePhase };
  const bl = baselines(h, prices);
  const night = nightUse(h);
  const exporting = h.existingPv > 0 && simulate({ ...base, cap: h.existingBatt }).reduce((a, st) => a + st.exportKw * DT, 0) > 0.5;
  const minCap = night * BATT_HEADROOM;
  const allCaps = BATTERY_SIZES.filter((c) => c > h.existingBatt + 1e-6);
  const sized = allCaps.filter((c) => c >= minCap - 1e-6);
  const caps = [h.existingBatt, ...(sized.length ? sized : allCaps.slice(-1))];
  // solar comes in whole panels; going over 13.3 kW in total (up to 15 kW) needs a battery in the system
  // a battery can't be installed without solar: with no existing solar, every battery comes with at least the minimum new system
  const pvNoBatt = [0, ...pvSizes(h.existingPv, prices, false)];
  const pvWithBatt = [...(h.existingPv > 0 ? [0] : []), ...pvSizes(h.existingPv, prices, true)];
  // pass 1: year-one savings for every combination
  const quick: { s: Settings; r: Year; upfront: number; score: number }[] = [];
  for (const cap of caps) {
    const inverter = inverterFor(cap, threePhase);
    for (const newPv of cap > 0 ? pvWithBatt : pvNoBatt) {
      if (newPv === 0 && cap === h.existingBatt) continue;
      // already exporting: extra panels alone would mostly export at the low feed-in rate — only offer them with a battery
      if (exporting && newPv > 0 && cap === h.existingBatt) continue;
      const s = { ...base, newPv, cap, inverter, gridCharge };
      const r = annual(s);
      const upfront = costOf(h, prices, s);
      quick.push({ s, r, upfront, score: (bl.y1.cost - r.cost) * 9.5 - upfront });
    }
  }
  // pass 2: full 10-year projection for the strongest candidates
  quick.sort((a, b) => b.score - a.score);
  const pick = [
    ...quick.slice(0, 24),
    ...[...quick].sort((a, b) => a.upfront / Math.max(1, bl.y1.cost - a.r.cost) - b.upfront / Math.max(1, bl.y1.cost - b.r.cost)).slice(0, 5),
    ...[...quick].sort((a, b) => b.r.selfPct - a.r.selfPct || a.upfront - b.upfront).slice(0, 6),
  ];
  const all = [...new Set(pick)].map((q) => project(h, prices, bl, q.s, q.r, q.upfront));
  all.sort((a, b) => b.tenYear - a.tenYear || a.upfront - b.upfront);
  const top = all[0];
  // best overall: strongest 10-year return; among near-ties (within 2%) take the one with the smallest outlay
  const best = all.filter((o) => o.tenYear >= top.tenYear - Math.abs(top.tenYear) * 0.02).sort((a, b) => a.upfront - b.upfront)[0];
  const paying = all.filter((o) => o.yearlySaving > 0);
  const fastest = [...paying].sort((a, b) => a.payback - b.payback || a.upfront - b.upfront)[0] ?? best;
  // independence: the most self-powered option that still pays for itself within ten years (if any does), never with a smaller
  // battery than the other picks. Systems within 1 point of the top self-powered score count as tied, and the cheapest of them wins.
  const minIndepCap = Math.max(fastest.cap, best.cap);
  const earning = all.filter((o) => o.tenYear > 0);
  const indepPool = (earning.length ? earning : all).filter((o) => o.cap >= minIndepCap);
  const topSelf = Math.max(...indepPool.map((o) => o.selfPct), 0);
  const independence = indepPool.filter((o) => o.selfPct >= topSelf - 1).sort((a, b) => a.upfront - b.upfront || b.selfPct - a.selfPct)[0] ?? best;
  const raw: { key: PickKey; label: string; blurb: string; o: Option }[] = [
    { key: 'payback', label: 'Fastest payback', blurb: 'Smallest outlay for the quickest return of your money.', o: fastest },
    { key: 'independence', label: 'Greatest energy independence', blurb: 'Covers the most of your own use from sun and battery.', o: independence },
    { key: 'roi', label: 'Best 10-year return & overall', blurb: 'Strongest net value over ten years — our overall pick.', o: best },
  ];
  // no duplicate cards: when one system wins several measures, show it once with every label
  const picks: Pick[] = [];
  for (const p of raw) {
    const dup = picks.find((x) => sameSystem(x.o, p.o));
    if (dup) {
      dup.keys.push(p.key);
      dup.label = `${dup.label} · ${p.label}`;
      dup.blurb = 'One system leads on more than one measure.';
    } else picks.push({ ...p, keys: [p.key] });
  }
  return { best, baseline: bl.y1, picks, night, minCap };
}

/** Battery must cover evening + overnight use with spare room for cloudy days, growth and fade. */
export const BATT_HEADROOM = 1.3;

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
  out.push(`The battery buys about ${b.gridChargeKwh.toFixed(1)} kWh a day from the grid between ${hourLabel(w.start)} and ${hourLabel(w.end)} at ${rate}c/kWh — roughly $${Math.round(b.gridChargeCost)} a year. After ~8% battery losses that energy effectively costs ${(rate / 0.92).toFixed(1)}c, versus ${peak}c at peak.`);
  const dPv = b.newPv - a.newPv;
  out.push(`New solar at $${solarPerKw}/kW makes about ${(SUN_HOURS * 3650).toLocaleString()} kWh per kW over 10 years — roughly ${((solarPerKw / (SUN_HOURS * 3650)) * 100).toFixed(1)}c/kWh before wear and losses — versus ${rate}c/kWh from the grid window with no outlay. So panels are only added where they offset daytime and shoulder/peak use, not to fill the battery.`);
  out.push(`Outlay: ${b.upfront < a.upfront ? `$${Math.round(a.upfront - b.upfront).toLocaleString()} less` : `$${Math.round(b.upfront - a.upfront).toLocaleString()} more`} up front ($${Math.round(b.upfront).toLocaleString()} vs $${Math.round(a.upfront).toLocaleString()}), paying back in ${b.payback.toFixed(1)} vs ${a.payback.toFixed(1)} years.`);
  if (dPv < -0.3) out.push(`You need ${Math.abs(dPv).toFixed(1)} kW less new solar: the panels no longer have to fill the battery on their own, so they're sized for daytime use instead.`);
  else if (dPv > 0.3) out.push(`It still pays to add ${dPv.toFixed(1)} kW more solar — extra panels keep earning on daytime use and exports even with grid top-ups.`);
  else out.push('Solar sizing barely changes — the panels are already sized around your daytime use and exports rather than battery filling.');
  const dCap = b.cap - a.cap;
  if (dCap > 1) out.push(`A bigger battery (${b.cap.toFixed(0)} vs ${a.cap.toFixed(0)} kWh) becomes worthwhile because it can be reliably filled with cheap midday power, even on cloudy or winter days, then cover evening peak-rate use.`);
  else if (dCap < -1) out.push(`A smaller battery (${b.cap.toFixed(0)} vs ${a.cap.toFixed(0)} kWh) is enough because it's topped up every afternoon instead of needing spare capacity for low-sun days.`);
  else out.push('Battery size stays about the same; the top-up mainly makes it fill more reliably.');
  out.push(`On overcast days the battery still fills in ${b.fillSeasons} of 4 seasons with top-ups, versus ${a.fillSeasons} of 4 on solar alone.`);
  if (rate >= peak * 0.85) out.push(`Heads-up: your window rate (${rate}c) is close to your peak rate (${peak}c), so grid charging barely beats just buying at peak.`);
  return out;
}
