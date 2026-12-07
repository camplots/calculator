/**
 * Regression tests for the fixed-charge scaling in totalsUpTo (src/server/sim.ts).
 *
 * Run from apps/home-energy-day:   bun test tests/totalsUpTo.test.ts
 * (Bun's built-in runner; no dependency is added. This folder is outside tsconfig.app.json's "include" and is never imported
 *  by the app, so it is neither typechecked nor bundled by the project. See apps/home-energy-day/AUDIT.md.)
 *
 * These tests call the REAL production functions (totalsUpTo, simulate, netCost, annual). No calculation is re-implemented here.
 *
 * Contract under test
 *   - `steps` is one complete modelled day: normally 480 three-minute steps, or 48 thirty-minute steps when explicit coarse mode is requested.
 *   - `idx` is the INCLUSIVE index of the last step counted, so idx = steps.length - 1 is the whole day and idx = 0 is one step.
 *   - A daily fixed charge accrues with the elapsed fraction of the day:   elapsed = (idx + 1) / steps.length
 *   - An idx beyond the end counts the whole day (the existing Math.min(idx + 1, steps.length)).
 *   - An EMPTY steps array is not passed by any production caller. Its existing behaviour (every numeric field 0, no NaN or Infinity) is
 *     pinned below so the repair cannot change it. Negative or otherwise invalid idx values are neither covered nor defined here.
 *
 * Every expected figure is derived by hand from the fixture inputs below, not from the function's output:
 *
 *   Main supply charge:  110 c/day / 100                                          = $1.10 a day
 *   Controlled load:     8 kWh x 20 c = 160 c, + 90 c supply = 250 c / 100        = $2.50 a day (own circuit, own tariff)
 *   Grid energy:         1 kW for 24 h = 24 kWh x 30 c/kWh                        = $7.20
 *   Export credit:       2 kW for 24 h = 48 kWh x 5 c/kWh                         = $2.40
 */
import { describe, expect, test } from 'bun:test';
import { netCost, SEASONS, simulate, totalsUpTo } from '../src/server/sim';
import type { Settings, Step, Tariff } from '../src/server/sim';
import { annual, optimise, pvSizes } from '../src/server/optimise';
import { BATTERY_SIZES, type Home, type Prices } from '../src/lib/types';

const DOLLARS = 9; // toBeCloseTo precision (digits after the point)

const SUPPLY_DAY = 1.1; // 110 c / 100
const CL_DAY = 2.5; // (8 x 20 + 90) c / 100

const flatHours = Array.from({ length: 24 }, () => 'shoulder' as const);
const tariff = (over: Partial<Tariff> = {}): Tariff => ({
  mode: 'flat', flat: 30, peak: 30, shoulder: 30, offpeak: 30, hours: [...flatHours], feedIn: 5, supply: 110, ...over,
});
const controlled = (timer: boolean) => ({ kWhPerDay: 8, rate: 20, supply: 90, timer });

/** A complete day of `n` steps. Every energy flow is zero unless overridden, so only the fixed charges can contribute. */
const day = (n: number, flows: (hour: number) => Partial<Step> = () => ({})): Step[] =>
  Array.from({ length: n }, (_, i) => {
    const hour = (i * 24) / n;
    return {
      hour, pv: 0, solarMade: 0, solarPotential: 0, load: 0, sunHome: 0, battSun: 0, battOld: 0, battOldSun: 0, battGrid: 0, gridHome: 0,
      exportKw: 0, curtailed: 0, chargeSun: 0, chargeGrid: 0, clipped: 0, socOld: 0, socSun: 0, socGrid: 0, socOldSun: 0, price: 0, efficiencyLoss: 0,
      ...flows(hour),
    };
  });

/**
 * Partial-day cases. `idx` is inclusive, so the steps counted are 0..idx, i.e. idx + 1 of them.
 * `elapsed` is written out by hand as (idx + 1) / steps.length.
 */
