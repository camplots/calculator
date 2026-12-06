import { describe, expect, test } from 'bun:test';
import { billLines, feedInCredit } from '../src/lib/bill';
import type { Bill } from '../src/lib/bill';
import { BATTERY_SIZES, modeledSelfPoweredLabel, solarSuppliedSharePercent, type Home, type Prices } from '../src/lib/types';
import { DEFAULT_HOURS, SEASONS, SUN_HOURS, netCost, simulate, totalsSeries, totalsUpTo, type Settings, type Tariff } from '../src/server/sim';
import { calibrate } from '../src/server/calibrate';
import { annual, batteryHealth, costOf, DEFAULT_PRICES, optimise, project, projectionBaselines } from '../src/server/optimise';
import { buildExplorerDay, buildPlannerReplay } from '../src/server/replay';

const tou = (over: Partial<Tariff> = {}): Tariff => ({
  mode: 'tou', flat: 30, peak: 28.5, shoulder: 30, offpeak: 14.5,
  hours: [...DEFAULT_HOURS], feedIn: 3, supply: 89, ...over,
});
const settings = (coarse = false): Settings => ({
  existingPv: 8, newPv: 2.85, cap: 12.8, gridCharge: false, inverter: 10,
  loadScale: Array(24).fill(1), sunHours: 3.36, season: 'winter', tariff: tou(), coarse,
});
const close = (a: number, b: number, digits = 7) => expect(a).toBeCloseTo(b, digits);

