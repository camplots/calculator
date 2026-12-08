import type { Period, SeasonKey, Tariff } from './sim';

/**
 * Shapes shared by the browser and the server, plus the few sizing rules the interactive day explorer's sliders need.
 * The pricing, recommendation engine, 10-year projections, plan comparison and report/CRM building live in `src/server/`
 * and only run in backend endpoints.
 */
export type Prices = { solarPerKw: number; battPerKwh: number; escalation: number; usageGrowth: number; panelW: number };
export type Home = { existingPv: number; loadScale: number[]; loadProfileKw?: number[]; tariff: Tariff; sunHours?: number; season?: SeasonKey };
export type ProfileStep = { hour: number; load: number; pv: number; sunHome: number; battSun: number; battOld: number; battOldSun: number; battGrid: number; gridHome: number; exportKw: number };
export type SystemProfile = { newPv: number; cap: number; inverter: number; steps: ProfileStep[] };
export type ProfileDayResult = {
  stepCount: number; loadKwh: number; pvKwh: number; solarPotentialKwh: number; solarDirectKwh: number; solarToBatteryKwh: number;
  batterySolarToHomeKwh: number; batteryCarryToHomeKwh: number; batteryCarrySolarKwh: number; batteryGridToHomeKwh: number; gridHomeKwh: number;
  batteryGridKwh: number; exportKwh: number; clippedKwh: number; curtailedKwh: number;
  arrayKw: number; sunHoursPerKwDay: number; seasonLabel: string; dailyCost: number; selfPct: number;
  tariffMode: Tariff['mode']; importByPeriod: Record<Period, { kwh: number; cost: number }>;
  mainMeterImports: { kwh: number; cost: number }; exportCredit: number; supplyCost: number; controlledLoadCost: number;
};
export type CandidateProfileEvaluation = {
  newPv: number; cap: number; inverter: number; year1: ProfileDayResult; year10: ProfileDayResult;
};
export type EvaluatedSystem = {
  option: Option;
  /** Bill-season profile, retaining the exact visitor-selected seasonal yield. */
  year1Profile: ProfileDayResult;
  year10Profile: ProfileDayResult;
  /** Annual-average daily profile: the day run in each of the four seasons and averaged, the same way as the headline figures. */
  year1AnnualProfile: ProfileDayResult;
  year10AnnualProfile: ProfileDayResult;
};

export type Year = {
  cost: number; selfPct: number; gridChargeKwh: number; gridChargeCost: number;
  peakKwh: number; fillSeasons: number; winterSelfPct: number; battKwh: number;
};
export type Config = { newPv: number; cap: number; inverter: number; gridCharge: boolean; exportLimit?: number; threePhase?: boolean };
export type Option = Year & Config & {
  panelKw: number; upfront: number; yearlySaving: number; saving10: number; payback: number; tenYear: number; /** Total savings over 10 years as a % of the outlay today. */ roi: number;
  cyclesYr: number; health10: number; years: number[]; cost10: number;
};
/**
 * Solar-supplied household share: everything the home used that came from solar, either straight from the panels or out of the battery.
 * Battery output counts as solar when the energy went in from solar, whether that was today or on an earlier day (`battOldSun`).
 * Only grid-origin battery output (`battGrid`, and the rest of `battOld`) and grid imports are left out.
 */
export const solarSuppliedSharePercent = (flows: { load: number; gridHome: number; battGrid: number; battOld: number; battOldSun: number }) =>
  flows.load > 0 ? ((flows.load - flows.gridHome - flows.battGrid - (flows.battOld - flows.battOldSun)) / flows.load) * 100 : 0;
/** Never presents a modelled profile as complete independence. >99% is an estimate for the stated model basis, not a year-round guarantee. */
export const modeledSelfPoweredLabel = (value: number) => value > 99 ? '>99%' : `${Math.floor(Math.max(0, value))}%`;

/** "Close to 100%": the solar-supplied share a system must reach to count as energy independent. A modelled 100% is never stated, because there is always some loss or grid draw. */
export const INDEPENDENCE_TARGET = 99;

export type PickKey = 'overall' | 'payback' | 'independence' | 'roi';
/** One category's winner. If the same system wins more than one category, each category still has its own pick. */
export type Pick = { key: PickKey; keys: PickKey[]; label: string; blurb: string; o: Option };
export type GoalKey = PickKey;
/** The four categories, in display order, with the names shown everywhere in the app. */
export const GOAL_ORDER: GoalKey[] = ['overall', 'payback', 'roi', 'independence'];
export const GOAL_LABELS: Record<GoalKey, string> = {
  overall: 'Best overall',
  payback: 'Fastest break even',
  roi: 'Strongest ROI',
  independence: 'Most energy independent',
};
export type Recommendation = {
  best: Option; baseline: Year; /** Today's bill, line by line, on the same basis as each system's `year1AnnualProfile`. */ todayProfile: ProfileDayResult; picks: Pick[]; goalPicks: Pick[]; roiTop3: Option[]; night: number; goals?: Record<GoalKey, Option | null>;
  /** Every eligible system with year-one/year-ten annual-average and exact visitor bill-season profile outputs. */
  evaluatedSystems: EvaluatedSystem[];
  /** Every eligible candidate evaluated on the visitor's exact calibrated season profile at 3-minute resolution. */
  profileEvaluations: CandidateProfileEvaluation[];
};

/** One way the better-plan version beats the visitor's current-plan one. */
export type Win = { key: 'roi' | 'upfront' | 'payback'; label: string; pct: number };
export type PlanFigures = {
  newPv: number; panelKw: number; cap: number; inverter: number;
  upfront: number; yearlySaving: number; payback: number; tenYear: number; roi: number; selfPct: number;
};
export type Uplift = {
  figures: { planSaving: number; billYear: number; current: PlanFigures; plan: PlanFigures };
  better: boolean;
  wins: Win[];
  barCurrent: number;
  barPlan: number;
};

// ---- sizing rules the system sliders use ----
/** Smallest new solar system we'll recommend (kW). */
export const MIN_NEW_PV = 3.6;
/** Usable battery sizes (kWh). */
export const BATTERY_SIZES = [9.6, 12.8, 16, 19.2, 22.4, 24, 25.6, 32, 40, 48];
/** In 3-phase homes, batteries over this size step up to a 20 kW inverter. */
export const THREE_PHASE_CAP = 24;
/** Inverter for a battery size: 10 kW on single-phase; 3-phase steps up to 20 kW above 24 kWh. */
export const inverterFor = (cap: number, threePhase: boolean) => (cap <= 0 ? 5 : threePhase && cap > THREE_PHASE_CAP + 1e-6 ? 20 : 10);
/** Panel size in kW. */
export const panelKw = (p: { panelW: number }) => Math.max(0.1, p.panelW / 1000);
/** Typical warranty: at least 70% of capacity after 10 years. */
export const WARRANTY_HEALTH = 0.7;
/** Panels come in 475 W steps, so sizes like 5.225 kW and 14.725 kW need three decimals to match the panel count. */
export const fmtKw = (v: number) => `${+v.toFixed(3)}`;
/** "37%", or "150%+" once the gap is huge (it is only a preview). */
export const upliftText = (pct: number) => (pct > 150 ? '150%+' : `${pct}%`);
