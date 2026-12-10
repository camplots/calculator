import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { billErrors, billLines, feedInCredit, START_BILL } from '../src/lib/bill';
import type { Bill } from '../src/lib/bill';
import { BATTERY_SIZES, GOAL_LABELS, GOAL_ORDER, INDEPENDENCE_TARGET, modeledSelfPoweredLabel, solarSuppliedSharePercent, type Home, type Prices } from '../src/lib/types';
import { DEFAULT_HOURS, SEASONS, SUN_HOURS, netCost, simulate, totalsSeries, totalsUpTo, type Settings, type Tariff } from '../src/server/sim';
import { calibrate } from '../src/server/calibrate';
import { annual, batteryHealth, costOf, DEFAULT_PRICES, evaluate, GOAL_COMPARE, optimise, profileSystems, project, projectionBaselines } from '../src/server/optimise';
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

  test('only grid-origin energy is left out of the solar-supplied share; solar stored on an earlier day counts', () => {
    // 20 used: 3 grid direct, 5 battery from the grid, 4 carried in of which 3 was solar -> 20 - 3 - 5 - 1 = 11 from solar
    expect(solarSuppliedSharePercent({ load: 20, gridHome: 3, battGrid: 5, battOld: 4, battOldSun: 3 })).toBeCloseTo(55, 7);
    expect(solarSuppliedSharePercent({ load: 20, gridHome: 3, battGrid: 5, battOld: 4, battOldSun: 0 })).toBeCloseTo(40, 7);
    expect(solarSuppliedSharePercent({ load: 0, gridHome: 0, battGrid: 0, battOld: 0, battOldSun: 0 })).toBe(0);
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
    // ROI is total 10-year savings divided by the outlay today
    expect(withEscalation.roi).toBeCloseTo(((withEscalation.tenYear + upfront) / upfront) * 100, 6);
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

});

// ---------------------------------------------------------------------------------------------------------------------
// The four recommendation categories. Each one is checked against an independent search of every system that was tested.
// ---------------------------------------------------------------------------------------------------------------------
const touTariff = (over: Partial<Tariff> = {}): Tariff => ({ mode: 'tou', flat: 30, peak: 42, shoulder: 30, offpeak: 22, hours: [...DEFAULT_HOURS], feedIn: 5, supply: 110, ...over });
const bill = (over: Partial<Bill> & Pick<Bill, 'use' | 'existingPv' | 'hasSolar'>): Bill => ({
  days: 90, season: 'winter', tariff: touTariff(), exported: 0, invoiceTotal: null, ...over,
} as Bill);
const homeFrom = (b: Bill): Home => {
  const c = calibrate(b);
  return { existingPv: b.existingPv, loadScale: c.loadScale, loadProfileKw: c.loadProfileKw, tariff: c.settings.tariff, sunHours: c.settings.sunHours, season: c.settings.season };
};
type Household = { name: string; home: Home; threePhase: boolean };
const households: Household[] = [
  { name: 'existing 8 kW system, exporting (the EnergyAustralia bill)', threePhase: false, home: homeFrom(bill({
    days: 94, existingPv: 8, hasSolar: true, exported: 66, use: { flat: 0, peak: 526, shoulder: 0, offpeak: 413 },
    tariff: touTariff({ hours: Array.from({ length: 24 }, (_, h) => (h >= 16 && h < 21 ? 'peak' : 'offpeak')), peak: 28.5, offpeak: 14.5, supply: (83.66 * 100) / 94, feedIn: 60, feedInTier: { firstKwh: 0.70213, rate2: 6 } }),
  })) },
  { name: 'no solar, about $280 a quarter', threePhase: false, home: homeFrom(bill({ existingPv: 0, hasSolar: false, use: { flat: 0, peak: 260, shoulder: 300, offpeak: 220 } })) },
  { name: 'no solar, high use', threePhase: false, home: homeFrom(bill({ existingPv: 0, hasSolar: false, use: { flat: 0, peak: 900, shoulder: 900, offpeak: 1100 } })) },
  { name: 'existing 6.6 kW, low use', threePhase: false, home: homeFrom(bill({ existingPv: 6.6, hasSolar: true, exported: 380, use: { flat: 0, peak: 120, shoulder: 150, offpeak: 130 } })) },
  { name: 'no solar, flat tariff, 3-phase', threePhase: true, home: homeFrom(bill({ existingPv: 0, hasSolar: false, tariff: touTariff({ mode: 'flat', flat: 32 }), use: { flat: 1500, peak: 0, shoulder: 0, offpeak: 0 } })) },
];
const results = new Map<string, ReturnType<typeof optimise>>();
const resultFor = (h: Household) => {
  if (!results.has(h.name)) results.set(h.name, optimise(h.home, DEFAULT_PRICES, false, h.threePhase));
  return results.get(h.name)!;
};
const PANEL_KW = 0.475;
const key = (o: { newPv: number; cap: number }) => `${o.newPv.toFixed(3)}|${o.cap}`;

