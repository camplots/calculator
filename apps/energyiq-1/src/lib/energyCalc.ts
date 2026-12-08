// EnergyIQ Calculation Engine — Advanced Energy Modelling

export const SOLAR_PEAK_HOURS = 4.2;
export const PANEL_KW = 0.485; // kW per panel
export const SOLAR_MIN_KW = 3.0;
export const SOLAR_MAX_KW = 13.3;
export const BATTERY_USABLE = 0.90; // 90% usable capacity

// Keep for backward compatibility
export const SOLAR_COST_PER_KW = 1700;
export const BATTERY_COST_PER_KWH = 1200;

// Smartshift plan caps max electricity price at 21.5c/kWh
export const SMARTSHIFT_CAP = 0.215;

// Bi-directional grid charging: 6c/kWh, max 30kWh/day, window 11am–2pm
export const GRID_BIDIR_RATE = 0.06;
export const GRID_BIDIR_MAX_KWH = 30;
export const BIDIR_START_HOUR = 11;
export const BIDIR_END_HOUR = 14; // exclusive (hours 11, 12, 13)

export const ESCALATION = 0.08;
export const CAPITAL_IMPROVEMENT_FACTOR = 0.80;
export const LEGACY_FIT_THRESHOLD = 0.20;
export const TRANSITION_FIT = 0.07;

// Battery brand sizes (kWh)
export const SUNGROW_SIZES = [12.8, 16.0, 19.2, 22.4, 25.6];
export const SIGENERGY_SIZES = [16, 24, 32, 40, 48];

// ── Battery pricing ──────────────────────────────────────────
const SUNGROW_COSTS: Record<number, number> = {
  12.8: 10000, 16.0: 12000, 19.2: 14000, 22.4: 16000, 25.6: 18000,
};
const SIGENERGY_COSTS: Record<number, number> = {
  16: 12500, 24: 16500, 32: 21000, 40: 25000, 48: 29500,
};

export function sungrowBatteryCost(kwh: number): number {
  return SUNGROW_COSTS[kwh] ?? Math.round(kwh * 820);
}
export function sigenergyCost(kwh: number): number {
  return SIGENERGY_COSTS[kwh] ?? Math.round(kwh * 780 + 1200);
}

// Solar install: tiered pricing (base + per-kW rate), rounded to $500
export function solarInstallCost(kw: number): number {
  if (kw <= 0) return 0;
  const BASE = 2800;
  let cost: number;
  if (kw <= 6.6) cost = BASE + kw * 1700;
  else if (kw <= 10) cost = BASE + 6.6 * 1700 + (kw - 6.6) * 1500;
  else cost = BASE + 6.6 * 1700 + 3.4 * 1500 + (kw - 10) * 1300;
  return Math.round(cost / 500) * 500;
}

// Battery install cost (brand-specific or generic legacy fallback)
export function batteryInstallCost(kwh: number, brand?: 'sungrow' | 'sigenergy' | null): number {
  if (kwh <= 0) return 0;
  if (brand === 'sungrow') return sungrowBatteryCost(kwh);
  if (brand === 'sigenergy') return sigenergyCost(kwh);
  return Math.round(kwh * BATTERY_COST_PER_KWH); // legacy
}

// Generate all valid solar sizes (panel counts from min to max)
export function getSolarSizes(): Array<{ panels: number; kw: number }> {
  const sizes: Array<{ panels: number; kw: number }> = [];
  const minPanels = Math.ceil(SOLAR_MIN_KW / PANEL_KW);
  for (let p = minPanels; p * PANEL_KW <= SOLAR_MAX_KW + 0.001; p++) {
    sizes.push({ panels: p, kw: Math.round(p * PANEL_KW * 1000) / 1000 });
  }
  return sizes;
}

// ── Tariff types ─────────────────────────────────────────────
export interface TariffConfig {
  type: 'tou' | 'flat';
  peakRate: number;
  shoulderRate: number;
  offPeakRate: number;
  flatRate: number;
  dailySupplyCharge: number;
  feedInTariff: number;
  peakStartHour: number;
  peakEndHour: number;
  shoulderStartHour: number;
  shoulderEndHour: number;
  isCappedPlan: boolean; // CL2 controlled load flag
  isSmartshift?: boolean; // caps max rate at 21.5c/kWh
}

