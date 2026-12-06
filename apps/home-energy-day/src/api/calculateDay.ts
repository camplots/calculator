import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { buildExplorerDay } from '../server/replay';
import type { Milestone, Settings, Step, Totals } from '../server/sim';

const period = z.enum(['peak', 'shoulder', 'offpeak']);
const tariff = z.object({
  mode: z.enum(['flat', 'tou']), flat: z.number().finite(), peak: z.number().finite(), shoulder: z.number().finite(), offpeak: z.number().finite(),
  hours: z.array(period).length(24), feedIn: z.number().finite(),
  feedInTier: z.object({ firstKwh: z.number().finite(), rate2: z.number().finite() }).optional(),
  supply: z.number().finite(), gridChargeRate: z.number().finite().optional(),
  window: z.object({ start: z.number().finite(), end: z.number().finite() }).optional(),
  freeCapKwh: z.number().finite().optional(),
  controlled: z.object({ kWhPerDay: z.number().finite(), rate: z.number().finite(), supply: z.number().finite(), timer: z.boolean() }).optional(),
});
const settings = z.object({
  existingPv: z.number().finite().min(0).max(30), newPv: z.number().finite().min(0).max(30),
  cap: z.number().finite().min(0).max(100), gridCharge: z.boolean(), inverter: z.number().finite().min(0).max(100),
  loadScale: z.array(z.number().finite().min(0).max(100)).length(24).optional(),
  loadProfileKw: z.array(z.number().finite().min(0).max(200)).length(480).optional(),
  sunHours: z.number().finite().min(0).max(24).optional(),
  season: z.enum(['summer', 'autumn', 'winter', 'spring']).optional(), tariff,
  exportLimit: z.number().finite().min(0).max(100).optional(), threePhase: z.boolean().optional(), coarse: z.boolean().optional(),
});

export default createEndpoint({
  description: 'Calculates the energy day replay on the server',
  inputSchema: z.object({ settings: z.custom<Settings>() }),
  outputSchema: z.object({
    steps: z.array(z.custom<Step>()), daily: z.custom<Totals>(), milestones: z.array(z.custom<Milestone>()), playbackTotals: z.array(z.custom<Totals>()),
  }),
  execute: async ({ input }) => {
    const checked = settings.safeParse(input.settings);
    if (!checked.success) throw new ZiteError({ code: 'BAD_REQUEST', message: 'Invalid planner settings', userFacingMessage: 'Please check the system settings and try again.' });
    return buildExplorerDay(checked.data);
  },
});