const PARTIAL: { steps: number; idx: number; elapsed: number }[] = [
  { steps: 48, idx: 0, elapsed: 1 / 48 }, //    1 of 48 steps
  { steps: 48, idx: 11, elapsed: 12 / 48 }, //  12 of 48 = 0.25
  { steps: 48, idx: 23, elapsed: 24 / 48 }, //  24 of 48 = 0.50
  { steps: 48, idx: 35, elapsed: 36 / 48 }, //  36 of 48 = 0.75
  { steps: 48, idx: 47, elapsed: 48 / 48 }, //  complete day
  { steps: 480, idx: 0, elapsed: 1 / 480 }, //    1 of 480 steps
  { steps: 480, idx: 99, elapsed: 100 / 480 }, // 100 of 480 = 5/24 (an odd fraction)
  { steps: 480, idx: 119, elapsed: 120 / 480 }, // 120 of 480 = 0.25
  { steps: 480, idx: 239, elapsed: 240 / 480 }, // 240 of 480 = 0.50
  { steps: 480, idx: 359, elapsed: 360 / 480 }, // 360 of 480 = 0.75
  { steps: 480, idx: 479, elapsed: 480 / 480 }, // complete day
];

describe('main daily supply charge', () => {
  for (const { steps, idx, elapsed } of PARTIAL) {
    test(`${steps} steps, idx ${idx} (inclusive): elapsed ${(elapsed * 100).toFixed(2)}% of the day -> $${(SUPPLY_DAY * elapsed).toFixed(4)}`, () => {
      // expected = $1.10 x elapsed
      const t = totalsUpTo(day(steps), idx, tariff());
      expect(t.supplyCost).toBeCloseTo(SUPPLY_DAY * elapsed, DOLLARS);
      expect(netCost(t)).toBeCloseTo(SUPPLY_DAY * elapsed, DOLLARS); // the accumulated bottom line, with no energy flows
      expect(t.noSolarCost).toBeCloseTo(SUPPLY_DAY * elapsed, DOLLARS);
    });
  }

  for (const steps of [48, 480]) {
    test(`${steps} steps: an idx beyond the end counts the complete day (existing behaviour)`, () => {
      expect(totalsUpTo(day(steps), steps + 1000, tariff()).supplyCost).toBeCloseTo(SUPPLY_DAY, DOLLARS);
    });
  }

  test('a complete 48-step day and a complete 480-step day give the same supply charge', () => {
    const coarse = totalsUpTo(day(48), 47, tariff()).supplyCost;
    const fine = totalsUpTo(day(480), 479, tariff()).supplyCost;
    expect(coarse).toBeCloseTo(fine, DOLLARS);
    expect(fine).toBeCloseTo(SUPPLY_DAY, DOLLARS);
  });
});

describe('controlled load on its own circuit (timer off)', () => {
  // The simulated main-meter load is zero here: the controlled load's energy is on its own circuit and its own tariff,
  // so it must appear only as the separate charge $2.50 a day, on top of the $1.10 supply charge.
  for (const { steps, idx, elapsed } of PARTIAL) {
    test(`${steps} steps, idx ${idx}: ${(elapsed * 100).toFixed(2)}% of the day -> controlled load $${(CL_DAY * elapsed).toFixed(4)}`, () => {
      const t = totalsUpTo(day(steps), idx, tariff({ controlled: controlled(false) }));
      expect(t.clCost).toBeCloseTo(CL_DAY * elapsed, DOLLARS); //                       $2.50 x elapsed
      expect(t.supplyCost).toBeCloseTo(SUPPLY_DAY * elapsed, DOLLARS); //                $1.10 x elapsed
      expect(netCost(t)).toBeCloseTo((SUPPLY_DAY + CL_DAY) * elapsed, DOLLARS); //       $3.60 x elapsed
      expect(t.noSolarCost).toBeCloseTo((SUPPLY_DAY + CL_DAY) * elapsed, DOLLARS);
    });
  }
});

