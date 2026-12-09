/** The Watts Better CRM, whose public booking page takes the 15-minute chat bookings. */
export const CRM_BASE_URL = 'https://4uerqvd3fb.zite.so';
/** The CRM's "Initial Conversation" meeting type: the 15-minute phone chat. */
export const CHAT_MEETING_TYPE_ID = '7c69615f-188e-4295-90bf-6f02ee96963b';

/**
 * Link to book the 15-minute chat. With the visitor's details the CRM opens the page pre-filled and matches them to their lead
 * (by email, then phone); without them it opens on the chat and asks for the details.
 * With the proof that came back from verifying their email, the booking page skips its own email check (it re-validates the proof
 * with the CRM, so a made-up one does nothing). Never put the proof in anything that is stored or shared, such as the report.
 * With the Portal token the booking attaches to that exact lead, so the chat time shows in that visitor's own Portal.
 */
export function chatBookingUrl(who?: { name: string; email: string; phone?: string }, emailProof?: string, portalToken?: string) {
  const details = who
    ? `name=${encodeURIComponent(who.name)}&email=${encodeURIComponent(who.email)}&${who.phone ? `phone=${encodeURIComponent(who.phone)}&` : ''}`
    : '';
  const vt = who && emailProof ? `vt=${encodeURIComponent(emailProof)}&` : '';
  const pt = who && portalToken ? `pt=${encodeURIComponent(portalToken)}&` : '';
  return `${CRM_BASE_URL}/book?${details}${vt}${pt}meetingTypeId=${CHAT_MEETING_TYPE_ID}`;
}
