import type { TariffConfig } from '@/lib/energyCalc';

export interface BillData {
  name: string;
  address: string;
}

export interface TariffData extends TariffConfig {
  hasHWTimer: boolean;
  isSmartshift: boolean;
}

export interface ConsumptionData {
  dailyGridImport: number;
  // TOU: actual kWh per period (primary input)
  billPeakKwh: number;
  billShoulderKwh: number;
  billOffPeakKwh: number;
  // Derived or manually set usage distribution
  peakPercent: number;
  shoulderPercent: number;
  // Flat rate: estimated % of usage during daytime solar hours (8am–4pm)
  dayTimePercent: number;
  notes: string;
  hasSolar: boolean;
  existingSolarKw: number;
  dailySolarExport: number;
  hasBattery: boolean;
  existingBatteryKwh: number;
}

export interface CalculatorState {
  bill: BillData;
  tariff: TariffData;
  consumption: ConsumptionData;
}

export const DEFAULT_TARIFF: TariffData = {
  type: 'tou',
  peakRate: 0.44,
  shoulderRate: 0.29,
  offPeakRate: 0.22,
  flatRate: 0.30,
  dailySupplyCharge: 1.31,
  feedInTariff: 0,
  peakStartHour: 16,
  peakEndHour: 21,
  shoulderStartHour: 7,
  shoulderEndHour: 16,
  isCappedPlan: false,
  isSmartshift: false,
  hasHWTimer: false,
};

export const DEFAULT_CONSUMPTION: ConsumptionData = {
  dailyGridImport: 20,
  billPeakKwh: 0,
  billShoulderKwh: 0,
  billOffPeakKwh: 0,
  peakPercent: 40,
  shoulderPercent: 35,
  dayTimePercent: 40,
  notes: '',
  hasSolar: false,
  existingSolarKw: 6.6,
  dailySolarExport: 2.2,
  hasBattery: false,
  existingBatteryKwh: 10,
};

export const DEFAULT_BILL: BillData = {
  name: '',
  address: '',
};

export const STEP_LABELS = [
  'Bill Upload',
  'Tariff & Rates',
  'Consumption & Solar',
  'Energy Preview',
  'Cost Projections',
  'Recommendations',
];
