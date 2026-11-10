import { Bill, Calibration, billLines, useKeys } from '../lib/bill';
import { Home, Prices, battRate, evaluate, fmtKw, nightUse, panelKw } from './optimise';
import { PERIOD_META, Period, Settings, chargeRate, dollars, hourLabel, isTweaked, windowLabel } from '../lib/sim';
import { PREVIEW_PLAN } from './plans';
import type { PlanFigures, Uplift } from './plans';

/** e.g. "4pm–9pm" — the hours marked as one bracket (a run that crosses midnight is joined up). */
function hoursText(hours: Period[], p: Period) {
  const runs: [number, number][] = [];
  let start = -1;
  for (let h = 0; h <= 24; h++) {
    const on = h < 24 && hours[h] === p;
    if (on && start < 0) start = h;
    if (!on && start >= 0) { runs.push([start, h]); start = -1; }
  }
  if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === 24) { const last = runs.pop()!; runs[0] = [last[0], runs[0][1]]; }
  return runs.map(([a, b]) => `${hourLabel(a)}–${hourLabel(b)}`).join(', ') || 'none';
}

const cfg = (s: Settings) => ({ newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase });
const n1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '0.0');

function systemBlock(title: string, s: Settings, home: Home, prices: Prices) {
  const o = evaluate({ ...home, existingPv: s.existingPv }, prices, cfg(s), s.tariff).o;
  const panels = Math.round(o.newPv / panelKw(prices));
  return [
    `${title}`,
    `- ${o.newPv > 0 ? `+${fmtKw(o.newPv)} kW solar (${panels} × ${prices.panelW} W panels)` : 'No new solar'}, ${o.cap > 0 ? `${fmtKw(o.cap)} kWh battery, ${o.inverter} kW inverter` : 'no battery'}${s.threePhase ? ', 3-phase' : ''}`,
    `- Electricity plan: ${o.gridCharge ? `modelled with grid charging ${windowLabel(s.tariff)} at ${chargeRate(s.tariff)}c/kWh${s.tariff.freeCapKwh ? `, first ${s.tariff.freeCapKwh} kWh/day` : ''}` : 'modelled on the visitor’s current plan, battery filled from their own panels (a different plan is still to be chosen)'}`,
    `- Upfront ${dollars(o.upfront)} after rebates · saves ${dollars(o.yearlySaving)} in year 1 · payback ${o.payback < 50 ? `${o.payback.toFixed(1)} yrs` : '10+ yrs'} · 10-year net ${dollars(o.tenYear)} (ROI ${Math.round(o.roi)}%)`,
  ].join('\n');
}

const fin = (v: number, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : 0);

/** The figures the CRM portal's energy simulator reads, in the units the CRM expects (daily kWh, $/kWh, $/day, 91-day quarter). */
export function buildLeadEnergy(p: { bill: Bill; calib: Calibration; rec: Settings; cur: Settings }) {
  const { bill, calib, rec, cur } = p;
  const t = bill.tariff;
  const days = Math.max(1, bill.days);
  const b = billLines(bill);
  const tou = t.mode === 'tou';
  const perDay = (k: 'peak' | 'shoulder' | 'offpeak') => fin(bill.use[k] / days);
  const flatRate = fin(t.flat / 100, 4);
  const hasPv = bill.existingPv > 0;
  return {
    // the whole home's daily use, as the bill's average daily use: the main meter plus any controlled load on its own circuit
    dailyUsageKwh: fin(calib.totals.load + (bill.controlled && bill.controlled.kWh > 0 ? bill.controlled.kWh / days : 0)),
    quarterlyBill: fin((b.total / days) * 91, 0),
    tariffType: tou ? ('TOU' as const) : ('Flat' as const),
    ...(tou ? { peakUsageKwh: perDay('peak'), shoulderUsageKwh: perDay('shoulder'), offPeakUsageKwh: perDay('offpeak') } : {}),
    peakRate: tou ? fin(t.peak / 100, 4) : flatRate,
    shoulderRate: tou ? fin(t.shoulder / 100, 4) : flatRate,
    offPeakRate: tou ? fin(t.offpeak / 100, 4) : flatRate,
    dailySupplyCharge: fin(t.supply / 100),
    dailyElectricityCost: fin(b.total / days),
    existingSolar: hasPv,
    ...(hasPv ? { existingSystemSize: String(fin(bill.existingPv, 1)), estimatedProductionKwh: fin(calib.totals.pv), exportToGridKwh: fin(calib.totals.exportE) } : {}),
    batteryInterest: rec.cap > 0 || cur.cap > 0,
  };
}