export type TariffPeriod = 'peak' | 'shoulder' | 'offpeak';

export function getTariffPeriod(hour: number, t: TariffConfig): TariffPeriod {
  if (t.type === 'flat') return 'offpeak';
  if (hour >= t.peakStartHour && hour < t.peakEndHour) return 'peak';
  if (hour >= t.shoulderStartHour && hour < t.shoulderEndHour) return 'shoulder';
  return 'offpeak';
}

export function getTariffRate(hour: number, t: TariffConfig): number {
  let rate: number;
  if (t.type === 'flat') {
    rate = t.flatRate;
  } else {
    const p = getTariffPeriod(hour, t);
    rate = p === 'peak' ? t.peakRate : p === 'shoulder' ? t.shoulderRate : t.offPeakRate;
  }
  if (t.isSmartshift) rate = Math.min(rate, SMARTSHIFT_CAP);
  return rate;
}

export function getEffectiveFIT(t: TariffConfig, isNewInstall: boolean): number {
  if (isNewInstall && t.feedInTariff > LEGACY_FIT_THRESHOLD) return TRANSITION_FIT;
  return t.feedInTariff;
}

// Solar generation profile: bell curve centred at 12.5h
export function getSolarProfile(solarKw: number): number[] {
  const SIGMA2 = 5;
  const raw = Array.from({ length: 24 }, (_, h) =>
    Math.max(0, Math.exp(-Math.pow(h - 12.5, 2) / (2 * SIGMA2)))
  );
  const sum = raw.reduce((a, b) => a + b, 0);
  return sum > 0 ? raw.map(v => (v / sum) * solarKw * SOLAR_PEAK_HOURS) : raw;
}

// Base household load profile (relative weights)
const BASE_LOAD = [
  0.40, 0.35, 0.30, 0.30, 0.35, 0.50,  // 0–5am
  0.80, 1.40, 1.10, 0.90, 0.80, 0.75,  // 6–11am
  0.85, 0.80, 0.75, 0.85, 1.10, 1.60,  // 12–5pm
  2.20, 2.60, 2.40, 2.00, 1.40, 0.90,  // 6–11pm
];

export function getLoadProfile(
  dailyKwh: number,
  peakPct: number,
  shoulderPct: number,
  t: TariffConfig
): number[] {
  const baseSum = BASE_LOAD.reduce((a, b) => a + b, 0);
  const base = BASE_LOAD.map(v => (v / baseSum) * dailyKwh);

  let peakBase = 0, shoulderBase = 0, offBase = 0;
  for (let h = 0; h < 24; h++) {
    const p = getTariffPeriod(h, t);
    if (p === 'peak') peakBase += base[h];
    else if (p === 'shoulder') shoulderBase += base[h];
    else offBase += base[h];
  }

  const offPct = 100 - peakPct - shoulderPct;
  const targetPeak = dailyKwh * peakPct / 100;
  const targetShoulder = dailyKwh * shoulderPct / 100;
  const targetOff = dailyKwh * offPct / 100;

  return base.map((v, h) => {
    const p = getTariffPeriod(h, t);
    if (p === 'peak' && peakBase > 0) return v * targetPeak / peakBase;
    if (p === 'shoulder' && shoulderBase > 0) return v * targetShoulder / shoulderBase;
    if (p === 'offpeak' && offBase > 0) return v * targetOff / offBase;
    return v;
  });
}

export interface HourlyResult {
  hour: number;
  consumption: number;
  solarGen: number;
  solarToHome: number;
  solarToBattery: number;
  solarToGrid: number;
  batteryToHome: number;
  batteryFromGrid: number;
  gridImport: number;
  batterySoC: number;
  period: TariffPeriod;
  cost: number;
}

export interface SimulateOptions {
  isBiDirectional?: boolean;
}

