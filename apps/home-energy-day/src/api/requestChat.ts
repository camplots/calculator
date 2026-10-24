import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { chatBookingUrl } from '../lib/chat';
import { isEmailVerified } from '../lib/crmVerify';

export default createEndpoint({
  description: 'Saves a 15-minute chat request (once the visitor has verified their email), sends it to the CRM and returns the booking link',
  inputSchema: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    suburb: z.string(),
    preferredTime: z.enum(['Weekday morning', 'Weekday afternoon', 'Weekday evening', 'Saturday']),
    questions: z.string(),
    systemSummary: z.string(),
    currentBillPerYear: z.number(),
    /** Returned by the email check: proves the visitor owns this address. */
    emailProof: z.string().min(10).max(200),
  }),
  outputSchema: z.object({ id: z.string(), bookingUrl: z.string().nullable() }),
  execute: async ({ input }) => {
    const { emailProof, ...request } = input;
    if (!request.name.trim() || !/^\S+@\S+\.\S+$/.test(request.email) || request.phone.replace(/\D/g, '').length < 8) {
      throw new ZiteError({ code: 'BAD_REQUEST', message: 'Invalid request', userFacingMessage: 'Please enter your name, a valid email and phone number.' });
    }
    if (!(await isEmailVerified(request.email, emailProof))) {
      throw new ZiteError({ code: 'BAD_REQUEST', message: 'Email not verified', userFacingMessage: 'Please verify your email address to send your request.' });
    }
    const r = await zite.chatRequests.create({ record: { ...request, status: 'New' } });

    const hook = process.env.ZITE_CRM_WEBHOOK_URL;
    if (hook) {
      try {
        const res = await fetch(hook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: 'Watts Better planner', requestId: r.id, emailVerified: true, ...request }),
        });
        if (!res.ok) console.error('CRM webhook failed', res.status, await res.text());
      } catch (e) {
        console.error('CRM webhook error', e);
      }
    }

    // The CRM's public booking page (the one that takes the 15-minute chat), pre-filled with the visitor's details and the proof
    // that their email is verified so it doesn't ask again. (ZITE_BOOKING_URL, if set, overrides it.)
    const override = process.env.ZITE_BOOKING_URL;
    let bookingUrl: string = chatBookingUrl(request, emailProof);
    if (override) {
      const u = new URL(override);
      u.searchParams.set('name', request.name);
      u.searchParams.set('email', request.email);
      u.searchParams.set('phone', request.phone);
      bookingUrl = u.toString();
    }
    return { id: r.id, bookingUrl };
  },
});