type SolutionFig = {
  newPvKw: number; panels: number; panelW: number; batteryKwh: number; inverterKw: number;
  upfront: number; yearlySaving: number; paybackYears: number | null; tenYear: number; roiPct: number; selfPct: number;
};
const solFig = (f: PlanFigures): SolutionFig => ({
  newPvKw: fin(f.newPv, 3), panels: Math.round(f.newPv / f.panelKw), panelW: Math.round(f.panelKw * 1000),
  batteryKwh: fin(f.cap, 1), inverterKw: f.inverter, upfront: Math.round(f.upfront), yearlySaving: Math.round(f.yearlySaving),
  paybackYears: f.payback < 50 ? fin(f.payback, 1) : null, tenYear: Math.round(f.tenYear), roiPct: Math.round(f.roi), selfPct: Math.round(f.selfPct),
});

/**
 * The unlocked solution saved with the visitor's Portal: the system they chose on their own plan, plus — when the plan preview has
 * run — the same search on a battery-friendly plan with the figures behind the percentages the free pages showed.
 */
export function buildLeadSolution(p: { bill?: Bill; home: Home; prices: Prices; rec: Settings; cur?: Settings; uplift?: Uplift | null }) {
  const { home, prices, rec, uplift } = p;
  // "Your solution" is the system the visitor ended with: the recommendation, or their tweaked version of it
  const mine = p.cur ?? rec;
  const o = evaluate({ ...home, existingPv: mine.existingPv }, prices, cfg(mine), mine.tariff).o;
  const system = solFig({
    newPv: o.newPv, panelKw: o.panelKw, cap: o.cap, inverter: o.inverter, upfront: o.upfront, yearlySaving: o.yearlySaving,
    payback: o.payback, tenYear: o.tenYear, roi: o.roi, selfPct: o.selfPct,
  });
  const f = uplift?.figures;
  return {
    preparedAt: new Date().toISOString(),
    billYear: f ? Math.round(f.billYear) : null,
    system,
    plan: uplift && f ? {
      windowStart: PREVIEW_PLAN.window.start,
      windowEnd: PREVIEW_PLAN.window.end,
      freeCapKwh: PREVIEW_PLAN.freeCapKwh,
      planSaving: Math.round(f.planSaving),
      better: uplift.better,
      wins: uplift.wins.map((w) => ({ key: w.key, label: w.label, pct: w.pct })),
      current: solFig(f.current),
      preview: solFig(f.plan),
    } : null,
    // what the planner worked from, so the Portal can re-run the same engine when a real battery and plan are chosen
    inputs: {
      // the bill itself, so the Portal's Complete Report can rebuild the full planner report (energy profile and all)
      ...(p.bill ? { bill: p.bill } : {}),
      home: { existingPv: home.existingPv, existingBatt: home.existingBatt, loadScale: home.loadScale.map((x) => fin(x, 4)), tariff: home.tariff },
      prices,
      rec: { ...cfg(rec), existingPv: rec.existingPv, tariff: rec.tariff },
      // the system the visitor ended with (the same as rec unless they tweaked it in the day explorer)
      cur: { ...cfg(mine), existingPv: mine.existingPv, tariff: mine.tariff },
    },
  };
}

