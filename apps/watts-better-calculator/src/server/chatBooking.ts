import { z } from 'zod';
import { ZiteError } from 'zitejs/backend';
import { CHAT_MEETING_TYPE_ID } from '../lib/chat';
import { chatSlotsFor, crmBookingCall } from '../lib/crmChat';

const sorry = (message: string, userFacingMessage = 'We couldn’t book that time just now. Please try again.') => new ZiteError({ code: 'INTERNAL_ERROR', message, userFacingMessage });

export const bookInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().min(8).max(40),
  /** The time picked from chatSlots: local Brisbane "YYYY-MM-DDTHH:MM:SS". */
  startTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/),
  notes: z.string().trim().max(1000).optional(),
  /** Returned by the email check: the CRM validates it again before it books anything. */
  emailProof: z.string().min(10).max(200),
  /** The visitor's own Portal, so the booking joins that exact lead and the chat time shows there. */
  portalToken: z.string().max(100).optional(),
});
export const bookOutputSchema = z.object({ startTime: z.string(), portalUrl: z.string().nullable(), emailSent: z.boolean() });
export type BookInput = z.infer<typeof bookInputSchema>;
export type BookOutput = z.infer<typeof bookOutputSchema>;

/** Books the 15-minute chat in the CRM against the visitor's own Portal (shared by bookChat and the staged Portal). */
export async function bookChatCore(input: BookInput): Promise<BookOutput> {
  const startTime = input.startTime.length === 16 ? `${input.startTime}:00` : input.startTime;

  // only a time the calendar still has open: somebody else may have taken it while this visitor was filling in their details
  let open: string[];
  try { open = await chatSlotsFor(startTime.slice(0, 10)); } catch (e) {
    console.error('bookChat: could not read the calendar', e instanceof Error ? e.message : e);
    throw sorry('CRM availability unavailable');
  }
  if (!open.includes(startTime)) throw new ZiteError({ code: 'BAD_REQUEST', message: 'Time no longer open', userFacingMessage: 'That time has just been taken. Please pick another.' });

  type Booked = { emailSent?: boolean; portalUrl?: string | null };
  let r: { ok: boolean; status: number; data: Booked | null };
  try {
    r = await crmBookingCall<Booked>('createPublicBooking', {
      meetingTypeId: CHAT_MEETING_TYPE_ID,
      clientName: input.name,
      clientPhone: input.phone,
      clientEmail: input.email,
      startTime,
      notes: input.notes || undefined,
      emailProof: input.emailProof,
      portalToken: input.portalToken || undefined,
    });
  } catch (e) {
    console.error('bookChat: CRM unreachable', e instanceof Error ? e.message : e);
    throw sorry('CRM unreachable');
  }
  if (!r.ok || !r.data) {
    console.error('bookChat: createPublicBooking failed', r.status);
    throw sorry(`CRM rejected the booking (${r.status})`);
  }
  return { startTime, portalUrl: r.data.portalUrl ?? null, emailSent: r.data.emailSent === true };
}