describe('energy accounting', () => {
  test('solar-supplied display never presents a modeled estimate as complete independence', () => {
    expect(modeledSelfPoweredLabel(100)).toBe('>99%');
    expect(modeledSelfPoweredLabel(99.9)).toBe('>99%');
    expect(modeledSelfPoweredLabel(87.9)).toBe('87%');
  });

  test('Brisbane seasonal yields average 4.2 kWh per kW per day (42 kWh/day for 10 kW before system limits)', () => {
    const annualAverage = SEASONS.reduce((sum, season) => sum + season.sun, 0) / SEASONS.length;
    close(annualAverage, SUN_HOURS, 10);
    close(10 * annualAverage, 42, 10);
  });

  test('a 10 kW array reports 42 kWh/day of panel-side potential before inverter/export limits', () => {
    const system: Settings = {
      existingPv: 10, newPv: 0, cap: 0, gridCharge: false, inverter: 5,
      loadScale: Array(24).fill(0), sunHours: SUN_HOURS, tariff: tou({ supply: 0 }),
    };
    const steps = simulate(system);
    const totals = totalsUpTo(steps, steps.length - 1, system.tariff);
    close(totals.pv + totals.clipped + totals.curtailed, 42, 7);
    expect(totals.clipped + totals.curtailed).toBeGreaterThan(0);
  });

  test('each interval accounts for all household demand and all available solar', () => {
    const s = settings();
    const steps = simulate(s);
    for (const x of steps) {
      close(x.load, x.sunHome + x.battSun + x.battOld + x.battGrid + x.gridHome);
      close(x.solarPotential, x.solarMade + x.curtailed + x.clipped);
      close(x.solarMade, x.sunHome + x.chargeSun + x.exportKw);
    }
    const day = totalsUpTo(steps, steps.length - 1, s.tariff);
    close(day.pv + day.curtailed + day.clipped, (s.existingPv + s.newPv) * s.sunHours!);
  });

  test('system simulation applies the entered two-stage feed-in rate to exports', () => {
    const tariff = tou({ mode: 'flat', feedIn: 60, feedInTier: { firstKwh: 0.25, rate2: 6 }, supply: 0 });
    const system: Settings = {
      existingPv: 1, newPv: 0, cap: 0, gridCharge: false, inverter: 5,
      loadScale: Array(24).fill(0), sunHours: 3.36, season: 'winter', tariff,
    };
    const steps = simulate(system);
    const totals = totalsUpTo(steps, steps.length - 1, tariff);
    close(totals.exportE, 3.36, 2);
    close(totals.exportCredit, 0.25 * 0.60 + (3.36 - 0.25) * 0.06, 5);
  });

  test('bill values from the supplied EnergyAustralia example reproduce daily bracket costs', () => {
    const bill: Bill = {
      days: 94, season: 'winter', tariff: tou({
        hours: Array.from({ length: 24 }, (_, h) => h >= 16 && h < 21 ? 'peak' : 'offpeak'),
        peak: 28.5, offpeak: 14.5, supply: (83.66 * 100) / 94, feedIn: 60,
        feedInTier: { firstKwh: 0.70213, rate2: 6 },
      }),
      use: { flat: 0, peak: 526, shoulder: 0, offpeak: 413 },
      exported: 66, existingPv: 8, invoiceTotal: null, hasSolar: true,
    };
    const lines = billLines(bill);
    const peak = lines.lines.find((x) => x.key === 'peak')!;
    const offpeak = lines.lines.find((x) => x.key === 'offpeak')!;
    close(peak.cost / bill.days, (526 / 94 * 28.5) / 100);
    close(offpeak.cost / bill.days, (413 / 94 * 14.5) / 100);
    close(lines.supply, 83.66);
    close(lines.supply / bill.days, 83.66 / 94);
    close(lines.total, 253.855);
    const exportedPerDay = bill.exported / bill.days;
    close(feedInCredit(bill.tariff, exportedPerDay), Math.min(exportedPerDay, 0.70213) * 0.60 + Math.max(0, exportedPerDay - 0.70213) * 0.06);
  });

  test('annual calculations price imports in each entered time-of-use bracket', () => {
    const tariff = tou({ peak: 40, shoulder: 30, offpeak: 10, supply: 0, feedIn: 0 });
    const system: Settings = {
      existingPv: 0, newPv: 0, cap: 0, gridCharge: false, inverter: 5,
      loadProfileKw: Array(480).fill(1), tariff,
    };
    const totals = totalsUpTo(simulate(system), 479, tariff);
    close(totals.byPeriod.peak, 5, 6);
    close(totals.byPeriod.shoulder, 14, 6);
    close(totals.byPeriod.offpeak, 5, 6);
    close(totals.byPeriodCost.peak, 2.00, 6);
    close(totals.byPeriodCost.shoulder, 4.20, 6);
    close(totals.byPeriodCost.offpeak, 0.50, 6);
    close(netCost(totals), 6.70, 6);
    close(annual(system, false).cost, 6.70 * 365, 6);
  });

  test('grid-origin battery output and unknown carry-in are excluded from the solar-supplied share', () => {
    expect(solarSuppliedSharePercent({ load: 20, gridHome: 3, battGrid: 5, battOld: 4 })).toBeCloseTo(40, 7);
    expect(solarSuppliedSharePercent({ load: 0, gridHome: 0, battGrid: 0, battOld: 0 })).toBe(0);
  });

  test('the bill calibration preserves the bracket kWh and makes panel energy destinations inspectable', () => {
    const bill: Bill = {
      days: 94, season: 'winter', tariff: tou({
        hours: Array.from({ length: 24 }, (_, h) => h >= 16 && h < 21 ? 'peak' : 'offpeak'),
        feedIn: 60, feedInTier: { firstKwh: 0.70213, rate2: 6 },
      }),
      use: { flat: 0, peak: 526, shoulder: 0, offpeak: 413 },
      exported: 66, existingPv: 8, invoiceTotal: null, hasSolar: true,
    };
    const calibrated = calibrate(bill);
    close(calibrated.model.peak, 526 / 94, 2);
    close(calibrated.model.offpeak, 413 / 94, 2);
    close(netCost(calibrated.totals), billLines(bill).total / bill.days, 2);
    const dt = 24 / calibrated.steps.length;
    const solarPotential = calibrated.steps.reduce((sum, s) => sum + s.solarPotential * dt, 0);
    close(solarPotential, 8 * calibrated.settings.sunHours!, 2);
    expect(calibrated.loadProfileKw).toHaveLength(480);
    close(calibrated.exportModel, 66 / 94, 7);
    expect(calibrated.unmatched).toEqual([]);
    for (const step of calibrated.steps) {
      close(step.load, step.sunHome + step.battSun + step.battOld + step.battGrid + step.gridHome);
      close(step.solarMade, step.sunHome + step.chargeSun + step.exportKw);
    }
    const maxJump = Math.max(...calibrated.loadProfileKw.map((v, i, values) => Math.abs(v - values[(i + 1) % values.length])));
    expect(maxJump).toBeLessThan(1);
  });
});

