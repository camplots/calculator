import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { crmCall } from '../lib/crmVerify';

export default createEndpoint({
  description: 'Whether the visitor has verified this address yet (by typing the code or tapping the button in the email)',
  inputSchema: z.object({
    email: z.string().trim().email().max(200),
    proof: z.string().min(10).max(200),
  }),
  outputSchema: z.object({ verified: z.boolean(), expired: z.boolean() }),
  execute: async ({ input }) => {
    try {
      const r = await crmCall<{ verified?: boolean; expired?: boolean }>('checkEmailVerified', { email: input.email, proof: input.proof });
      if (!r.ok || !r.data) return { verified: false, expired: false };
      return { verified: r.data.verified === true, expired: r.data.expired === true };
    } catch (e) {
      console.error('checkEmailVerified: CRM unreachable', e instanceof Error ? e.message : e);
      return { verified: false, expired: false };
    }
  },
});
