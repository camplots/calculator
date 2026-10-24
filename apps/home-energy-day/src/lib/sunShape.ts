/**
 * How a day's solar output is spread across the hours, for each Brisbane season.
 *
 * Each row is the share of the day's energy made in each half hour from midnight (48 values, adding up to 1). The day's total comes
 * from the season's all-weather average (see SEASONS in sim.ts, which average 4.2 kWh per kW of panels per day over the year), so
 * these rows only decide WHEN that energy arrives.
 *
 * Built from a fleet-average clear-sky model of Queensland rooftop solar (mostly north-facing about 20°, with some east- and
 * west-facing panels, spread across the state), averaged over the three months of each season. The model was checked against two
 * APVI "QLD Performance" days, which it matches within 2 percentage points of the day's energy in every two-hour block:
 *   a March 2020 day (autumn; modelled as mid-March, the day number was cropped in the photo) and 1 October 2026 (spring).
 * Summer and winter are model results; they have not been checked against a measured day yet.
 *
 * Compared with the single bell curve this replaces (35% of the day's energy between 11am and 1pm, 6% between 3pm and 5pm), the
 * measured days put about 26% at midday and about 12% in the late afternoon, and the morning and afternoon shoulders are broader.
 * In winter the day is shorter and more concentrated (about 30% at midday); in summer it starts earlier and finishes later.
 */
export type ShapeKey = 'summer' | 'autumn' | 'winter' | 'spring' | 'year';

const RAW: Record<ShapeKey, number[]> = {
  summer: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.00001, 0.00036, 0.00195, 0.00599, 0.01222, 0.01963, 0.02743, 0.03501, 0.04201, 0.04823, 0.05355, 0.05788, 0.06117, 0.0634, 0.06454, 0.06461, 0.06361, 0.06154, 0.05844, 0.05432, 0.04924, 0.04328, 0.03654, 0.02918, 0.02147, 0.01395, 0.00733, 0.00261, 0.00048, 0.00002, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  autumn: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.00003, 0.00103, 0.0057, 0.01388, 0.02346, 0.03328, 0.04262, 0.05097, 0.05809, 0.06384, 0.06815, 0.07098, 0.07231, 0.07214, 0.07049, 0.06736, 0.0628, 0.05686, 0.04964, 0.04126, 0.03202, 0.02243, 0.0131, 0.00571, 0.00164, 0.00024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  winter: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.00006, 0.00192, 0.00898, 0.01926, 0.03024, 0.04101, 0.05085, 0.05931, 0.0662, 0.07141, 0.07487, 0.07657, 0.07649, 0.07464, 0.07106, 0.06578, 0.05889, 0.05049, 0.04078, 0.03018, 0.01939, 0.00912, 0.00231, 0.00021, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  spring: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.00002, 0.00042, 0.00242, 0.00722, 0.01434, 0.02256, 0.03099, 0.03905, 0.04635, 0.05269, 0.05796, 0.06208, 0.06501, 0.06674, 0.06726, 0.06658, 0.06471, 0.06167, 0.05749, 0.05223, 0.04594, 0.03875, 0.03083, 0.0225, 0.0144, 0.00718, 0.00223, 0.00035, 0.00002, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  year: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.00001, 0.0002, 0.0011, 0.00358, 0.00854, 0.01626, 0.02528, 0.03439, 0.04299, 0.05068, 0.05723, 0.0625, 0.06643, 0.069, 0.07017, 0.06996, 0.06836, 0.06541, 0.06113, 0.05557, 0.04883, 0.04102, 0.03239, 0.02338, 0.01452, 0.00729, 0.00285, 0.0008, 0.00013, 0.00001, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

const TABLE_N = 48; // half hours in the table
const CUM: Record<ShapeKey, number[]> = Object.fromEntries(
  (Object.keys(RAW) as ShapeKey[]).map((k) => {
    const total = RAW[k].reduce((a, b) => a + b, 0);
    const c = [0];
    RAW[k].forEach((v) => c.push(c[c.length - 1] + v / total));
    return [k, c];
  }),
) as Record<ShapeKey, number[]>;

/** Share of the day's solar energy made between `from` and `to` (hours from midnight, 0–24). `season` omitted = an average day of the year. */
export function sunShare(season: ShapeKey | undefined, from: number, to: number) {
  const c = CUM[season ?? 'year'];
  const at = (h: number) => {
    const p = Math.min(TABLE_N, Math.max(0, (h / 24) * TABLE_N));
    const k = Math.min(TABLE_N - 1, Math.floor(p));
    return c[k] + (c[k + 1] - c[k]) * (p - k);
  };
  return at(to) - at(from);
}
