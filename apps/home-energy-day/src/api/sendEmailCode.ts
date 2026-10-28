import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { crmCall } from '../lib/crmVerify';

export default createEndpoint({
  description: 'Emails the visitor a 6-digit code and a "Verify my email" button (sent by the Watts Better CRM). Pass back the proof from the first call when resending.',
  inputSchema: z.object({
    email: z.string().trim().email().max(200),
    proof: z.string().max(200).optional(),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    message: z.string().optional(),
    proof: z.string().optional(),
    retryInSeconds: z.number().optional(),
  }),
  execute: async ({ input }) => {
    try {
      const r = await crmCall<{ ok?: boolean; message?: string; proof?: string; retryInSeconds?: number }>('sendEmailCode', { email: input.email, proof: input.proof, purpose: 'portal' });
      if (!r.ok || !r.data || typeof r.data.ok !== 'boolean') {
        console.error('sendEmailCode: CRM refused', r.status);
        return { ok: false, message: 'We couldn’t send the email just now. Please try again in a moment.' };
      }
      return { ok: r.data.ok, message: r.data.message, proof: r.data.proof, retryInSeconds: r.data.retryInSeconds };
    } catch (e) {
      console.error('sendEmailCode: CRM unreachable', e instanceof Error ? e.message : e);
      return { ok: false, message: 'We couldn’t send the email just now. Please try again in a moment.' };
    }
  },
});
