import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { ZitePdf } from 'zitejs/pdf';

const CRM_BASE_URL = 'https://4uerqvd3fb.zite.so';
const BOOKING_URL = 'https://4uerqvd3fb.zite.so/scheduling';

const sorry = (message: string) => new ZiteError({ code: 'INTERNAL_ERROR', message, userFacingMessage: 'We couldn’t save your details just now. Please try again in a moment.' });

export default createEndpoint({
  description: 'Saves the visitor’s details, energy profile and report to the Watts Better CRM and returns their portal and report links',
  inputSchema: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(200),
    phone: z.string().trim().min(8).max(40),
    address: z.string().trim().max(250).optional(),
    consentText: z.string().trim().min(10).max(1200),
    notes: z.string().max(9000),
    reportHtml: z.string().max(400_000).optional(),
  }),
  outputSchema: z.object({
    leadId: z.string(),
    duplicate: z.boolean(),
    portalUrl: z.string().nullable(),
    reportUrl: z.string().nullable(),
    emailSent: z.boolean(),
    bookingUrl: z.string(),
  }),
  execute: async ({ input }) => {
    const apiKey = process.env.ZITE_CRM_API_KEY;
    if (!apiKey) {
      console.error('createLead: ZITE_CRM_API_KEY is not set');
      throw sorry('CRM API key is not configured');
    }
    const base = (process.env.ZITE_CRM_BASE_URL || CRM_BASE_URL).replace(/\/+$/, '');

    // the report they were shown, rendered once so the CRM can link to it
    let reportUrl: string | null = null;
    if (input.reportHtml?.startsWith('<!doctype html>')) {
      try {
        reportUrl = (await ZitePdf.renderHtml({ html: input.reportHtml, filename: 'watts-better-report.pdf' })).url;
      } catch (e) {
        console.error('createLead: report render failed', e instanceof Error ? e.message : e);
      }
    }

    const notes = [
      input.notes,
      '',
      reportUrl ? `REPORT (PDF): ${reportUrl}` : 'REPORT: could not be generated at the time',
      `CONSENT: given on the planner at ${new Date().toISOString()} — "${input.consentText}"`,
    ].join('\n');

    let res: Response;
    try {
      res = await fetch(`${base}/api/ingestLead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey, name: input.name, phone: input.phone, email: input.email, address: input.address || undefined, leadSource: 'Web', notes }),
      });
    } catch (e) {
      console.error('createLead: CRM unreachable', e instanceof Error ? e.message : e);
      throw sorry('CRM unreachable');
    }
    let data: { success?: boolean; leadId?: string; duplicate?: boolean; portalUrl?: string; emailSent?: boolean; error?: string; message?: string } | null = null;
    try { data = await res.json(); } catch { /* handled below */ }
    if (!res.ok || !data?.success || !data.leadId) {
      console.error('createLead: ingestLead failed', res.status, data?.error, data?.message);
      throw sorry(`CRM rejected the lead (${res.status})`);
    }

    return {
      leadId: data.leadId,
      duplicate: !!data.duplicate,
      portalUrl: data.portalUrl || null,
      reportUrl,
      emailSent: !!data.emailSent,
      bookingUrl: `${BOOKING_URL}?leadId=${encodeURIComponent(data.leadId)}`,
    };
  },
});