describe('controlled load moved onto the main supply (timer on)', () => {
  /**
   * Timer on: the same 8 kWh now runs on the main meter. By hand: 8 kWh / 3.6 kW element = 2.2 h, below the 4 h minimum, so the
   * timer window is 4 h centred on 12:30, i.e. 10:30 to 14:30, at 8 kWh / 4 h = 2 kW. Both window edges fall on a step boundary at
   * 48 and 480 steps. With no solar or battery, the grid supplies all of it (gridHome = load = 2 kW inside the window).
   */
  const WINDOW = { from: 10.5, to: 14.5, kw: 2 };
  const onMainSupply = (n: number) =>
    day(n, (h) => (h >= WINDOW.from && h < WINDOW.to ? { load: WINDOW.kw, gridHome: WINDOW.kw } : {}));

  for (const n of [48, 480]) {
    test(`${n} steps: the separate controlled-load charge is removed...`, () => {
      const t = totalsUpTo(onMainSupply(n), n - 1, tariff({ controlled: controlled(true) }));
      expect(t.clCost).toBe(0);
    });

    test(`${n} steps: ...and the same 8 kWh is accounted for on the main supply (not dropped)`, () => {
      const t = totalsUpTo(onMainSupply(n), n - 1, tariff({ controlled: controlled(true) }));
      expect(t.load).toBeCloseTo(8, DOLLARS); //            2 kW x 4 h
      expect(t.gridHome).toBeCloseTo(8, DOLLARS); //        all of it from the grid
      expect(t.importCost).toBeCloseTo(8 * 0.3, DOLLARS); // 8 kWh x 30 c = $2.40
      // bottom line: $2.40 energy + $1.10 supply + no separate controlled-load charge
      expect(netCost(t)).toBeCloseTo(8 * 0.3 + SUPPLY_DAY, DOLLARS); // $3.50
    });

    test(`${n} steps: the move saves 10c a day versus keeping it on its own tariff ($3.60 -> $3.50)`, () => {
      // Own tariff: 8 kWh x 20 c = $1.60 + $0.90 supply = $2.50; plus the main supply $1.10 = $3.60.
      // On the main supply at 30 c: $2.40 + $1.10 = $3.50.
      const separate = netCost(totalsUpTo(day(n), n - 1, tariff({ controlled: controlled(false) })));
      const moved = netCost(totalsUpTo(onMainSupply(n), n - 1, tariff({ controlled: controlled(true) })));
      expect(separate).toBeCloseTo(3.6, DOLLARS);
      expect(moved).toBeCloseTo(3.5, DOLLARS);
    });

    // Pins CURRENT behaviour only (no policy change): sim.ts documents "no solar" as "today's arrangement", the home's own load
    // from the grid with the controlled load still on its own tariff. By hand: home load beyond the controlled load = 0 kWh,
    // + $1.10 supply + $2.50 controlled load on its own tariff = $3.60, even though the timer is on.
    test(`${n} steps: noSolarCost still represents today's arrangement ($3.60)`, () => {
      const t = totalsUpTo(onMainSupply(n), n - 1, tariff({ controlled: controlled(true) }));
      expect(t.noSolarCost).toBeCloseTo(SUPPLY_DAY + CL_DAY, DOLLARS);
    });
  }

  for (const { steps, idx, elapsed } of PARTIAL.filter((p) => p.elapsed <= 0.5)) {
    test(`${steps} steps, idx ${idx}: a partial day before the window carries no controlled-load charge`, () => {
      // up to 50% of the day = before 12:00; the window starts at 10:30, so energy is only partly in play, but clCost must stay 0
      const t = totalsUpTo(onMainSupply(steps), idx, tariff({ controlled: controlled(true) }));
      expect(t.clCost).toBe(0);
      expect(t.supplyCost).toBeCloseTo(SUPPLY_DAY * elapsed, DOLLARS);
    });
  }
});

describe('zero fixed charges stay zero', () => {
  for (const n of [48, 480]) {
    test(`${n} steps: supply charge 0 and no controlled load`, () => {
      const t = totalsUpTo(day(n), n - 1, tariff({ supply: 0 }));
      expect(t.supplyCost).toBe(0);
      expect(t.clCost).toBe(0);
      expect(netCost(t)).toBe(0);
      expect(t.noSolarCost).toBe(0);
    });

    test(`${n} steps: a controlled load of 0 kWh costs nothing even though its supply charge is set`, () => {
      // clTariffDay returns 0 when kWhPerDay is 0, whatever the supply field says
      const t = totalsUpTo(day(n), n - 1, tariff({ supply: 0, controlled: { kWhPerDay: 0, rate: 20, supply: 90, timer: false } }));
      expect(t.clCost).toBe(0);
      expect(netCost(t)).toBe(0);
    });
  }
});

