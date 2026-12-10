import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { crmCall } from '../lib/crmVerify';

export default createEndpoint({
  description: 'Checks the 6-digit code the visitor typed against the one emailed to them',
  inputSchema: z.object({
    email: z.string().trim().email().max(200),
    proof: z.string().min(10).max(200),
    code: z.string().trim().regex(/^\d{6}$/),
  }),
  outputSchema: z.object({
    verified: z.boolean(),
    message: z.string().optional(),
    expired: z.boolean().optional(),
  }),
  execute: async ({ input }) => {
    try {
      const r = await crmCall<{ verified?: boolean; message?: string; expired?: boolean }>('verifyEmailCode', { email: input.email, proof: input.proof, code: input.code });
      if (!r.ok || !r.data || typeof r.data.verified !== 'boolean') {
        console.error('verifyEmailCode: CRM refused', r.status);
        return { verified: false, message: 'We couldn’t check that code just now. Please try again.' };
      }
      return { verified: r.data.verified, message: r.data.message, expired: r.data.expired };
    } catch (e) {
      console.error('verifyEmailCode: CRM unreachable', e instanceof Error ? e.message : e);
      return { verified: false, message: 'We couldn’t check that code just now. Please try again.' };
    }
  },
});