// Main simulation: models a full 24-hour day
export function simulateDay(
  dailyConsumption: number,
  solarKw: number,
  batteryKwh: number,
  tariff: TariffConfig,
  peakPct: number,
  shoulderPct: number,
  isNewInstall = false,
  options: SimulateOptions = {}
): HourlyResult[] {
  const { isBiDirectional = false } = options;
  const consumption = getLoadProfile(dailyConsumption, peakPct, shoulderPct, tariff);
  const solar = getSolarProfile(solarKw);
  const usable = batteryKwh * BATTERY_USABLE;
  const fit = getEffectiveFIT(tariff, isNewInstall);
  let soc = 0;
  let bidirCharged = 0; // total grid charging today (capped at GRID_BIDIR_MAX_KWH)
  const results: HourlyResult[] = [];

  for (let h = 0; h < 24; h++) {
    const c = consumption[h];
    const s = solar[h];
    const period = getTariffPeriod(h, tariff);
    const rate = getTariffRate(h, tariff); // already applies Smartshift cap

    let solarToHome = Math.min(s, c);
    let deficit = c - solarToHome;
    let surplus = s - solarToHome;
    let solarToBattery = 0, solarToGrid = 0;
    let batteryToHome = 0, batteryFromGrid = 0;

    // 1. Solar surplus → charge battery
    if (surplus > 0 && soc < usable) {
      const charge = Math.min(surplus, usable - soc);
      solarToBattery = charge;
      soc += charge;
      surplus -= charge;
    }
    solarToGrid = surplus;

    // 2. Bi-directional grid charging: 11am–2pm at 6c/kWh, max 30kWh/day
    if (isBiDirectional && h >= BIDIR_START_HOUR && h < BIDIR_END_HOUR && soc < usable && bidirCharged < GRID_BIDIR_MAX_KWH) {
      const charge = Math.min(usable - soc, GRID_BIDIR_MAX_KWH - bidirCharged);
      batteryFromGrid = charge;
      soc += charge;
      bidirCharged += charge;
    }

    // 3. Battery → home (discharge whenever there's a deficit)
    if (deficit > 0 && soc > 0) {
      batteryToHome = Math.min(deficit, soc);
      soc -= batteryToHome;
      deficit -= batteryToHome;
    }

    // 4. Remaining deficit from grid
    const homeGridImport = deficit;
    const gridImport = homeGridImport + batteryFromGrid;

    const gridCost = homeGridImport * rate + batteryFromGrid * GRID_BIDIR_RATE;
    const fitCredit = solarToGrid * fit;
    const supplyCost = h === 0 ? tariff.dailySupplyCharge : 0;
    const cost = gridCost - fitCredit + supplyCost;

    results.push({
      hour: h, consumption: c, solarGen: s,
      solarToHome, solarToBattery, solarToGrid,
      batteryToHome, batteryFromGrid, gridImport,
      batterySoC: soc, period, cost,
    });
  }
  return results;
}

export interface ScenarioResult {
  name: string;
  solarKw: number;
  batteryKwh: number;
  batteryBrand: 'sungrow' | 'sigenergy' | null;
  installCost: number;
  dailyCost: number;
  annualCost: number;
  year1Savings: number;
  paybackYears: number | null;
  cumSavings10yr: number;
  netReturn10yr: number;
  selfSufficiencyPct: number;
  propertyValueAdd: number;
  effectiveNetInvestment: number;
  adjustedPaybackYears: number | null;
  adjustedNetReturn10yr: number;
  adjustedROI10yr: number;
  hourly: HourlyResult[];
  isLegacyFIT: boolean;
  isBiDirectional: boolean;
  panelCount: number;
  isRetrofit: boolean;
}