describe('battery fade follows equivalent full-cycle throughput', () => {
  test('half a full cycle per day loses 15% in ten years; a full cycle loses 30%', () => {
    expect(batteryHealth(365 / 2, 10)).toBeCloseTo(0.85, 10);
    expect(batteryHealth(365, 10)).toBeCloseTo(0.70, 10);
    expect(batteryHealth(0, 10)).toBe(1);
    expect(batteryHealth(365 * 2, 10)).toBe(0.70);
  });
});

describe('savings stay anchored to today’s bill', () => {
  test('year-10 comparison uses today’s bill and escalation changes savings cash flow only', () => {
    const home: Home = { existingPv: 0, loadScale: Array(24).fill(1), tariff: tou() };
    const system: Settings = {
      existingPv: 0, newPv: 3, cap: 0, gridCharge: false, inverter: 5,
      loadScale: home.loadScale, tariff: home.tariff,
    };
    const prices = { ...DEFAULT_PRICES, panelW: 500 };
    const baseline = projectionBaselines(home, prices);
    const upfront = costOf(home, prices, system);
    const yearOne = annual(system, true);
    const withoutEscalation = project(home, { ...prices, escalation: 0 }, baseline, system, yearOne, upfront, true);
    const withEscalation = project(home, { ...prices, escalation: 3 }, baseline, system, yearOne, upfront, true);

    expect(withEscalation.saving10).toBeCloseTo(baseline.y1.cost - withEscalation.cost10, 6);
    expect(withEscalation.saving10).toBeCloseTo(withoutEscalation.saving10, 6);
    expect(withEscalation.yearlySaving).toBeCloseTo(withoutEscalation.yearlySaving, 6);
    expect(withEscalation.years[0]).toBeCloseTo(withoutEscalation.years[0], 6);
    expect(withEscalation.years[9]).toBeCloseTo(withEscalation.saving10 * 1.03 ** 9, 6);
    expect(withEscalation.tenYear).not.toBeCloseTo(withoutEscalation.tenYear, 2);
    expect(withEscalation.roi).toBeCloseTo((withEscalation.tenYear / upfront) * 100, 6);
  });
});

