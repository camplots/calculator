import type { Period, SeasonKey, Tariff } from './sim';

/**
 * Shapes shared by the browser and the server, plus the few sizing rules the interactive day explorer's sliders need.
 * The pricing, recommendation engine, 10-year projections, plan comparison and report/CRM building live in `src/server/`
 * and only run in backend endpoints.
 */
export type Prices = { solarPerKw: number; battPerKwh: number; escalation: number; usageGrowth: number; panelW: number };
export type Home = { existingPv: number; loadScale: number[]; loadProfileKw?: number[]; tariff: Tariff; sunHours?: number; season?: SeasonKey };
export type ProfileStep = { hour: number; load: number; pv: number; sunHome: number; battSun: number; battOld: number; battGrid: number; gridHome: number; exportKw: number };
export type SystemProfile = { newPv: number; cap: number; inverter: number; steps: ProfileStep[] };
export type ProfileDayResult = {
  stepCount: number; loadKwh: number; pvKwh: number; solarPotentialKwh: number; solarDirectKwh: number; solarToBatteryKwh: number;
  batterySolarToHomeKwh: number; batteryCarryToHomeKwh: number; batteryGridToHomeKwh: number; gridHomeKwh: number;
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
  /** Annual-average daily profile, using the 4.2 kWh/kW/day Brisbane basis. */
  year1AnnualProfile: ProfileDayResult;
  year10AnnualProfile: ProfileDayResult;
};

export type Year = {
  cost: number; selfPct: number; gridChargeKwh: number; gridChargeCost: number;
  peakKwh: number; fillSeasons: number; winterSelfPct: number; battKwh: number;
};
export type Config = { newPv: number; cap: number; inverter: number; gridCharge: boolean; exportLimit?: number; threePhase?: boolean };
export type Option = Year & Config & {
  panelKw: number; upfront: number; yearlySaving: number; saving10: number; payback: number; tenYear: number; roi: number;
  cyclesYr: number; health10: number; years: number[]; cost10: number; isNoUpgrade?: boolean;
};
/** Solar-supplied household share. Grid-origin battery output and carry-in of unknown origin are excluded. */
export const solarSuppliedSharePercent = (flows: { load: number; gridHome: number; battGrid: number; battOld: number }) =>
  flows.load > 0 ? ((flows.load - flows.gridHome - flows.battGrid - flows.battOld) / flows.load) * 100 : 0;
/** Never presents a modelled profile as complete independence. >99% is an estimate for the stated model basis, not a year-round guarantee. */
export const modeledSelfPoweredLabel = (value: number) => value > 99 ? '>99%' : `${Math.floor(Math.max(0, value))}%`;

export type PickKey = 'overall' | 'payback' | 'independence' | 'roi' | 'alternative';
/** One recommended system. If the same system wins more than one measure it appears once, with all its labels (`keys`). */
export type Pick = { key: PickKey; keys: PickKey[]; label: string; blurb: string; o: Option };
export type GoalKey = 'independence' | 'payback' | 'roi' | 'overall';
export type Recommendation = {
  best: Option; baseline: Year; picks: Pick[]; goalPicks: Pick[]; roiTop3: Option[]; night: number; goals?: Record<GoalKey, Option>;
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
export const fmtKw = (v: number) => `${+v.toFixed(2)}`;
/** "37%", or "150%+" once the gap is huge (it is only a preview). */
export const upliftText = (pct: number) => (pct > 150 ? '150%+' : `${pct}%`);