/** Plain-text summary of everything the visitor entered and was shown — goes into the CRM lead's notes. */
export function buildLeadNotes(p: { bill: Bill; calib: Calibration; home: Home; prices: Prices; rec: Settings; cur: Settings; uplift?: Uplift | null }) {
  const { bill, calib, home, prices, rec, cur, uplift } = p;
  const t = bill.tariff;
  const b = billLines(bill);
  const days = Math.max(1, bill.days);
  const pc = calib.totals;
  const clKwhDay = bill.controlled && bill.controlled.kWh > 0 ? bill.controlled.kWh / days : 0; // on its own circuit, outside the simulated day
  const tweaked = isTweaked(rec, cur);
  const usage = b.lines.map((l) => `${PERIOD_META[l.key].label} ${Math.round(l.kWh)} kWh @ ${l.rate}c`).join(', ');
  const lines = [
    'WATTS BETTER PLANNER — ENERGY PROFILE & RECOMMENDATION',
    `Prepared ${new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    '',
    'BILL (as entered)',
    `- ${days}-day bill, ${bill.season}; ${t.mode === 'flat' ? 'single rate' : 'time of use'}`,
    `- Usage: ${usage}`,
    ...(t.mode === 'tou' ? [`- Time-of-use hours: peak ${hoursText(t.hours, 'peak')}; off-peak ${hoursText(t.hours, 'offpeak')}; shoulder ${hoursText(t.hours, 'shoulder')}`] : []),
    `- Supply charge ${t.supply}c/day · total from entered figures $${b.total.toFixed(2)}${bill.invoiceTotal ? ` (invoice total $${bill.invoiceTotal.toFixed(2)})` : ''}`,
    ...(bill.controlled ? [
      `- Controlled load: ${Math.round(bill.controlled.kWh)} kWh (${n1(bill.controlled.kWh / days)} kWh/day) @ ${bill.controlled.rate}c, plus ${bill.controlled.supply}c/day supply`,
      `- Controlled load choice in the planner: ${cur.tariff.controlled?.timer ? 'moved to a daytime timer to use solar (rate and supply charge stop; installer to confirm it is possible)' : 'left overnight on its own tariff'}`,
    ] : []),
    bill.existingPv > 0 ? `- Existing solar ${n1(bill.existingPv)} kW${bill.pvSizeEstimated ? ' (ESTIMATED: the visitor didn’t know their system size, so it was set to the smallest common size that could make their exports; confirm in the chat)' : ''} · exported ${Math.round(bill.exported)} kWh @ ${t.feedIn}c/kWh` : '- No existing solar',
    '',
    'ENERGY PROFILE (typical day, replicated from the bill)',
    `- Home uses ${n1(pc.load + clKwhDay)} kWh/day${clKwhDay > 0 ? ` (${n1(pc.load)} main meter + ${n1(clKwhDay)} controlled load)` : ''}: ${n1(pc.gridHome + clKwhDay)} from the grid${clKwhDay > 0 ? ' (including the controlled load)' : ''}, ${n1(pc.sunHome)} from existing solar; exports ${n1(pc.exportE)} kWh/day`,
    `- Evening and overnight use (3pm–7am): ${n1(nightUse(home))} kWh/day`,
    `- Current electricity cost: about ${dollars((b.total / days) * 365)} a year`,
    '',
    systemBlock('RECOMMENDED SYSTEM', rec, home, prices),
    ...(tweaked ? ['', systemBlock('SYSTEM THE VISITOR CHOSE (tweaked in the day explorer)', cur, home, prices)] : []),
    ...(uplift ? ['', 'PLAN PREVIEW (shown to the visitor with the specifics blurred)', uplift.better
      ? `- On a battery-friendly plan ($0 midday power) the preview showed, against their current plan: ${uplift.wins.map((w) => `${w.pct}% ${w.label}`).join(', ')}`
      : '- On a battery-friendly plan the preview looked about the same as their current plan'] : []),
    '',
    `ASSUMPTIONS: solar $${prices.solarPerKw}/kW up to 8 kW, $${Math.round(prices.solarPerKw * 920 / 950)}/kW to 10.5 kW, $${Math.round(prices.solarPerKw * 900 / 950)}/kW above; battery after rebates follows a straight-line total-price curve from $${Math.round(9 * battRate(prices, 9))} at 9 kWh to $${Math.round(48 * battRate(prices, 48))} at 48 kWh; power prices +${prices.escalation}%/yr; usage +${prices.usageGrowth}%/yr.`,
    'NOT YET SPECIFIED: electricity plan, battery brand, and installer-specific costs for that brand.',
  ];
  return lines.join('\n');
}
