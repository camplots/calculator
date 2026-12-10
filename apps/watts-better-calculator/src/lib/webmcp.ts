import { useEffect } from 'react';
import { calculateDay } from 'zitejs/api';
import { DEFAULT_HOURS, SEASONS, type SeasonKey, type Settings, type Tariff } from './sim';

type EnergyDayInput = {
  dailyUsageKwh: number;
  proposedSolarKw: number;
  batteryKwh: number;
  existingSolarKw?: number;
  season?: SeasonKey;
  tariffMode?: 'flat' | 'tou';
  flatRateCents?: number;
  peakRateCents?: number;
  shoulderRateCents?: number;
  offPeakRateCents?: number;
  supplyChargeCentsPerDay?: number;
};

type WebMCPTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean; consequentialHint: boolean };
  execute: (input: EnergyDayInput) => Promise<Record<string, unknown>>;
};

type ModelContext = {
  registerTool: (tool: WebMCPTool, options?: { signal?: AbortSignal }) => Promise<void>;
};

const inputSchema = {
  type: 'object',
  properties: {
    dailyUsageKwh: { type: 'number', minimum: 0.1, maximum: 200, description: 'The home’s total electricity use in an average day, in kWh.' },
    proposedSolarKw: { type: 'number', minimum: 0, maximum: 30, description: 'New/additional solar panel capacity being modelled, in kW; add existingSolarKw for panels already installed.' },
    batteryKwh: { type: 'number', minimum: 0, maximum: 100, description: 'Battery capacity being modelled, in kWh. Use 0 for no battery.' },
    existingSolarKw: { type: 'number', minimum: 0, maximum: 30, description: 'Existing solar capacity, in kW; defaults to 0.' },
    season: { type: 'string', enum: ['summer', 'autumn', 'winter', 'spring'], description: 'Season for the simulated day; defaults to spring.' },
    tariffMode: { type: 'string', enum: ['flat', 'tou'], description: 'Flat-rate or time-of-use tariff; defaults to time-of-use.' },
    flatRateCents: { type: 'number', minimum: 0, maximum: 200, description: 'Flat electricity rate in cents/kWh; default 33.' },
    peakRateCents: { type: 'number', minimum: 0, maximum: 200, description: 'Peak rate in cents/kWh; default 45.' },
    shoulderRateCents: { type: 'number', minimum: 0, maximum: 200, description: 'Shoulder rate in cents/kWh; default 30.' },
    offPeakRateCents: { type: 'number', minimum: 0, maximum: 200, description: 'Off-peak rate in cents/kWh; default 22.' },
    supplyChargeCentsPerDay: { type: 'number', minimum: 0, maximum: 2000, description: 'Daily electricity supply charge in cents; defaults to 0.' },
  },
  required: ['dailyUsageKwh', 'proposedSolarKw', 'batteryKwh'],
  additionalProperties: false,
};

const outputSchema = {
  type: 'object',
  properties: {
    season: { type: 'string' },
    assumptions: { type: 'array', items: { type: 'string' } },
    householdUseKwh: { type: 'number' },
    solarGeneratedKwh: { type: 'number' },
    solarUsedDirectlyKwh: { type: 'number' },
    solarExportedKwh: { type: 'number' },
    gridImportKwh: { type: 'number' },
    batteryCapacityKwh: { type: 'number' },
    batterySolarToHomeKwh: { type: 'number' },
    batteryToHomeKwh: { type: 'number' },
    netDailyCostAud: { type: 'number' },
    estimatedDailyCostWithoutSolarOrBatteryAud: { type: 'number' },
    estimatedDailySavingsAud: { type: 'number' },
    exportCreditAud: { type: 'number' },
  },
  required: ['season', 'assumptions', 'householdUseKwh', 'solarGeneratedKwh', 'solarUsedDirectlyKwh', 'solarExportedKwh', 'gridImportKwh', 'batteryCapacityKwh', 'batterySolarToHomeKwh', 'batteryToHomeKwh', 'netDailyCostAud', 'estimatedDailyCostWithoutSolarOrBatteryAud', 'estimatedDailySavingsAud', 'exportCreditAud'],
};

function baselineDailyLoadKwh() {
  const dt = 24 / 480;
  return Array.from({ length: 480 }, (_, i) => {
    const h = i * dt + dt / 2;
    const morning = 1.3 * Math.exp(-Math.pow((h - 7.2) / 1.1, 2));
    const evening = 2.6 * Math.exp(-Math.pow((h - 18.8) / 1.8, 2));
    const midday = 0.35 * Math.exp(-Math.pow((h - 13) / 2.5, 2));
    return (0.4 + morning + evening + midday) * dt;
  }).reduce((sum, kwh) => sum + kwh, 0);
}