export function calcScenario(
  name: string,
  newSolarKw: number,       // NEW solar panels added (0 = retrofit battery only)
  batteryKwh: number,
  baselineDailyCost: number,
  dailyConsumption: number,
  tariff: TariffConfig,
  peakPct: number,
  shoulderPct: number,
  options: {
    existingSolarKw?: number;
    isNewInstall?: boolean;
    isBiDirectional?: boolean;
    batteryBrand?: 'sungrow' | 'sigenergy' | null;
    panelCount?: number;
    isRetrofit?: boolean;
  } = {}
): ScenarioResult {
  const {
    existingSolarKw = 0,
    isBiDirectional = false,
    batteryBrand = null,
    panelCount = 0,
    isRetrofit = false,
  } = options;

  const effectiveSolarKw = newSolarKw + existingSolarKw;
  const isNewPanels = newSolarKw > 0;
  const modTariff = { ...tariff, feedInTariff: getEffectiveFIT(tariff, isNewPanels) };

  const hourly = simulateDay(
    dailyConsumption, effectiveSolarKw, batteryKwh, modTariff,
    peakPct, shoulderPct, isNewPanels,
    { isBiDirectional }
  );

  const dailyCost = hourly.reduce((s, h) => s + h.cost, 0);
  const annualCost = dailyCost * 365;
  const baselineAnnual = baselineDailyCost * 365;
  const year1Savings = baselineAnnual - annualCost;

  // Install cost: only new solar + battery
  const installCost = solarInstallCost(newSolarKw) + batteryInstallCost(batteryKwh, batteryBrand);

  const savings10yr = Array.from({ length: 10 }, (_, i) => year1Savings * Math.pow(1 + ESCALATION, i));
  const cumSavings10yr = savings10yr.reduce((a, b) => a + b, 0);
  const netReturn10yr = cumSavings10yr - installCost;

  let cumSavings = 0, paybackYears: number | null = null;
  for (let yr = 1; yr <= 30; yr++) {
    cumSavings += year1Savings * Math.pow(1 + ESCALATION, yr - 1);
    if (cumSavings >= installCost && paybackYears === null) paybackYears = yr;
  }

  const totalC = hourly.reduce((s, h) => s + h.consumption, 0);
  const totalGridHome = hourly.reduce((s, h) => s + Math.max(0, h.gridImport - h.batteryFromGrid), 0);
  const selfSufficiencyPct = totalC > 0
    ? Math.max(0, Math.min(100, (1 - totalGridHome / totalC) * 100))
    : 0;

  const propertyValueAdd = installCost * CAPITAL_IMPROVEMENT_FACTOR;
  const effectiveNetInvestment = installCost * (1 - CAPITAL_IMPROVEMENT_FACTOR);
  let adjCum = 0, adjustedPaybackYears: number | null = null;
  for (let yr = 1; yr <= 30; yr++) {
    adjCum += year1Savings * Math.pow(1 + ESCALATION, yr - 1);
    if (adjCum >= effectiveNetInvestment && adjustedPaybackYears === null) adjustedPaybackYears = yr;
  }
  const adjustedNetReturn10yr = cumSavings10yr - effectiveNetInvestment;
  const adjustedROI10yr = effectiveNetInvestment > 0
    ? (adjustedNetReturn10yr / effectiveNetInvestment) * 100 : 0;

  return {
    name, solarKw: newSolarKw, batteryKwh, batteryBrand: batteryBrand ?? null, installCost,
    dailyCost, annualCost, year1Savings, paybackYears,
    cumSavings10yr, netReturn10yr, selfSufficiencyPct,
    propertyValueAdd, effectiveNetInvestment, adjustedPaybackYears,
    adjustedNetReturn10yr, adjustedROI10yr, hourly,
    isLegacyFIT: tariff.feedInTariff > LEGACY_FIT_THRESHOLD,
    isBiDirectional, panelCount, isRetrofit,
  };
}

// Baseline daily cost including FIT credits for solar customers
export function calcBaselineCost(
  dailyImport: number,
  peakPct: number,
  shoulderPct: number,
  tariff: TariffConfig,
  dailySolarExport = 0,
): number {
  const offPct = 100 - peakPct - shoulderPct;
  // Use an off-peak hour (2am) that falls outside peak/shoulder windows
  const offPeakHour = 2;
  let importCost: number;
  if (tariff.type === 'flat') {
    importCost = dailyImport * getTariffRate(0, tariff);
  } else {
    importCost =
      dailyImport * (peakPct / 100) * getTariffRate(tariff.peakStartHour, tariff) +
      dailyImport * (shoulderPct / 100) * getTariffRate(tariff.shoulderStartHour, tariff) +
      dailyImport * (offPct / 100) * getTariffRate(offPeakHour, tariff);
  }
  const fitCredit = dailySolarExport * tariff.feedInTariff;
  return importCost - fitCredit + tariff.dailySupplyCharge;
}

