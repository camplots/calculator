import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { zite } from 'zitejs/db';

const DEFAULT_BOOKING_URL = 'https://4uerqvd3fb.zite.so/scheduling';

export default createEndpoint({
  description: 'Saves a 15-minute chat request, sends it to the CRM and returns the booking link',
  inputSchema: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    suburb: z.string(),
    preferredTime: z.enum(['Weekday morning', 'Weekday afternoon', 'Weekday evening', 'Saturday']),
    questions: z.string(),
    systemSummary: z.string(),
    currentBillPerYear: z.number(),
  }),
  outputSchema: z.object({ id: z.string(), bookingUrl: z.string().nullable() }),
  execute: async ({ input }) => {
    if (!input.name.trim() || !/^\S+@\S+\.\S+$/.test(input.email) || input.phone.replace(/\D/g, '').length < 8) {
      throw new ZiteError({ code: 'BAD_REQUEST', message: 'Invalid request', userFacingMessage: 'Please enter your name, a valid email and phone number.' });
    }
    const r = await zite.chatRequests.create({ record: { ...input, status: 'New' } });

    const hook = process.env.ZITE_CRM_WEBHOOK_URL;
    if (hook) {
      try {
        const res = await fetch(hook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: 'Watts Better planner', requestId: r.id, ...input }),
        });
        if (!res.ok) console.error('CRM webhook failed', res.status, await res.text());
      } catch (e) {
        console.error('CRM webhook error', e);
      }
    }

    // Until each lead gets its own link from the CRM, everyone is sent to the CRM's scheduling page.
    // (ZITE_BOOKING_URL, if set, overrides it and gets the visitor's details pre-filled.)
    const override = process.env.ZITE_BOOKING_URL;
    let bookingUrl: string = DEFAULT_BOOKING_URL;
    if (override) {
      const u = new URL(override);
      u.searchParams.set('name', input.name);
      u.searchParams.set('email', input.email);
      u.searchParams.set('phone', input.phone);
      bookingUrl = u.toString();
    }
    return { id: r.id, bookingUrl };
  },
});
