import { Bill, Calibration, billLines, useKeys } from './bill';
import { Home, Prices, evaluate, fmtKw, nightUse, panelKw } from './optimise';
import { PERIOD_META, Period, Settings, chargeRate, dollars, hourLabel, windowLabel } from './sim';
import type { Uplift } from './plans';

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
    dailyUsageKwh: fin(calib.totals.load),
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

/** Plain-text summary of everything the visitor entered and was shown — goes into the CRM lead's notes. */
export function buildLeadNotes(p: { bill: Bill; calib: Calibration; home: Home; prices: Prices; rec: Settings; cur: Settings; uplift?: Uplift | null }) {
  const { bill, calib, home, prices, rec, cur, uplift } = p;
  const t = bill.tariff;
  const b = billLines(bill);
  const days = Math.max(1, bill.days);
  const pc = calib.totals;
  const tweaked = JSON.stringify(cfg(rec)) !== JSON.stringify(cfg(cur)) || rec.existingPv !== cur.existingPv || JSON.stringify(rec.tariff) !== JSON.stringify(cur.tariff);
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
    bill.existingPv > 0 ? `- Existing solar ${n1(bill.existingPv)} kW · exported ${Math.round(bill.exported)} kWh @ ${t.feedIn}c/kWh` : '- No existing solar',
    '',
    'ENERGY PROFILE (typical day, replicated from the bill)',
    `- Home uses ${n1(pc.load)} kWh/day: ${n1(pc.gridHome)} from the grid, ${n1(pc.sunHome)} from existing solar; exports ${n1(pc.exportE)} kWh/day`,
    `- Evening and overnight use (3pm–7am): ${n1(nightUse(home))} kWh/day`,
    `- Current electricity cost: about ${dollars((b.total / days) * 365)} a year`,
    '',
    systemBlock('RECOMMENDED SYSTEM', rec, home, prices),
    ...(tweaked ? ['', systemBlock('SYSTEM THE VISITOR CHOSE (tweaked in the day explorer)', cur, home, prices)] : []),
    ...(uplift ? ['', 'PLAN PREVIEW (shown to the visitor with the specifics blurred)', uplift.better
      ? `- On a battery-friendly plan (free midday power) the preview showed, against their current plan: ${uplift.wins.map((w) => `${w.pct}% ${w.label}`).join(', ')}`
      : '- On a battery-friendly plan the preview looked about the same as their current plan'] : []),
    '',
    `ASSUMPTIONS: solar $${prices.solarPerKw}/kW and battery $${prices.battPerKwh}/kWh after rebates; power prices +${prices.escalation}%/yr; usage +${prices.usageGrowth}%/yr.`,
    'NOT YET SPECIFIED: electricity plan, battery brand, and installer-specific costs for that brand.',
  ];
  return lines.join('\n');
}