describe('the four recommendation categories', () => {
  test('use the agreed names, in the agreed order', () => {
    expect(GOAL_ORDER).toEqual(['overall', 'payback', 'roi', 'independence']);
    expect(GOAL_LABELS).toEqual({ overall: 'Best overall', payback: 'Fastest break even', roi: 'Strongest ROI', independence: 'Most energy independent' });
    for (const h of households) {
      const r = resultFor(h);
      expect(r.goalPicks.map((p) => p.key)).toEqual(GOAL_ORDER);
      expect(r.goalPicks.map((p) => p.label)).toEqual(GOAL_ORDER.map((k) => GOAL_LABELS[k]));
    }
  });

  for (const h of households) {
    describe(h.name, () => {
      const candidates = () => resultFor(h).evaluatedSystems.map((e) => e.option);

      test('each category is the best of every tested system on its own measure, with no tie to break', () => {
        const r = resultFor(h);
        const all = candidates();
        expect(all.length).toBeGreaterThan(20);
        // the number each category ranks on, where a lower number is better
        const rank = (k: (typeof GOAL_ORDER)[number], o: (typeof all)[number]) =>
          k === 'overall' ? -o.tenYear : k === 'payback' ? o.payback : k === 'roi' ? -o.roi
            : o.selfPct >= INDEPENDENCE_TARGET ? o.upfront : 1e9 - o.selfPct;
        for (const k of GOAL_ORDER) {
          const picked = r.goals![k]!;
          for (const o of all.filter((x) => x !== picked)) {
            expect(GOAL_COMPARE[k](picked, o)).toBeLessThan(0);
            // nothing else scores the same: the winner beats every other system outright
            // (the one exception is a home where no system reaches the target and the solar is the limit: equal shares, so the cheaper wins)
            if (k !== 'independence' || picked.selfPct >= INDEPENDENCE_TARGET) expect(rank(k, o)).not.toBe(rank(k, picked));
          }
          // and every category's winner is a real upgrade, never "keep the current system"
          expect(picked.upfront).toBeGreaterThan(0);
          expect(picked.newPv > 0 || picked.cap > 0).toBe(true);
        }
        expect(r.best).toBe(r.goals!.overall);
      });

      test('every category has its own card showing its own winner, even when the same system wins more than one', () => {
        const r = resultFor(h);
        expect(r.picks.map((p) => p.key)).toEqual(GOAL_ORDER);
        for (const k of GOAL_ORDER) {
          const card = r.picks.find((p) => p.key === k)!;
          expect(card.keys).toEqual([k]);
          expect(card.o).toBe(r.goals![k]);
          expect(card.label).toBe(GOAL_LABELS[k]);
        }
      });

      test('tests exactly the systems the sizing rules allow', () => {
        const r = resultFor(h);
        const exist = h.home.existingPv;
        const batteryKw = (limit: number) => Math.floor((limit - exist) / PANEL_KW + 1e-9);
        const expected = new Set<string>();
        // no battery: whole panels, starting at 12 panels, up to 13.3 kW in total (also for a home that already exports)
        for (let n = 12; n <= batteryKw(13.3); n++) expected.add(key({ newPv: n * PANEL_KW, cap: 0 }));
        // with a battery: from the 3.6 kW minimum (8 panels), up to 15 kW in total; a home with solar can add a battery alone
        for (const cap of BATTERY_SIZES) {
          if (exist > 0) expected.add(key({ newPv: 0, cap }));
          for (let n = 8; n <= batteryKw(15); n++) expected.add(key({ newPv: n * PANEL_KW, cap }));
        }
        const tested = r.evaluatedSystems.map((e) => key(e.option));
        expect(new Set(tested).size).toBe(tested.length);
        expect(new Set(tested)).toEqual(expected);
      });

      test('every system obeys the equipment rules', () => {
        for (const o of candidates()) {
          const total = h.home.existingPv + o.newPv;
          expect(Math.abs(o.newPv / PANEL_KW - Math.round(o.newPv / PANEL_KW))).toBeLessThan(1e-6);
          expect(total).toBeLessThanOrEqual(o.cap > 0 ? 15 + 1e-9 : 13.3 + 1e-9);
          if (o.cap > 0) {
            expect(total).toBeGreaterThanOrEqual(3.6 - 1e-9);
            expect(BATTERY_SIZES).toContain(o.cap);
            expect(o.inverter).toBe(h.threePhase && o.cap > 24 ? 20 : 10);
          }
          if (h.home.existingPv === 0) expect(o.newPv).toBeGreaterThanOrEqual(3.6 - 1e-9);
          expect(o.gridCharge).toBe(false);
        }
      });

      test('price, savings, payback and ROI follow from the system cost and today’s bill', () => {
        const r = resultFor(h);
        for (const o of candidates()) {
          expect(o.upfront).toBe(costOf(h.home, DEFAULT_PRICES, o));
          expect(o.yearlySaving).toBeCloseTo(r.baseline.cost - o.cost, 6);
          expect(o.tenYear).toBeCloseTo(o.years.reduce((a, b) => a + b, 0) - o.upfront, 6);
          expect(o.roi).toBeCloseTo(((o.tenYear + o.upfront) / o.upfront) * 100, 6);
          // payback is the point where the savings added up reach the outlay
          if (o.payback <= 10) expect(o.years.slice(0, Math.floor(o.payback)).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(o.upfront + 1e-6);
          expect(o.payback <= 10).toBe(o.tenYear >= 0);
        }
      });

      test('the opened breakdown matches the card it belongs to', () => {
        const r = resultFor(h);
        for (const p of r.picks) {
          const e = r.evaluatedSystems.find((x) => x.option === p.o)!;
          expect(e).toBeDefined();
          // the headline bill is the four-season average, and so is the breakdown
          expect(e.year1AnnualProfile.dailyCost * 365).toBeCloseTo(p.o.cost, 0);
          expect(Math.min(e.year1AnnualProfile.selfPct, e.year10AnnualProfile.selfPct)).toBeCloseTo(p.o.selfPct, 0);
          expect(e.year1AnnualProfile.arrayKw).toBeCloseTo(h.home.existingPv + p.o.newPv, 9);
          for (const prof of [e.year1AnnualProfile, e.year10AnnualProfile, e.year1Profile, e.year10Profile]) {
            // every kWh the home used is accounted for, from direct solar, from the battery, or from the grid
            close(prof.loadKwh, prof.solarDirectKwh + prof.batterySolarToHomeKwh + prof.batteryCarryToHomeKwh + prof.batteryGridToHomeKwh + prof.gridHomeKwh, 6);
            expect(prof.selfPct).toBeLessThanOrEqual(100 + 1e-9);
            // the bill lines add up to the net bill shown: imports + supply + controlled load - export credit
            const imports = prof.tariffMode === 'tou' ? Object.values(prof.importByPeriod).reduce((sum, row) => sum + row.cost, 0) : prof.mainMeterImports.cost;
            close(imports + prof.supplyCost + prof.controlledLoadCost - prof.exportCredit, prof.dailyCost, 6);
          }
          // year 10 has older panels, so the sun they can catch has only gone down
          expect(e.year10AnnualProfile.solarPotentialKwh).toBeLessThanOrEqual(e.year1AnnualProfile.solarPotentialKwh + 1e-9);
        }
      });
    });
  }

  test('most energy independent is the cheapest system that gets close to 100%, or the highest share if none does', () => {
    for (const h of households) {
      const r = resultFor(h);
      const all = r.evaluatedSystems.map((e) => e.option);
      const picked = r.goals!.independence;
      const reaching = all.filter((o) => o.selfPct >= INDEPENDENCE_TARGET);
      if (reaching.length > 0) {
        expect(picked.selfPct).toBeGreaterThanOrEqual(INDEPENDENCE_TARGET);
        expect(picked.upfront).toBe(Math.min(...reaching.map((o) => o.upfront)));
        // every system that costs less falls short of the target
        expect(all.filter((o) => o.upfront < picked.upfront).every((o) => o.selfPct < INDEPENDENCE_TARGET)).toBe(true);
      } else {
        expect(picked.selfPct).toBe(Math.max(...all.map((o) => o.selfPct)));
        // several systems can supply exactly the same share when the solar is the limit: the cheapest of them is shown
        expect(picked.upfront).toBe(Math.min(...all.filter((o) => o.selfPct === picked.selfPct).map((o) => o.upfront)));
      }
    }
  });

  test('independence is never shown as 100%, and a bigger battery with the same solar never scores lower', () => {
    expect(modeledSelfPoweredLabel(100)).toBe('>99%');
    expect(modeledSelfPoweredLabel(99.9)).toBe('>99%');
    for (const h of households) {
      const all = resultFor(h).evaluatedSystems.map((e) => e.option);
      for (const a of all) for (const b of all) {
        if (a.newPv === b.newPv && a.gridCharge === b.gridCharge && b.cap > a.cap) expect(b.selfPct).toBeGreaterThanOrEqual(a.selfPct - 0.05);
      }
    }
  });

  test('battery energy keeps its origin from day to day: with no grid charging, none of it is grid energy', () => {
    for (const h of households) {
      for (const e of resultFor(h).evaluatedSystems) {
        const p = e.year1AnnualProfile;
        // no grid charging in these households, so everything the battery gives back was charged from solar
        expect(p.batteryGridToHomeKwh).toBeCloseTo(0, 6);
        expect(p.batteryCarryToHomeKwh - p.batteryCarrySolarKwh).toBeCloseTo(0, 6);
      }
    }
  });

  test('single-phase homes export at most 5 kW and three-phase homes at most 15 kW, in every system tested', () => {
    for (const h of households) {
      const limit = h.threePhase ? 15 : 5;
      const r = resultFor(h);
      for (const e of r.evaluatedSystems) expect(e.option.exportLimit).toBe(limit);
      for (const profile of profileSystems(h.home, r, h.threePhase)) {
        for (const step of profile.steps) expect(step.exportKw).toBeLessThanOrEqual(limit + 1e-9);
      }
    }
  });

  test('the usage profile follows the plan: a time-of-use home is billed by bracket on its own profile, and the systems are laid over it', () => {
    const h = households[0];
    const r = resultFor(h);
    expect(h.home.tariff.mode).toBe('tou');
    for (const e of r.evaluatedSystems.slice(0, 40)) {
      for (const p of [e.year1AnnualProfile, e.year10AnnualProfile, e.year1Profile, e.year10Profile]) {
        expect(p.tariffMode).toBe('tou');
        const imports = Object.values(p.importByPeriod).reduce((sum, row) => sum + row.kwh, 0);
        close(imports, p.gridHomeKwh + p.batteryGridKwh, 6);
        // the bill lines add up to the modelled net bill
        const cost = Object.values(p.importByPeriod).reduce((sum, row) => sum + row.cost, 0) - p.exportCredit + p.supplyCost + p.controlledLoadCost;
        close(cost, p.dailyCost, 6);
      }
    }
  });

  test('worked example: 20 kWh a day, summer, 36c flat, $1.41 supply, no solar', () => {
    const b = bill({ days: 90, season: 'summer', existingPv: 0, hasSolar: false, tariff: touTariff({ mode: 'flat', flat: 36, supply: 141, feedIn: 3 }), use: { flat: 1800, peak: 0, shoulder: 0, offpeak: 0 } });
    close(billLines(b).total, 774.9, 2); // 1800 kWh x 36c + 90 days x $1.41
    const home = homeFrom(b);
    const r = optimise(home, DEFAULT_PRICES, false, false);
    close(r.baseline.cost, 3143, -1); // $774.90 x 365 / 90, within $5
    const quick = r.goals!.payback;
    expect(quick.cap).toBe(0);
    expect(Math.round(quick.newPv / quick.panelKw)).toBe(12);
    expect(quick.upfront).toBe(5140);
    // ROI is total 10-year savings divided by the outlay today
    const total = quick.years.reduce((sum, v) => sum + v, 0);
    close(quick.roi, (total / quick.upfront) * 100, 6);
    // household use is held at today's level, so the saving falls only through panel wear (year 1 $1,127, year 10 $1,110)
    expect(quick.roi).toBeGreaterThan(245);
    expect(quick.roi).toBeLessThan(253);
  });

  test('the phase answer is required on a new bill and sets the export limit used to rebuild the usage profile', () => {
    expect(billErrors(START_BILL)).toContain('Let us know whether your home has 3-phase power.');
    // plans saved before the question existed have no answer and stay single-phase
    expect(billErrors({ ...START_BILL, threePhase: undefined }).filter((e) => e.includes('3-phase'))).toEqual([]);
    const big = bill({ days: 90, season: 'summer', existingPv: 15, hasSolar: true, exported: 4300, use: { flat: 0, peak: 200, shoulder: 250, offpeak: 300 } });
    const single = calibrate({ ...big, threePhase: false });
    const three = calibrate({ ...big, threePhase: true });
    // 47.8 kWh a day of exports can't leave a single-phase home at 5 kW, but fits at 15 kW
    expect(single.exportModel).toBeLessThan(single.exportTarget - 1);
    expect(single.unmatched).toContain('exports');
    close(three.exportModel, three.exportTarget, 6);
    expect(three.unmatched).not.toContain('exports');
  });

  test('the bill table lines up with the cards: today and each system add up to the yearly bill and the saving', () => {
    for (const h of households) {
      const r = resultFor(h);
      close(r.todayProfile.dailyCost * 365, r.baseline.cost, 1);
      for (const p of r.picks) {
        const e = r.evaluatedSystems.find((x) => x.option === p.o)!;
        close(e.year1AnnualProfile.dailyCost * 365, p.o.cost, 1);
        close((r.todayProfile.dailyCost - e.year1AnnualProfile.dailyCost) * 365, p.o.yearlySaving, 1);
        for (const profile of [r.todayProfile, e.year1AnnualProfile]) {
          const imports = Object.values(profile.importByPeriod).reduce((sum, row) => sum + row.cost, 0);
          close(imports - profile.exportCredit + profile.supplyCost + profile.controlledLoadCost, profile.dailyCost, 6);
        }
      }
    }
  });

  test('battery fade follows the cycles it does: half a cycle a day loses 15% in 10 years, a full cycle 30%', () => {
    expect(1 - batteryHealth(365 * 0.5, 10)).toBeCloseTo(0.15, 10);
    expect(1 - batteryHealth(365 * 0.25, 10)).toBeCloseTo(0.075, 10);
    expect(1 - batteryHealth(365, 10)).toBeCloseTo(0.30, 10);
  });

  test('every category still picks a real upgrade when no system earns its cost back', () => {
    const prices: Prices = { ...DEFAULT_PRICES, solarPerKw: 100000, battPerKwh: 100000 };
    const home = households[1].home;
    const r = optimise(home, prices, false, false);
    const all = r.evaluatedSystems.map((e) => e.option);
    expect(all.every((o) => o.tenYear < 0)).toBe(true);
    for (const k of GOAL_ORDER) {
      const picked = r.goals![k]!;
      expect(picked.upfront).toBeGreaterThan(0);
      for (const o of all.filter((x) => x !== picked)) expect(GOAL_COMPARE[k](picked, o)).toBeLessThan(0);
    }
    expect(r.goalPicks.map((p) => p.label)).toEqual(GOAL_ORDER.map((k) => GOAL_LABELS[k]));
    expect(r.goalPicks.find((p) => p.key === 'payback')!.blurb).toContain('takes more than 10 years');
  });

  test('with no existing solar a battery is never offered without at least the minimum solar system', () => {
    for (const h of households.filter((x) => x.home.existingPv === 0)) {
      for (const o of resultFor(h).evaluatedSystems.map((e) => e.option)) {
        if (o.cap > 0) expect(o.newPv).toBeGreaterThanOrEqual(3.6 - 1e-9);
      }
    }
  });
});

describe('category names in the app', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
  test('only the four agreed names are used, and only from one place', () => {
    const old = ['Most solar-supplied use', 'Best return on investment', 'Best return over 10 years', 'High-return alternative', 'Fastest Break Even', 'Greatest bill reduction', 'Most Energy Independent'];
    for (const f of files(join(import.meta.dir, '..', 'src'))) {
      const text = readFileSync(f, 'utf8');
      for (const name of old) expect(`${f}: ${text.includes(name)}`).toBe(`${f}: false`);
      // the names are defined once, in lib/types.ts
      if (!f.endsWith(join('lib', 'types.ts'))) for (const name of Object.values(GOAL_LABELS)) expect(`${f}: ${text.includes(`'${name}'`)}`).toBe(`${f}: false`);
    }
  });
});
