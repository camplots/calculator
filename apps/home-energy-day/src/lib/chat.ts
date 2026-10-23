/** The Watts Better CRM, whose public booking page takes the 15-minute chat bookings. */
export const CRM_BASE_URL = 'https://4uerqvd3fb.zite.so';
/** The CRM's "Initial Conversation" meeting type: the free 15-minute phone chat. */
export const CHAT_MEETING_TYPE_ID = '7c69615f-188e-4295-90bf-6f02ee96963b';

/**
 * Link to book the 15-minute chat. With the visitor's details the CRM opens the page pre-filled and matches them to their lead
 * (by email, then phone); without them it opens on the chat and asks for the details.
 */
export function chatBookingUrl(who?: { name: string; email: string; phone: string }) {
  const details = who
    ? `name=${encodeURIComponent(who.name)}&email=${encodeURIComponent(who.email)}&phone=${encodeURIComponent(who.phone)}&`
    : '';
  return `${CRM_BASE_URL}/book?${details}meetingTypeId=${CHAT_MEETING_TYPE_ID}`;
}
