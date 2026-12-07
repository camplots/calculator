import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { DEFAULT_PRICES, Home, Prices, annual, costOf, inverterFor, optimise, panelKw, project, projectionBaselines, solarRate } from '../server/optimise';
import { Settings, Tariff } from '../lib/sim';
import { PREVIEW_PLAN, previewTariff } from '../server/plans';

/**
 * The planner's own engine, run for the visitor's Portal (the Watts Better CRM calls this). Given what the planner saved for the
 * visitor (their home, the prices and the system they chose), it returns the recommended systems and, for each of them, the
 * figures on their current plan and on the battery-friendly plan with every battery size the Portal can offer. The Portal then
 * lays a real battery's size and price over a system without running any maths of its own, so its numbers always agree with the
 * planner's. Nothing is read or stored here.
 */

const tariffSchema = z.object({
  mode: z.enum(['flat', 'tou']),
  flat: z.number(), peak: z.number(), shoulder: z.number(), offpeak: z.number(),
  hours: z.array(z.enum(['peak', 'shoulder', 'offpeak'])).length(24),
  feedIn: z.number(),
  feedInTier: z.object({ firstKwh: z.number(), rate2: z.number() }).optional(),
  supply: z.number(),
  gridChargeRate: z.number().optional(),
  window: z.object({ start: z.number(), end: z.number() }).optional(),
  freeCapKwh: z.number().optional(),
  controlled: z.object({ kWhPerDay: z.number(), rate: z.number(), supply: z.number(), timer: z.boolean() }).optional(),
}).passthrough();

const systemInputSchema = z.object({
  existingPv: z.number(), newPv: z.number(), cap: z.number(), inverter: z.number(), gridCharge: z.boolean(),
  exportLimit: z.number().optional(), threePhase: z.boolean().optional(), tariff: tariffSchema,
});
const inputsSchema = z.object({
  home: z.object({ existingPv: z.number(), loadScale: z.array(z.number()).length(24), loadProfileKw: z.array(z.number()).length(480).optional(), sunHours: z.number().optional(), season: z.enum(['summer', 'autumn', 'winter', 'spring']).optional(), tariff: tariffSchema }),
  prices: z.object({ solarPerKw: z.number(), battPerKwh: z.number(), escalation: z.number(), usageGrowth: z.number(), panelW: z.number() }).partial().optional(),
  rec: systemInputSchema,
  /** The system the visitor ended with in the planner (saved since tweaks were carried over; older results only have rec) */
  cur: systemInputSchema.optional(),
});

const rowSchema = z.object({
  /** New battery kWh (0 = no new battery) */
  kwh: z.number(),
  /** The planner's own price for the system with this battery size (after rebates) */
  upfrontModel: z.number(),
  /** What the battery part costs at the planner's prices, so the Portal can swap in a real battery's price */
  batteryModelCost: z.number(),
  /** Savings in each of the next ten years, against today's bill (price rises, usage growth and battery wear included) */
  years: z.array(z.number()),
  selfPct: z.number(),
  inverter: z.number(),
});

const systemSchema = z.object({
  key: z.string(),
  label: z.string(),
  blurb: z.string(),
  /** Which plan this system was picked for */
  pickedOn: z.enum(['current', 'tou', 'chosen']),
  newPv: z.number(),
  panels: z.number(),
  panelW: z.number(),
  /** The new battery the system was recommended with (kWh, 0 = none) */
  batteryKwh: z.number(),
  current: z.array(rowSchema),
  tou: z.array(rowSchema),
});

const r2 = (v: number) => Math.round(v * 100) / 100;

