import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { chatSlotsFor } from '../lib/crmChat';

export default createEndpoint({
  description: 'The open times for the 15-minute chat on one day, read from the Watts Better CRM calendar',
  inputSchema: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }), // YYYY-MM-DD
  outputSchema: z.object({ slots: z.array(z.string()) }),
  execute: async ({ input }) => {
    try {
      return { slots: await chatSlotsFor(input.date) };
    } catch (e) {
      console.error('chatSlots: could not read the calendar', e instanceof Error ? e.message : e);
      throw new ZiteError({ code: 'INTERNAL_ERROR', message: 'CRM availability unavailable', userFacingMessage: 'We couldn’t load the available times just now. Please try again.' });
    }
  },
});