// ── Combination generator ─────────────────────────────────────
export interface CombinationConfig {
  label: string;
  panelCount: number;
  newSolarKw: number;
  batteryKwh: number;
  batteryBrand: 'sungrow' | 'sigenergy' | null;
  isRetrofit: boolean;
  installCost: number;
  sectionKey: 'solar' | 'sungrow' | 'sigenergy' | 'retrofit';
}

export function generateCombinations(
  hasExistingSolar: boolean,
  existingSolarKw: number
): CombinationConfig[] {
  const combos: CombinationConfig[] = [];
  const solarSizes = getSolarSizes();

  // Solar only
  for (const { panels, kw } of solarSizes) {
    combos.push({
      label: `${panels} panels (${kw.toFixed(2)} kW)`,
      panelCount: panels, newSolarKw: kw, batteryKwh: 0,
      batteryBrand: null, isRetrofit: false,
      installCost: solarInstallCost(kw), sectionKey: 'solar',
    });
  }

  // Battery retrofit on existing solar (no new panels)
  if (hasExistingSolar && existingSolarKw > 0) {
    for (const kwh of SUNGROW_SIZES) {
      combos.push({
        label: `Sungrow ${kwh} kWh (battery retrofit)`,
        panelCount: 0, newSolarKw: 0, batteryKwh: kwh,
        batteryBrand: 'sungrow', isRetrofit: true,
        installCost: sungrowBatteryCost(kwh), sectionKey: 'retrofit',
      });
    }
    for (const kwh of SIGENERGY_SIZES) {
      combos.push({
        label: `Sigenergy ${kwh} kWh (battery retrofit)`,
        panelCount: 0, newSolarKw: 0, batteryKwh: kwh,
        batteryBrand: 'sigenergy', isRetrofit: true,
        installCost: sigenergyCost(kwh), sectionKey: 'retrofit',
      });
    }
  }

  // Solar + Sungrow battery
  for (const { panels, kw } of solarSizes) {
    for (const kwh of SUNGROW_SIZES) {
      combos.push({
        label: `${panels} panels + Sungrow ${kwh} kWh`,
        panelCount: panels, newSolarKw: kw, batteryKwh: kwh,
        batteryBrand: 'sungrow', isRetrofit: false,
        installCost: solarInstallCost(kw) + sungrowBatteryCost(kwh), sectionKey: 'sungrow',
      });
    }
  }

  // Solar + Sigenergy battery
  for (const { panels, kw } of solarSizes) {
    for (const kwh of SIGENERGY_SIZES) {
      combos.push({
        label: `${panels} panels + Sigenergy ${kwh} kWh`,
        panelCount: panels, newSolarKw: kw, batteryKwh: kwh,
        batteryBrand: 'sigenergy', isRetrofit: false,
        installCost: solarInstallCost(kw) + sigenergyCost(kwh), sectionKey: 'sigenergy',
      });
    }
  }

  return combos;
}

export function parseHour(s: string): number {
  const m = s.trim().toLowerCase().match(/^(\d+)(am|pm)?$/);
  if (!m) return 0;
  let h = parseInt(m[1]);
  const p = m[2] || '';
  if (p === 'pm' && h !== 12) h += 12;
  if (p === 'am' && h === 12) h = 0;
  return h;
}

export function formatHour(h: number): string {
  if (h === 0) return '12am';
  if (h < 12) return `${h}am`;
  if (h === 12) return '12pm';
  return `${h - 12}pm`;
}

export function fmt$(n: number, decimals = 0): string {
  return '$' + Math.abs(n).toLocaleString('en-AU', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