export default createEndpoint({
  description: 'Recommended systems and their figures on each plan and battery size, for the visitor\'s Portal',
  inputSchema: z.object({
    inputs: z.unknown(),
    /** Battery sizes (kWh) the Portal can offer, from the battery database */
    capacities: z.array(z.number()).max(150).optional(),
  }),
  outputSchema: z.object({
    systems: z.array(systemSchema),
    plans: z.object({
      /** Today's yearly electricity cost, no new equipment */
      billYear: z.number(),
      /** What the battery-friendly plan alone saves a year, before any equipment */
      touPlanSaving: z.number(),
      tou: z.object({ windowStart: z.number(), windowEnd: z.number(), freeCapKwh: z.number() }),
    }),
    prices: z.object({ solarPerKw: z.number(), battPerKwh: z.number(), escalation: z.number() }),
    existingPv: z.number(),
    threePhase: z.boolean(),
  }),
  execute: async ({ input }) => {
    const parsed = inputsSchema.safeParse(input.inputs);
    if (!parsed.success) {
      throw new ZiteError({ code: 'BAD_REQUEST', message: 'Planner inputs are missing or invalid', userFacingMessage: 'These figures need a newer planner result.' });
    }
    const { rec } = parsed.data;
    const prices: Prices = { ...DEFAULT_PRICES, ...(parsed.data.prices ?? {}) };
    const tariff = rec.tariff as Tariff;
    const home: Home = { ...(parsed.data.home as Home), existingPv: rec.existingPv, tariff };
    const tp = rec.threePhase === true;
    const exportLimit = rec.exportLimit ?? (tp ? 15 : 5);
    const tou = previewTariff(tariff);

    // the recommended systems: the planner's picks on their own plan, the system they chose, and the best on the battery-friendly plan
    const a = optimise(home, prices, false, tp);
    const b = optimise({ ...home, tariff: tou }, prices, true, tp);
    const touPlanSaving = Math.max(0, a.baseline.cost - b.baseline.cost);
    type Base = { key: string; label: string; blurb: string; pickedOn: 'current' | 'tou' | 'chosen'; newPv: number; batteryKwh: number };
    const bases: Base[] = [];
    const add = (s: Base) => {
      const dup = bases.find(x => Math.abs(x.newPv - s.newPv) < 1e-6 && Math.abs(x.batteryKwh - s.batteryKwh) < 1e-6);
      if (dup) { if (s.pickedOn === 'chosen') dup.label = `${dup.label} · the one you chose`; else if (s.pickedOn === 'current') { dup.label = `${dup.label} · ${s.label}`; dup.key = `${dup.key}-${s.key}`; } return; }
      bases.push(s);
    };
    const newBatt = (cap: number) => Math.max(0, r2(cap));
    // the overall pick first, then the others
    const order = ['overall', 'roi', 'payback', 'independence'];
    for (const p of [...a.picks].sort((x, y) => order.indexOf(x.keys.includes('overall') ? 'overall' : x.key) - order.indexOf(y.keys.includes('overall') ? 'overall' : y.key))) {
      add({ key: p.keys.join('-'), label: p.label, blurb: p.blurb, pickedOn: 'current', newPv: p.o.newPv, batteryKwh: newBatt(p.o.cap) });
    }
    const chosen = parsed.data.cur ?? rec;
    add({ key: 'chosen', label: 'The system you chose in the planner', blurb: 'What you picked in the planner.', pickedOn: 'chosen', newPv: chosen.newPv, batteryKwh: newBatt(chosen.cap) });
    add({ key: 'tou-best', label: 'Best on a battery-friendly plan', blurb: 'The strongest 10-year result once the battery can fill from free midday power.', pickedOn: 'tou', newPv: b.best.newPv, batteryKwh: newBatt(b.best.cap) });

    const caps = [...new Set([0, ...bases.map(s => s.batteryKwh), ...(input.capacities ?? [])].map(r2))]
      .filter(k => k >= 0 && k <= 60).sort((x, y) => x - y);

    const blCur = projectionBaselines(home, prices, tariff, tp);
    const rowsFor = (newPv: number, plan: 'current' | 'tou') => caps
      // a battery needs solar: with no existing panels and no new ones there is nothing to fill it
      .filter(k => k === 0 || newPv > 0 || home.existingPv > 0)
      .map(k => {
        const cap = k;
        const inverter = inverterFor(cap, tp);
        const cfg = { newPv, cap, inverter, gridCharge: plan === 'tou' && cap > 0, exportLimit, threePhase: tp };
        // Year-one and ten-year values use the same four-season model as the planner and its candidate rankings.
        const t = plan === 'tou' ? tou : tariff;
        const s: Settings = { existingPv: home.existingPv, loadScale: home.loadScale, loadProfileKw: home.loadProfileKw, tariff: t, ...cfg };
        // measured against today's plan, so on the battery-friendly plan the switch itself is part of the saving
        const o = project(home, prices, blCur, s, annual(s, true), costOf(home, prices, cfg), true);
        const solarCost = Math.round(newPv * solarRate(prices, newPv) / 20) * 20;
        return {
          kwh: k,
          upfrontModel: o.upfront,
          batteryModelCost: Math.max(0, o.upfront - solarCost),
          years: o.years.map(y => Math.round(y)),
          selfPct: Math.round(o.selfPct),
          inverter,
        };
      });

    const pk = panelKw(prices);
    return {
      systems: bases.map(s => ({
        ...s,
        newPv: r2(s.newPv),
        panels: Math.round(s.newPv / pk),
        panelW: Math.round(pk * 1000),
        current: rowsFor(s.newPv, 'current'),
        tou: rowsFor(s.newPv, 'tou'),
      })),
      plans: {
        billYear: Math.round(a.baseline.cost),
        touPlanSaving: Math.round(touPlanSaving),
        tou: { windowStart: PREVIEW_PLAN.window.start, windowEnd: PREVIEW_PLAN.window.end, freeCapKwh: PREVIEW_PLAN.freeCapKwh },
      },
      prices: { solarPerKw: prices.solarPerKw, battPerKwh: prices.battPerKwh, escalation: prices.escalation },
      existingPv: home.existingPv,
      threePhase: tp,
    };
  },
});