describe('final accumulated result with real energy flows', () => {
  for (const n of [48, 480]) {
    test(`${n} steps: 1 kW from the grid all day at 30c, plus the supply charge`, () => {
      // 1 kW x 24 h = 24 kWh x $0.30 = $7.20; + $1.10 supply = $8.30
      const t = totalsUpTo(day(n, () => ({ load: 1, gridHome: 1 })), n - 1, tariff());
      expect(t.gridHome).toBeCloseTo(24, DOLLARS);
      expect(t.importCost).toBeCloseTo(7.2, DOLLARS);
      expect(netCost(t)).toBeCloseTo(8.3, DOLLARS);
      expect(t.noSolarCost).toBeCloseTo(8.3, DOLLARS);
    });

    test(`${n} steps: exporting 2 kW all day at 5c earns $2.40, leaving -$1.30 against the supply charge`, () => {
      // 2 kW x 24 h = 48 kWh x $0.05 = $2.40; $1.10 - $2.40 = -$1.30
      const t = totalsUpTo(day(n, () => ({ exportKw: 2 })), n - 1, tariff());
      expect(t.exportCredit).toBeCloseTo(2.4, DOLLARS);
      expect(netCost(t)).toBeCloseTo(-1.3, DOLLARS);
    });
  }
});

describe('an empty day keeps its existing all-zero result', () => {
  // Pins EXISTING behaviour only (no new behaviour is defined here): with no steps nothing accrues, so every numeric field is 0.
  // It also guards the repair itself, because dividing by steps.length when it is 0 would produce NaN.
  const numericLeaves = (o: unknown, path = ''): [string, number][] =>
    typeof o === 'number' ? [[path, o]] : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => numericLeaves(v, path ? `${path}.${k}` : k)) : [];

  const cases = [
    ['no controlled load', tariff()],
    ['controlled load on its own tariff', tariff({ controlled: controlled(false) })],
    ['controlled load on a daytime timer', tariff({ controlled: controlled(true) })],
  ] as const;

  for (const [label, t] of cases) {
    for (const idx of [0, 479]) {
      test(`${label}, idx ${idx}: every numeric field is exactly 0 (no NaN, no Infinity)`, () => {
        const leaves = numericLeaves(totalsUpTo([], idx, t));
        expect(leaves.length).toBeGreaterThan(0);
        const offenders = leaves.filter(([, v]) => !Number.isFinite(v) || v !== 0).map(([path, v]) => `${path}=${v}`);
        expect(offenders).toEqual([]);
      });
    }
  }
});

describe('through the real simulator and annual accounting paths', () => {
  /**
   * Deterministic fixture: no panels, no battery, no existing system, flat tariff, default hourly load shape. simulate() and annual()
   * are pure functions of these inputs, so the runs are exactly repeatable.
   */
  const bare = (t: Tariff, coarse = false): Settings => ({ existingPv: 0, newPv: 0, cap: 0, gridCharge: false, inverter: 5, tariff: t, coarse });
  const yearCost = (t: Tariff, coarse: boolean) => annual(bare(t, coarse), false).cost; // average-day accounting mode; production recommendations use all seasons

  test('simulate() builds 480 steps normally and 48 in the coarse mode', () => {
    expect(simulate(bare(tariff())).length).toBe(480);
    expect(simulate(bare(tariff(), true)).length).toBe(48);
  });

  // WHY this exposes the defect: totalsUpTo is handed the 48-step array the coarse mode produces. The supply and controlled-load charges
  // depend only on the tariff and the elapsed fraction of the day, never on energy flows, so any shortfall here is the fixed-charge
  // scaling and nothing else.
  for (const coarse of [false, true]) {
    test(`${coarse ? '48-step (coarse mode)' : '480-step'} simulated day: one full supply charge and one full controlled-load charge`, () => {
      const t = tariff({ controlled: controlled(false) });
      const steps = simulate(bare(t, coarse));
      const totals = totalsUpTo(steps, steps.length - 1, t);
      expect(totals.supplyCost).toBeCloseTo(SUPPLY_DAY, DOLLARS);
      expect(totals.clCost).toBeCloseTo(CL_DAY, DOLLARS);
    });
  }

  // WHY these are written as differences: coarse (30 min) and fine (3 min) runs ALSO differ in how finely the load curve is sampled,
  // which is a separate, much smaller effect that this patch does not touch. Each pair below runs identical energy flows (a supply
  // charge never feeds back into the physical simulation), so that sampling difference cancels exactly and what is left is the
  // fixed charge alone: 365 days x the daily charge.
  for (const coarse of [false, true]) {
    const label = coarse ? '30-minute coarse mode' : '3-minute pass';
    test(`${label}: a year of the $1.10 daily supply charge adds exactly $401.50 (365 x 1.10)`, () => {
      const diff = yearCost(tariff({ supply: 110 }), coarse) - yearCost(tariff({ supply: 0 }), coarse);
      expect(diff).toBeCloseTo(365 * SUPPLY_DAY, 6);
    });

    test(`${label}: a year of the $2.50 daily controlled-load charge adds exactly $912.50 (365 x 2.50)`, () => {
      const diff = yearCost(tariff({ supply: 0, controlled: controlled(false) }), coarse) - yearCost(tariff({ supply: 0 }), coarse);
      expect(diff).toBeCloseTo(365 * CL_DAY, 6);
    });
  }
});

