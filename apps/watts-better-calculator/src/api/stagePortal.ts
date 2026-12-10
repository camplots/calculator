import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { stagePortal, stagedDetailsSchema } from '../server/stagedPortal';
import type { PlannerInputs } from '../server/leadPayload';

export default createEndpoint({
  description: 'Saves the visitor’s details and figures while their email is being checked, so the "Verify my email" button can finish setting up their Portal',
  inputSchema: z.object({
    proof: z.string().min(10).max(200),
    details: stagedDetailsSchema,
    planner: z.custom<PlannerInputs>(),
  }),
  outputSchema: z.object({ ok: z.boolean() }),
  execute: async ({ input }) => {
    try { await stagePortal(input.proof, input.details, input.planner); return { ok: true }; }
    catch (e) { console.error('stagePortal failed', e instanceof Error ? e.message : e); return { ok: false }; }
  },
});
