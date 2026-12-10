import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { Bill, billErrors } from '../lib/bill';
import { calibrate } from '../server/calibrate';
import type { Tariff } from '../lib/sim';

/**
 * When a customer corrects their energy details in their Portal (the Watts Better CRM calls this), the planner inputs saved with
 * their Portal are brought into line: the edited figures are applied to the saved bill and the energy profile is replicated again,
 * so the Portal's figures and Complete Report follow the corrected bill. Nothing is read or stored here; the CRM saves the result.
 */

const n = z.number().finite().nonnegative().nullable().optional();
const profileSchema = z.object({
  dailyUsageKwh: n, tariffType: z.string().max(100).nullable().optional(),
  peakUsageKwh: n, shoulderUsageKwh: n, offPeakUsageKwh: n,
  peakRate: n, shoulderRate: n, offPeakRate: n, // $/kWh
  dailySupplyCharge: n, // $/day
  existingSolar: z.boolean().nullable().optional(), existingSystemSize: z.string().max(50).nullable().optional(),
  exportToGridKwh: n, // kWh/day
});

type Saved = { bill?: Bill; home?: { existingPv: number; loadScale: number[]; loadProfileKw?: number[]; sunHours?: number; season?: Bill['season']; tariff: Tariff }; rec?: { existingPv: number; tariff: Tariff }; cur?: { existingPv: number; tariff: Tariff } };

// the Portal keeps rates in $/kWh and the supply charge in $/day; a figure typed in cents by mistake is taken as cents
const cents = (dollars: number, centsAbove: number) => Math.round((dollars > centsAbove ? dollars : dollars * 100) * 100) / 100;

export default createEndpoint({
  description: 'Applies energy details a customer corrected in their Portal to their saved planner inputs and replicates their energy profile again',
  inputSchema: z.object({ inputs: z.unknown(), profile: profileSchema }),
  outputSchema: z.object({ updated: z.boolean(), reason: z.string().optional(), inputs: z.unknown().optional() }),
  execute: async ({ input }) => {
    const parsed = profileSchema.safeParse(input.profile);
    if (!parsed.success) return { updated: false, reason: 'invalid-profile' };
    const p = parsed.data;
    const saved = (input.inputs && typeof input.inputs === 'object' ? input.inputs : null) as Saved | null;
    const old = saved?.bill;
    if (!saved || !old || typeof old !== 'object' || !old.tariff || !saved.home || !saved.rec) return { updated: false, reason: 'no-planner-bill' };

    const days = Math.max(1, old.days);
    const mode: Tariff['mode'] = p.tariffType === 'TOU' ? 'tou' : p.tariffType === 'Flat' ? 'flat' : old.tariff.mode;
    // the rates and supply charge the Portal edits; everything else about the plan (hours, feed-in, controlled load, windows) stays
    const rates: Partial<Tariff> = { mode };
    if (mode === 'tou') {
      if (p.peakRate != null) rates.peak = cents(p.peakRate, 2);
      if (p.shoulderRate != null) rates.shoulder = cents(p.shoulderRate, 2);
      if (p.offPeakRate != null) rates.offpeak = cents(p.offPeakRate, 2);
    } else if (p.peakRate != null) rates.flat = cents(p.peakRate, 2); // a single-rate plan is saved with the same rate in all three
    if (p.dailySupplyCharge != null) rates.supply = cents(p.dailySupplyCharge, 10);

    const use = { ...old.use };
    if (mode === 'tou') {
      if (p.peakUsageKwh != null) use.peak = p.peakUsageKwh * days;
      if (p.shoulderUsageKwh != null) use.shoulder = p.shoulderUsageKwh * days;
      if (p.offPeakUsageKwh != null) use.offpeak = p.offPeakUsageKwh * days;
    } else if (p.dailyUsageKwh != null) {
      // the Portal's daily use includes any controlled load, which the bill keeps on its own line
      const clPerDay = old.controlled && old.controlled.kWh > 0 ? old.controlled.kWh / days : 0;
      use.flat = Math.max(0, p.dailyUsageKwh - clPerDay) * days;
    }

    let existingPv = old.existingPv, exported = old.exported, hasSolar = old.hasSolar;
    if (p.existingSolar === false) { existingPv = 0; exported = 0; hasSolar = false; }
    else if (p.existingSolar === true) {
      hasSolar = true;
      const kw = parseFloat(p.existingSystemSize ?? '');
      if (Number.isFinite(kw) && kw > 0) existingPv = kw;
      if (p.exportToGridKwh != null) exported = p.exportToGridKwh * days;
    }

    const bill: Bill = { ...old, tariff: { ...old.tariff, ...rates }, use, existingPv, exported, hasSolar };
    const errors = billErrors(bill);
    if (errors.length) return { updated: false, reason: errors[0] };

    const calib = calibrate(bill);
    const follow = (t: Tariff): Tariff => ({ ...t, ...rates });
    const next = {
      ...saved,
      bill,
      home: { ...saved.home, existingPv, loadScale: calib.loadScale.map((x) => Math.round(x * 10000) / 10000), loadProfileKw: calib.loadProfileKw.map((x) => Math.round(x * 10000) / 10000), sunHours: calib.settings.sunHours, season: calib.settings.season, tariff: follow(saved.home.tariff) },
      rec: { ...saved.rec, existingPv, tariff: follow(saved.rec.tariff) },
      ...(saved.cur ? { cur: { ...saved.cur, existingPv, tariff: follow(saved.cur.tariff) } } : {}),
    };
    return { updated: true, inputs: next };
  },
});