describe('combined solar serves household load before grid import', () => {
  test('added panels do not get reserved for the battery while the home buys grid power', () => {
    const scale = Array.from({ length: 24 }, (_, h) => h >= 10 && h < 15 ? 6 : h >= 8 && h < 16 ? 0.1 : 1);
    const system: Settings = { existingPv: 3, newPv: 8, cap: 16, gridCharge: false, inverter: 10, loadScale: scale, sunHours: 5, season: 'summer', tariff: tariff() };
    const existingOnly = simulate({ ...system, newPv: 0, cap: 0 });
    expect(totalsUpTo(existingOnly, existingOnly.length - 1, system.tariff).exportE).toBeGreaterThan(0.5);

    const steps = simulate(system);
    const midday = steps.find((s) => s.hour === 12)!;
    expect(midday.solarMade).toBeGreaterThan(midday.load + 1);
    expect(midday.gridHome).toBeCloseTo(0, DOLLARS);
  });
});

describe('solar output is limited to energy the system can actually use, store or export', () => {
  test('unused output above the export and inverter limits is not counted as generated', () => {
    const winter = SEASONS.find((s) => s.key === 'winter')!;
    const steps = simulate({
      existingPv: 14, newPv: 0, cap: 0, gridCharge: false, inverter: 5,
      exportLimit: 5, threePhase: false, loadScale: Array(24).fill(0), sunHours: winter.sun, season: winter.key, tariff: tariff(),
    });
    const peakSolar = Math.max(...steps.map((s) => s.solarMade));
    const peakPotential = Math.max(...steps.map((s) => s.solarPotential));
    const peakExport = Math.max(...steps.map((s) => s.exportKw));
    const midday = steps[240];
    const totals = totalsUpTo(steps, steps.length - 1, tariff());

    expect(peakPotential).toBeGreaterThan(10);
    expect(peakSolar).toBeLessThanOrEqual(5.01);
    expect(midday.solarPotential).toBeGreaterThan(10);
    expect(midday.solarMade).toBeCloseTo(midday.sunHome + midday.chargeSun + midday.exportKw, 8);
    expect(midday.solarPotential).toBeCloseTo(midday.solarMade + midday.curtailed + midday.clipped, 8);
    expect(totals.pv + totals.curtailed + totals.clipped).toBeCloseTo(14 * winter.sun, 2);
    expect(peakExport).toBeLessThanOrEqual(5);
    expect(totals.curtailed + totals.clipped).toBeGreaterThan(0);
  });
});

