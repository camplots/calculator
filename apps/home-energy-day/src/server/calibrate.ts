import { Bill, Calibration, UseKey, patternShape, tariffOf, useKeys } from '../lib/bill';
import { DT, INVERTER_AC_KW, SEASONS, STEPS, Settings, Step, loadAt, periodAt, priceAt, totalsUpTo } from './sim';
import { sunShare } from '../lib/sunShape';

const EXPORT_LIMIT_KW = 5;
const MATCH_TOLERANCE_KWH = 0.005;

function distribute(totalKwh: number, slots: number[], weights: number[], caps?: number[]) {
  const out = Array(weights.length).fill(0) as number[];
  let remaining = Math.max(0, totalKwh);
  let active = slots.filter((i) => weights[i] > 0 && (caps === undefined || caps[i] > 0));
  while (remaining > 1e-10 && active.length) {
    const weightTotal = active.reduce((sum, i) => sum + weights[i], 0);
    if (weightTotal <= 0) break;
    let allocated = 0;
    const next: number[] = [];
    for (const i of active) {
      const share = remaining * weights[i] / weightTotal;
      const room = caps ? Math.max(0, caps[i] - out[i]) : Infinity;
      const amount = Math.min(share, room);
      out[i] += amount;
      allocated += amount;
      if (room - amount > 1e-10) next.push(i);
    }
    if (allocated <= 1e-10) break;
    remaining -= allocated;
    active = next;
  }
  return { values: out, unallocated: remaining };
}

/**
 * Reconstruct a 480-point day from the measured meter totals. Imports are apportioned within each tariff bracket using a smooth
 * reference curve; measured exports are apportioned over available solar intervals. The bracket totals are preserved exactly where
 * physically possible. Nothing is moved into a single hour to force the model to mimic an unmeasured profile.
 */
export function calibrate(b: Bill): Calibration {
  const tariff = tariffOf(b);
  const keys = useKeys(tariff);
  const target = { flat: 0, peak: 0, shoulder: 0, offpeak: 0 } as Record<UseKey, number>;
  for (const key of keys) target[key] = b.use[key] / b.days;
  const exportTarget = b.existingPv > 0 ? b.exported / b.days : 0;
  const seasonSun = SEASONS.find((s) => s.key === b.season)!.sun;
  const dt = 24 / STEPS;
  const hours = Array.from({ length: STEPS }, (_, i) => i * dt);
  const solarPotential = hours.map((hour) => b.existingPv * seasonSun * sunShare(b.season, hour, hour + dt) / dt);
  const solarMade = solarPotential.map((kw) => Math.min(kw, INVERTER_AC_KW));
  const bracketAt = (hour: number): UseKey => tariff.mode === 'flat' ? 'flat' : periodAt(tariff, hour);
  const shape = hours.map((hour) => {
    const centre = hour + dt / 2;
    return tariff.mode === 'flat' ? patternShape(b.pattern ?? 'balanced', centre - 0.5) : loadAt(centre);
  });
  // Reserve the strongest solar intervals for exports first. This keeps net-meter imports and exports separate without inventing
  // minute-by-minute household spikes; the remaining bracket imports follow the smooth reference curve.
  const exportCaps = solarMade.map((kw) => Math.min(kw, EXPORT_LIMIT_KW) * dt);
  const exportSlots: number[] = [];
  let reservedExportCapacity = 0;
  const reserveCapacity = exportTarget > 0 ? Math.max(exportTarget * 8, exportTarget + 4) : 0;
  for (const i of hours.map((_, i) => i).sort((a, b) => solarMade[b] - solarMade[a])) {
    if (reservedExportCapacity >= reserveCapacity - 1e-10 || solarMade[i] <= 0) break;
    exportSlots.push(i);
    reservedExportCapacity += exportCaps[i];
  }
  const exportAllocation = distribute(exportTarget, exportSlots, solarMade, exportCaps);
  const reserved = new Set(exportSlots);
  const importedKwh = Array(STEPS).fill(0) as number[];
  for (const key of keys) {
    const slots = hours.map((hour, i) => bracketAt(hour) === key && !reserved.has(i) ? i : -1).filter((i) => i >= 0);
    const weights = shape.map((v, i) => slots.includes(i) ? v : 0);
    const allocated = distribute(target[key], slots, weights);
    allocated.values.forEach((kwh, i) => { importedKwh[i] += kwh; });
  }

  const exportKwh = exportAllocation.values;

  const steps: Step[] = hours.map((hour, i) => {
    const gridHome = importedKwh[i] / dt;
    const exportKw = exportKwh[i] / dt;
    const sunHome = Math.max(0, solarMade[i] - exportKw);
    const load = sunHome + gridHome;
    return {
      hour, pv: solarMade[i], solarMade: solarMade[i], solarPotential: solarPotential[i], load,
      sunHome, battSun: 0, battOld: 0, battGrid: 0, gridHome,
      exportKw, curtailed: 0, chargeSun: 0, chargeGrid: 0, clipped: Math.max(0, solarPotential[i] - solarMade[i]),
      socOld: 0, socSun: 0, socGrid: 0, price: priceAt(tariff, hour), efficiencyLoss: 0,
    };
  });
  const totals = totalsUpTo(steps, steps.length - 1, tariff);
  const model = { flat: 0, peak: 0, shoulder: 0, offpeak: 0 } as Record<UseKey, number>;
  if (tariff.mode === 'flat') model.flat = totals.gridHome;
  else for (const step of steps) model[periodAt(tariff, step.hour)] += step.gridHome * dt;

  const unmatched: string[] = keys.filter((key) => Math.abs(model[key] - target[key]) > MATCH_TOLERANCE_KWH);
  if (exportAllocation.unallocated > MATCH_TOLERANCE_KWH) unmatched.push('exports');
  const loadProfileKw = steps.map((step) => step.load);
  const loadScale = Array(24).fill(1) as number[];
  const settings: Settings = {
    existingPv: b.existingPv, newPv: 0, cap: b.existingBatt, gridCharge: false, inverter: 10,
    loadScale, loadProfileKw, sunHours: seasonSun, season: b.season, tariff,
  };
  return {
    loadScale, loadProfileKw, steps, totals, settings, target, model,
    exportTarget, exportModel: totals.exportE, unmatched,
    modelNotes: b.existingBatt > 0 ? ['The bill does not show the existing battery’s three-minute charging and discharging, so those battery flows are not inferred.'] : [],
  };
}
