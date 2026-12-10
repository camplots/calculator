import { CHAT_MEETING_TYPE_ID, CRM_BASE_URL } from './chat';

/**
 * Server-side calls to the Watts Better CRM's public booking endpoints, so the 15-minute chat can be scheduled from inside the planner.
 * The CRM reads its request fields from "inputs" and answers with the endpoint's output as the body.
 */
export async function crmBookingCall<T>(name: 'getAvailability' | 'createPublicBooking', inputs: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetch(`${CRM_BASE_URL}/api/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'live', inputs }),
  });
  let data: T | null = null;
  try { data = (await res.json()) as T; } catch { /* leave null */ }
  return { ok: res.ok, status: res.status, data };
}

/** The open times (local Brisbane "YYYY-MM-DDTHH:MM:SS") for the 15-minute chat on one day, straight from the CRM calendar. Throws when the CRM can't be reached. */
export async function chatSlotsFor(date: string): Promise<string[]> {
  const r = await crmBookingCall<{ slots?: unknown }>('getAvailability', { meetingTypeId: CHAT_MEETING_TYPE_ID, date });
  if (!r.ok || !r.data || !Array.isArray(r.data.slots)) throw new Error(`CRM availability answered ${r.status}`);
  return r.data.slots.filter((s): s is string => typeof s === 'string');
}