describe('the optimiser evaluates every eligible system on the exact profile at full resolution', () => {
  const prices: Prices = { solarPerKw: 900, battPerKwh: 10200 / 9, escalation: 3, usageGrowth: 2, panelW: 475 };
  const home: Home = {
    existingPv: 0, loadScale: Array(24).fill(1), sunHours: 3.1, season: 'winter',
    tariff: tariff({
      mode: 'tou', peak: 48, shoulder: 31, offpeak: 15,
      hours: Array.from({ length: 24 }, (_, hour) => hour >= 16 && hour < 21 ? 'peak' : hour >= 11 && hour < 16 ? 'offpeak' : 'shoulder'),
    }),
  };

  test('every generated candidate has a year-one and year-ten 480-step profile evaluation', () => {
    const expectedCandidateCount = BATTERY_SIZES.length * pvSizes(home.existingPv, prices, true).length
      + pvSizes(home.existingPv, prices, false).length;
    const result = optimise(home, prices, false, false);

    expect(expectedCandidateCount).toBeGreaterThan(250);
    expect(result.profileEvaluations).toHaveLength(expectedCandidateCount);
    expect(result.evaluatedSystems).toHaveLength(expectedCandidateCount);
    expect(result.evaluatedSystems.every(({ option }) => option.upfront > 0)).toBe(true);
    for (const candidate of result.evaluatedSystems) {
      expect(candidate.year1Profile.stepCount).toBe(480);
      expect(candidate.year10Profile.stepCount).toBe(480);
      expect(candidate.year1AnnualProfile.stepCount).toBe(480);
      expect(candidate.year10AnnualProfile.stepCount).toBe(480);
      expect(candidate.year1AnnualProfile.seasonLabel).toBe('Annual average');
      const arrayKw = home.existingPv + candidate.option.newPv;
      // the four seasons average 4.2 kWh/kW/day, scaled by this home's own sunshine against the season its bill came from (3.1 in winter)
      const yearSun = (SEASONS.reduce((sum, x) => sum + x.sun, 0) / SEASONS.length) * (home.sunHours! / SEASONS.find((x) => x.key === home.season)!.sun);
      expect(candidate.year1AnnualProfile.solarPotentialKwh).toBeCloseTo(arrayKw * yearSun, DOLLARS);
      expect(candidate.year10AnnualProfile.solarPotentialKwh).toBeCloseTo(arrayKw * Math.pow(0.995, 9) * yearSun, DOLLARS);
      expect(candidate.year1AnnualProfile.loadKwh).toBeCloseTo(
        candidate.year1AnnualProfile.solarDirectKwh + candidate.year1AnnualProfile.batterySolarToHomeKwh
        + candidate.year1AnnualProfile.batteryCarryToHomeKwh + candidate.year1AnnualProfile.batteryGridToHomeKwh
        + candidate.year1AnnualProfile.gridHomeKwh,
        DOLLARS,
      );
      for (const profile of [candidate.year1AnnualProfile, candidate.year10AnnualProfile, candidate.year1Profile, candidate.year10Profile]) {
        expect(profile.tariffMode).toBe('tou');
        const bracketImports = Object.values(profile.importByPeriod).reduce((sum, row) => sum + row.kwh, 0);
        const bracketCosts = Object.values(profile.importByPeriod).reduce((sum, row) => sum + row.cost, 0);
        expect(bracketImports).toBeCloseTo(profile.mainMeterImports.kwh, DOLLARS);
        expect(bracketCosts).toBeCloseTo(profile.mainMeterImports.cost, DOLLARS);
      }
    }
    for (const candidate of result.profileEvaluations) {
      expect(candidate.year1.stepCount).toBe(480);
      expect(candidate.year10.stepCount).toBe(480);
    }
  });

  test('profile metrics match a direct 3-minute run for the visitor-selected season', () => {
    const result = optimise(home, prices, false, false);
    const candidate = result.profileEvaluations[0];
    const modelTariff = home.tariff;
    const direct = simulate({
      existingPv: home.existingPv, newPv: candidate.newPv, cap: candidate.cap, gridCharge: false,
      inverter: candidate.inverter, exportLimit: 5, threePhase: false,
      loadScale: home.loadScale, sunHours: home.sunHours, season: home.season, tariff: modelTariff,
    });
    const totals = totalsUpTo(direct, direct.length - 1, modelTariff);

    expect(direct).toHaveLength(480);
    expect(candidate.year1.loadKwh).toBeCloseTo(totals.load, DOLLARS);
    expect(candidate.year1.pvKwh).toBeCloseTo(totals.pv, DOLLARS);
    expect(candidate.year1.solarPotentialKwh).toBeCloseTo(totals.pv + totals.curtailed + totals.clipped, DOLLARS);
    expect(candidate.year1.solarDirectKwh).toBeCloseTo(totals.sunHome, DOLLARS);
    expect(candidate.year1.solarToBatteryKwh).toBeCloseTo(totals.chargeSun, DOLLARS);
    expect(candidate.year1.batteryGridKwh).toBeCloseTo(totals.chargeGrid, DOLLARS);
    expect(candidate.year1.batterySolarToHomeKwh).toBeCloseTo(totals.battSun, DOLLARS);
    expect(candidate.year1.batteryCarryToHomeKwh).toBeCloseTo(totals.battOld, DOLLARS);
    expect(candidate.year1.batteryGridToHomeKwh).toBeCloseTo(totals.battGrid, DOLLARS);
    expect(candidate.year1.gridHomeKwh).toBeCloseTo(totals.gridHome, DOLLARS);
    expect(candidate.year1.exportKwh).toBeCloseTo(totals.exportE, DOLLARS);
    expect(candidate.year1.dailyCost).toBeCloseTo(netCost(totals), DOLLARS);
    expect(candidate.year1.loadKwh).toBeCloseTo(
      totals.sunHome + totals.battSun + totals.battOld + totals.battGrid + totals.gridHome,
      DOLLARS,
    );
  });
});