async function calculateEnergyDay(input: EnergyDayInput) {
  const season = input.season ?? 'spring';
  const tariffMode = input.tariffMode ?? 'tou';
  const tariff: Tariff = {
    mode: tariffMode,
    flat: input.flatRateCents ?? 33,
    peak: input.peakRateCents ?? 45,
    shoulder: input.shoulderRateCents ?? 30,
    offpeak: input.offPeakRateCents ?? 22,
    hours: [...DEFAULT_HOURS],
    feedIn: 3,
    supply: input.supplyChargeCentsPerDay ?? 0,
  };
  const seasonSunHours = SEASONS.find((s) => s.key === season)!.sun;
  const settings: Settings = {
    existingPv: input.existingSolarKw ?? 0,
    newPv: input.proposedSolarKw,
    cap: input.batteryKwh,
    inverter: input.batteryKwh > 0 ? 10 : 5,
    gridCharge: false,
    loadScale: Array(24).fill(input.dailyUsageKwh / baselineDailyLoadKwh()),
    sunHours: seasonSunHours,
    season,
    tariff,
  };
  const result = await calculateDay({ settings });
  const day = result.daily;
  const assumptions = ['Household use follows the planner’s standard daily load shape, scaled to the supplied daily kWh.'];
  if (input.season === undefined) assumptions.push('Spring was used because no season was supplied.');
  if (input.tariffMode === undefined) assumptions.push('A time-of-use tariff was used.');
  if (input.flatRateCents === undefined && tariffMode === 'flat') assumptions.push('The default flat rate of 33 cents/kWh was used.');
  if (input.peakRateCents === undefined && tariffMode === 'tou') assumptions.push('The default peak rate of 45 cents/kWh was used.');
  if (input.shoulderRateCents === undefined && tariffMode === 'tou') assumptions.push('The default shoulder rate of 30 cents/kWh was used.');
  if (input.offPeakRateCents === undefined && tariffMode === 'tou') assumptions.push('The default off-peak rate of 22 cents/kWh was used.');
  assumptions.push('The planner’s fixed solar export credit of 3 cents/kWh was used.');
  if (input.existingSolarKw === undefined) assumptions.push('No existing solar was assumed.');
  if (input.tariffMode === 'tou' || input.tariffMode === undefined) assumptions.push('The planner’s standard time-of-use hour bands were used.');
  if (input.supplyChargeCentsPerDay === undefined) assumptions.push('Supply charge was excluded because none was supplied.');
  const netDailyCostAud = day.importCost - day.exportCredit + day.supplyCost + day.clCost;
  return {
    season,
    assumptions,
    householdUseKwh: day.load,
    solarGeneratedKwh: day.pv,
    solarUsedDirectlyKwh: day.sunHome,
    solarExportedKwh: day.exportE,
    gridImportKwh: day.gridHome,
    batteryCapacityKwh: input.batteryKwh,
    batterySolarToHomeKwh: day.battSun,
    batteryToHomeKwh: day.battSun + day.battOld + day.battGrid,
    netDailyCostAud,
    estimatedDailyCostWithoutSolarOrBatteryAud: day.noSolarCost,
    estimatedDailySavingsAud: day.noSolarCost - netDailyCostAud,
    exportCreditAud: day.exportCredit,
  };
}

export function useWebMCP() {
  useEffect(() => {
    let controller: AbortController | null = null;
    let cancelled = false;
    void (async () => {
      const token = 'A3orgNTXPatVj874Q2g1YYVJyOVludAUEEanrkxQIFvBkn7lZ+ovgfWM3DkVL0Rh7voWxEIDPX8Q6KFE65QaUQkAAAB5eyJvcmlnaW4iOiJodHRwczovL3dhdHRzYmV0dGVyLmNvbS5hdTo0NDMiLCJmZWF0dXJlIjoiV2ViTUNQIiwiZXhwaXJ5IjoxODA2MzY0ODAwLCJpc1N1YmRvbWFpbiI6dHJ1ZSwiaXNUaGlyZFBhcnR5Ijp0cnVlfQ==';
      if (!document.querySelector('meta[data-wb-webmcp-trial]')) {
        const meta = document.createElement('meta');
        meta.httpEquiv = 'origin-trial';
        meta.content = token;
        meta.dataset.wbWebmcpTrial = 'true';
        document.head.append(meta);
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (cancelled) return;
      const context = (document as Document & { modelContext?: ModelContext }).modelContext;
      if (!context) return;
      controller = new AbortController();
      const tool: WebMCPTool = {
      name: 'calculate_home_energy_day',
      description: 'Simulate one day of household electricity use, rooftop solar, battery flows, grid imports, exports and estimated energy costs.',
      inputSchema,
      outputSchema,
      annotations: { readOnlyHint: true, consequentialHint: false },
      execute: async (input) => {
        const range = (name: string, value: number | undefined, min: number, max: number) => {
          if (value !== undefined && (!Number.isFinite(value) || value < min || value > max)) throw new Error(`${name} must be between ${min} and ${max}.`);
        };
        range('dailyUsageKwh', input.dailyUsageKwh, 0.1, 200);
        range('proposedSolarKw', input.proposedSolarKw, 0, 30);
        range('batteryKwh', input.batteryKwh, 0, 100);
        range('existingSolarKw', input.existingSolarKw, 0, 30);
        range('flatRateCents', input.flatRateCents, 0, 200);
        range('peakRateCents', input.peakRateCents, 0, 200);
        range('shoulderRateCents', input.shoulderRateCents, 0, 200);
        range('offPeakRateCents', input.offPeakRateCents, 0, 200);
        range('supplyChargeCentsPerDay', input.supplyChargeCentsPerDay, 0, 2000);
        return calculateEnergyDay(input);
      },
    };
      void context.registerTool(tool, { signal: controller.signal }).catch((error: unknown) => {
        if (!controller?.signal.aborted) console.warn('Could not register the Home Energy Day WebMCP tool.', error);
      });
    })();
    return () => {
      cancelled = true;
      controller?.abort();
    };
  }, []);
}
