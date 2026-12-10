/**
 * How a day's solar output is spread across the day, for each Brisbane season.
 *
 * Each season has a production window — when typical rooftop panels start and stop making real power (about half an hour after
 * sunrise and before sunset, AEST, no daylight saving) — and a smooth curve between them: it rises from the start, peaks a little
 * before midday and tapers to the finish, with no steps. The day's total comes from the season's average (see SEASONS in sim.ts,
 * which average 4.2 kWh per kW of panels per day over the year); the curve only decides WHEN that energy arrives.
 *
 * The curve is sin(πx)^k across the window (x = 0 at the start, 1 at the finish), with a slight morning skew. The daily kWh per
 * installed kW sets the area under the curve; the sharper midday shape represents the array's higher instantaneous output around
 * solar noon. It is a seasonal estimate, not a site-specific forecast: roof direction, shade and actual weather are not known.
 */
export type ShapeKey = 'summer' | 'autumn' | 'winter' | 'spring' | 'year';
type Season = Exclude<ShapeKey, 'year'>;

/** Production start and finish, in minutes from midnight. */
export const PRODUCTION_WINDOW: Record<Season, { start: number; end: number }> = {
  summer: { start: 5 * 60 + 37, end: 18 * 60 + 8 },  // 5:37am – 6:08pm
  autumn: { start: 6 * 60 + 33, end: 17 * 60 + 4 },  // 6:33am – 5:04pm
  winter: { start: 6 * 60 + 58, end: 16 * 60 + 41 }, // 6:58am – 4:41pm
  spring: { start: 5 * 60 + 44, end: 17 * 60 + 31 }, // 5:44am – 5:31pm
};
// The shape controls WHEN the season's daily kWh arrive. A sharper, rounded midday crest models instantaneous panel output
// (rather than treating the full daylight window as a broad, low plateau); daily energy remains fixed by the seasonal yield.
const SHAPE: Record<Season, { k: number; skew: number }> = {
  summer: { k: 2.6, skew: -0.1 },
  autumn: { k: 2.6, skew: -0.1 },
  winter: { k: 2.6, skew: -0.1 },
  spring: { k: 2.6, skew: -0.1 },
};
const SEASON_KEYS: Season[] = ['summer', 'autumn', 'winter', 'spring'];
const MINUTES = 24 * 60;

/** Share of the day's energy made in each minute of the day (adds up to 1). */
function minuteShares(se: Season): number[] {
  const { start, end } = PRODUCTION_WINDOW[se];
  const { k, skew } = SHAPE[se];
  const out = new Array<number>(MINUTES).fill(0);
  for (let m = 0; m < MINUTES; m++) {
    const t = m + 0.5;
    if (t <= start || t >= end) continue;
    const x = (t - start) / (end - start);
    out[m] = Math.pow(Math.sin(Math.PI * (x + skew * x * (1 - x))), k);
  }
  const total = out.reduce((a, b) => a + b, 0);
  return out.map((v) => v / total);
}

const SHARES: Record<ShapeKey, number[]> = (() => {
  const s = Object.fromEntries(SEASON_KEYS.map((k) => [k, minuteShares(k)])) as Record<ShapeKey, number[]>;
  s.year = Array.from({ length: MINUTES }, (_, m) => SEASON_KEYS.reduce((a, k) => a + s[k][m], 0) / SEASON_KEYS.length);
  return s;
})();
const CUM: Record<ShapeKey, number[]> = Object.fromEntries(
  (Object.keys(SHARES) as ShapeKey[]).map((k) => {
    const c = [0];
    SHARES[k].forEach((v) => c.push(c[c.length - 1] + v));
    return [k, c];
  }),
) as Record<ShapeKey, number[]>;

/** Share of the day's solar energy made between `from` and `to` (hours from midnight, 0–24). `season` omitted = an average day of the year. */
export function sunShare(season: ShapeKey | undefined, from: number, to: number) {
  const c = CUM[season ?? 'year'];
  const at = (h: number) => {
    const p = Math.min(MINUTES, Math.max(0, h * 60));
    const k = Math.min(MINUTES - 1, Math.floor(p));
    return c[k] + (c[k + 1] - c[k]) * (p - k);
  };
  return at(to) - at(from);
}

/** When solar production starts and finishes on a typical day of the season (hours from midnight); null for an average day of the year. */
export function productionHours(season: ShapeKey | undefined): { start: number; end: number } | null {
  if (!season || season === 'year') return null;
  const w = PRODUCTION_WINDOW[season];
  return { start: w.start / 60, end: w.end / 60 };
}
