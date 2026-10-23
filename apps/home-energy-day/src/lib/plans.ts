import type { Option } from './optimise';
import type { Tariff } from './sim';

/**
 * The plan behind the "better with the right plan" preview: free power in a midday window, like the South East Queensland
 * Solar Sharer offer and several battery-friendly retail plans. It only sizes the preview — the free planner itself always
 * models the visitor's own plan, and picking a real plan and battery happens in their Portal.
 */
export const PREVIEW_PLAN = { window: { start: 11, end: 14 }, gridChargeRate: 0, freeCapKwh: 24 };
export const previewTariff = (t: Tariff): Tariff => ({ ...t, ...PREVIEW_PLAN });

/** One way the better-plan version beats the visitor's current-plan one. */
export type Win = { key: 'roi' | 'upfront' | 'payback'; label: string; pct: number };

/** The numbers for one system on one plan. Only saved with the visitor's Portal — the free pages never show them. */
export type PlanFigures = {
  newPv: number; panelKw: number; cap: number; inverter: number;
  upfront: number; yearlySaving: number; payback: number; tenYear: number; roi: number; selfPct: number;
};

/** How much better the visitor's results could be on a battery-friendly plan, boiled down to what the free preview may show. */
export type Uplift = {
  /** The figures behind the percentages, kept for the visitor's Portal (they unlock it by signing up). */
  figures: {
    /** What this year's bill drops by from the plan alone, before any new equipment. */
    planSaving: number;
    /** Today's yearly electricity cost, with no new equipment. */
    billYear: number;
    current: PlanFigures;
    plan: PlanFigures;
  };
  /** At least one measure is better by 3% or more. */
  better: boolean;
  /** The measures that are better, biggest first, as whole percentages. */
  wins: Win[];
  /** Bar lengths (0–1) for the return on the visitor's money on each plan, so the picture shows the gap without the dollars. */
  barCurrent: number;
  barPlan: number;
};

type Run = { best: Option; baseline: { cost: number } };

/**
 * Compare the best system on the visitor's own plan (`a`) with the best system on the preview plan (`b`), both against today's bill.
 * The plan on its own is worth something before any upgrade (today's bill on the old plan vs on the new one), so that is counted
 * in the better-plan version. Everything is measured simply, in the same way for both.
 */
export function upliftOf(a: Run, b: Run): Uplift {
  const planSaving = Math.max(0, a.baseline.cost - b.baseline.cost);
  const roiA = Math.max(0, a.best.roi);
  const roiB = b.best.upfront > 0 ? Math.max(0, ((b.best.tenYear + planSaving * 10) / b.best.upfront) * 100) : 0;
  const roiPct = roiA > 1 ? ((roiB - roiA) / roiA) * 100 : roiB > 1 ? 100 : 0;
  const upfrontPct = a.best.upfront > 0 ? ((a.best.upfront - b.best.upfront) / a.best.upfront) * 100 : 0;
  const yearA = Math.max(0, a.best.yearlySaving);
  const yearB = Math.max(0, b.best.yearlySaving) + planSaving;
  const payA = yearA > 1 ? a.best.upfront / yearA : 99;
  const payB = yearB > 1 ? b.best.upfront / yearB : 99;
  const payPct = payA < 99 ? ((payA - payB) / payA) * 100 : 0;
  const wins = ([
    { key: 'roi', label: 'better return on your money', pct: roiPct },
    { key: 'upfront', label: 'lower upfront cost', pct: upfrontPct },
    { key: 'payback', label: 'faster payback', pct: payPct },
  ] as Win[]).filter((w) => w.pct >= 3).map((w) => ({ ...w, pct: Math.round(w.pct) })).sort((x, y) => y.pct - x.pct);
  const top = Math.max(roiA, roiB, 1);
  const fig = (o: Option, yearly: number, tenYear: number, roi: number): PlanFigures => ({
    newPv: o.newPv, panelKw: o.panelKw, cap: o.cap, inverter: o.inverter, upfront: o.upfront,
    yearlySaving: yearly, payback: yearly > 1 ? o.upfront / yearly : 99, tenYear, roi, selfPct: o.selfPct,
  });
  return {
    better: wins.length > 0, wins, barCurrent: roiA / top, barPlan: roiB / top,
    figures: {
      planSaving,
      billYear: a.baseline.cost,
      current: fig(a.best, yearA, a.best.tenYear, roiA),
      plan: fig(b.best, yearB, b.best.tenYear + planSaving * 10, roiB),
    },
  };
}

/** "37%", or "150%+" once the gap is huge (it is only a preview). */
export const upliftText = (pct: number) => (pct > 150 ? '150%+' : `${pct}%`);

/**
 * The kinds of plan a home battery can be linked to, from the Brisbane plans workbook. Kept to the kind of plan on purpose:
 * named plans, current rates and which exact battery models connect to which plan are what the Portal compares.
 */
export type PlanKind = {
  key: 'current' | 'tou' | 'vpp' | 'wholesale';
  title: string;
  tagline: string;
  /** Does it work with any battery, or only the brands the plan lists? */
  works: 'any' | 'listed';
  /** Can the battery charge from the grid, and when? */
  grid: string;
  /** Who decides when the battery charges and discharges. */
  control: string;
  /** Do you have to change electricity retailer? */
  switchRetailer: boolean;
  /** The one thing to watch for. */
  watch: string;
};

export const PLAN_KINDS: PlanKind[] = [
  {
    key: 'current', title: 'Your current plan', tagline: 'Where every result so far comes from.',
    works: 'any', grid: 'Only if your plan has cheap hours', control: 'You', switchRetailer: false,
    watch: 'No battery bonuses: savings come from your own solar and from avoiding peak rates.',
  },
  {
    key: 'tou', title: 'Battery-friendly time-of-use', tagline: 'Free or cheap power in the middle of the day, and better rates for evening exports.',
    works: 'any', grid: 'Yes, in the cheap window', control: 'You set the schedule', switchRetailer: true,
    watch: 'Rates and windows change often, and some credits are lost if you import at the wrong times.',
  },
  {
    key: 'vpp', title: 'Virtual power plant (VPP)', tagline: 'The retailer can call on your battery for short “events” and pays you for it.',
    works: 'listed', grid: 'During events', control: 'The retailer, during events', switchRetailer: true,
    watch: 'A battery can only join one VPP, and payments depend on how many events are actually called.',
  },
  {
    key: 'wholesale', title: 'Wholesale-price plan', tagline: 'Your battery follows the live electricity price, charging when it is cheap and exporting when it spikes.',
    works: 'listed', grid: 'Yes, automatically', control: 'The retailer, all the time', switchRetailer: true,
    watch: 'Bills can swing with the market. Protection is an average price cap, not a limit on every spike.',
  },
];
