import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { completeStaged, completeOutputSchema } from '../server/stagedPortal';

export default createEndpoint({
  description: 'Finishes a Portal that was waiting on the email check: creates the lead and Portal once (and books the picked chat time), or returns the one already made',
  inputSchema: z.object({
    /** From the planner tab: the proof it was given when the email went out */
    proof: z.string().min(10).max(200).optional(),
    /** From the CRM, after the "Verify my email" button: the stored proof hash plus the shared API key */
    proofHash: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    apiKey: z.string().max(200).optional(),
  }),
  outputSchema: completeOutputSchema,
  execute: async ({ input }) => {
    if (input.proof) return completeStaged({ proof: input.proof });
    const key = (process.env.ZITE_CRM_API_KEY || '').trim();
    if (!input.proofHash || !key || input.apiKey !== key) return { status: 'missing' as const };
    return completeStaged({ proofHash: input.proofHash });
  },
});