describe('resolution-safe replay and recommendation coverage', () => {
  test('30-minute totals, playback and replay agree with the full-day bill', () => {
    const s = settings(true);
    const steps = simulate(s);
    const series = totalsSeries(steps, s.tariff);
    expect(steps).toHaveLength(48);
    close(series[48].supplyCost, s.tariff.supply / 100);
    close(series[48].clCost, 0);
    close(series[48].importCost, totalsUpTo(steps, 47, s.tariff).importCost);
    expect(series[48].byPeriod).toEqual(totalsUpTo(steps, 47, s.tariff).byPeriod);
    expect(series[48].byPeriodCost).toEqual(totalsUpTo(steps, 47, s.tariff).byPeriodCost);
    const replay = buildExplorerDay(s);
    close(replay.daily.supplyCost, s.tariff.supply / 100);
    expect(replay.playbackTotals).toHaveLength(49);
    const planner = buildPlannerReplay(s);
    expect(planner.steps).toHaveLength(48);
    expect(planner.version).toBe(1);
    expect(planner.stepMinutes).toBe(30);
    expect(planner.steps[0].hour).toBe(7);
  });

  test('recommendations preserve one actual optimiser result for each of the four goals', () => {
    const prices: Prices = { ...DEFAULT_PRICES, panelW: 5000 };
    const home: Home = { existingPv: 0, loadScale: Array(24).fill(1), tariff: tou() };
    const result = optimise(home, prices, false, false);
    const keys = ['overall', 'payback', 'independence', 'roi'] as const;
    expect(result.goalPicks.map((pick) => pick.key)).toEqual(keys);
    for (const key of keys) {
      expect(result.goalPicks.find((pick) => pick.key === key)?.o).toBe(result.goals?.[key]);
    }
    const goalSystems = result.goalPicks.map(({ o }) => `${o.newPv}-${o.cap}-${o.inverter}-${o.gridCharge}`);
    expect(new Set(goalSystems).size).toBe(goalSystems.length);
    expect(result.goalPicks.some((pick) => pick.key === 'alternative')).toBe(false);
    const displayedSystems = result.picks.map(({ o }) => `${o.newPv}-${o.cap}-${o.inverter}-${o.gridCharge}`);
    expect(new Set(displayedSystems).size).toBe(displayedSystems.length);
    expect(result.profileEvaluations.length).toBeGreaterThanOrEqual(BATTERY_SIZES.length);
  });

  test('every category selects an upgrade even when its 10-year return is negative', () => {
    const prices: Prices = { ...DEFAULT_PRICES, panelW: 5000, solarPerKw: 100000, battPerKwh: 100000 };
    const home: Home = {
      existingPv: 0, loadScale: Array(24).fill(0), loadProfileKw: Array(480).fill(0),
      tariff: tou({ feedIn: 0, supply: 0, flat: 0, peak: 0, shoulder: 0, offpeak: 0 }),
    };
    const result = optimise(home, prices, false, false);
    expect(result.best.upfront).toBeGreaterThan(0);
    expect(result.best.tenYear).toBeLessThan(0);
    expect(result.goalPicks.find((item) => item.key === 'overall')?.label).toBe('Best overall');
    expect(result.goalPicks.find((item) => item.key === 'roi')?.label).toBe('Best return on investment');
    expect(result.goalPicks.find((item) => item.key === 'payback')?.label).toBe('Fastest break even');
    expect(result.goalPicks.find((item) => item.key === 'payback')?.blurb).toContain('No distinct remaining upgrade');
    expect(result.goalPicks.find((item) => item.key === 'payback')?.blurb).not.toContain('99 years');
    const candidates = result.evaluatedSystems.map(({ option }) => option);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((option) => option.upfront > 0)).toBe(true);
    const selected = new Set<string>();
    const systemKey = (option: (typeof candidates)[number]) => `${option.newPv}-${option.cap}-${option.inverter}-${option.gridCharge}`;
    const remaining = [...candidates];
    const goalMetric = [
      { key: 'overall', value: (o: (typeof candidates)[number]) => o.tenYear, direction: 'max' },
      { key: 'payback', value: (o: (typeof candidates)[number]) => o.payback, direction: 'min' },
      { key: 'independence', value: (o: (typeof candidates)[number]) => o.selfPct, direction: 'max' },
      { key: 'roi', value: (o: (typeof candidates)[number]) => o.roi, direction: 'max' },
    ] as const;
    for (const goal of goalMetric) {
      const pick = result.goalPicks.find((item) => item.key === goal.key);
      expect(pick).toBeDefined();
      const scores = remaining.map(goal.value);
      expect(goal.value(pick!.o)).toBe(goal.direction === 'max' ? Math.max(...scores) : Math.min(...scores));
      expect(selected.has(systemKey(pick!.o))).toBe(false);
      selected.add(systemKey(pick!.o));
      expect(pick!.o).toBe(result.goals?.[goal.key]);
      expect(candidates).toContain(pick!.o);
      const index = remaining.findIndex((option) => systemKey(option) === systemKey(pick!.o));
      remaining.splice(index, 1);
    }
    expect(result.best).toBe(result.goals?.overall);
  });

});
