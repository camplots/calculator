import { z } from 'zod';
import { ZiteError } from 'zitejs/backend';
import { ZitePdf } from 'zitejs/pdf';
import { CRM_BASE_URL, chatBookingUrl } from '../lib/chat';
import { isEmailVerified } from '../lib/crmVerify';

const sorry = (message: string) => new ZiteError({ code: 'INTERNAL_ERROR', message, userFacingMessage: 'We couldn’t save your details just now. Please try again in a moment.' });

const num = z.number().finite();
/** The figures the CRM portal's energy simulator reads (units as the CRM expects: daily kWh, $/kWh, $/day). */
const energySchema = z.object({
  dailyUsageKwh: num,
  quarterlyBill: num,
  tariffType: z.enum(['Flat', 'TOU']),
  peakUsageKwh: num.optional(),
  shoulderUsageKwh: num.optional(),
  offPeakUsageKwh: num.optional(),
  peakRate: num.optional(),
  shoulderRate: num.optional(),
  offPeakRate: num.optional(),
  dailySupplyCharge: num,
  dailyElectricityCost: num,
  existingSolar: z.boolean(),
  existingSystemSize: z.string().max(20).optional(),
  estimatedProductionKwh: num.optional(),
  exportToGridKwh: num.optional(),
  batteryInterest: z.boolean(),
});

const figSchema = z.object({
  newPvKw: num, panels: num, panelW: num, batteryKwh: num, inverterKw: num,
  upfront: num, yearlySaving: num, paybackYears: num.nullable(), tenYear: num, roiPct: num, selfPct: num,
});
/** The unlocked figures the visitor's Portal shows as "Your solution": their system, and the plan comparison behind the blurred preview. */
const solutionSchema = z.object({
  preparedAt: z.string().max(40).optional(),
  billYear: num.nullable(),
  system: figSchema,
  plan: z.object({
    windowStart: num, windowEnd: num, freeCapKwh: num, planSaving: num, better: z.boolean(),
    wins: z.array(z.object({ key: z.string().max(20), label: z.string().max(80), pct: num })).max(5),
    current: figSchema, preview: figSchema,
  }).nullable(),
  // the planner's own inputs (home, prices, chosen system), so the Portal can re-run the same engine; checked when it is used
  inputs: z.record(z.unknown()).optional(),
});

export const leadInputSchema = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(200),
    phone: z.string().trim().max(40).optional(),
    /** Returned by the email check (sendEmailCode / verifyEmailCode / the button in the email): proves the visitor owns this address. */
    emailProof: z.string().min(10).max(200),
    address: z.string().trim().max(250).optional(),
    consentText: z.string().trim().min(10).max(1200),
    notes: z.string().max(9000),
    /** The visitor came through "Schedule 15-min Chat": the lead is flagged as wanting a chat, and what they'd like to cover is saved with it. */
    scheduledChat: z.boolean().optional(),
    chatQuestions: z.string().trim().max(1000).optional(),
    energy: energySchema.optional(),
    solution: solutionSchema.optional(),
    /** The planner's 480 three-minute simulation steps and matching settings for the Portal's animated Energy Day replay. */
    replayData: z.record(z.unknown()).optional(),
    reportHtml: z.string().max(400_000).optional(),
  });
export const leadOutputSchema = z.object({
    leadId: z.string(),
    duplicate: z.boolean(),
    portalUrl: z.string().nullable(),
    /** The Portal's own token, so a chat booked straight afterwards joins this exact lead. */
    portalToken: z.string().nullable(),
    reportUrl: z.string().nullable(),
    emailSent: z.boolean(),
    /** Whether the CRM accepted the full Energy Day replay payload for this Portal. */
    replaySaved: z.boolean(),
    bookingUrl: z.string(),
  });
export type LeadInput = z.infer<typeof leadInputSchema>;
export type LeadOutput = z.infer<typeof leadOutputSchema>;

/** Creates the lead and its Portal in the CRM (shared by createLead and the staged Portal the email button finishes). */
export async function createLeadCore(input: LeadInput): Promise<LeadOutput> {
    // ZITE_CRM is the name the imported app first declared; ZITE_CRM_API_KEY matches the CRM's own secret.
    const apiKey = (process.env.ZITE_CRM_API_KEY || process.env.ZITE_CRM || '').trim();
    if (!apiKey) {
      console.error('createLead: the CRM API key secret (ZITE_CRM_API_KEY) is not set');
      throw sorry('CRM API key is not configured');
    }
    const base = CRM_BASE_URL;

    // the visitor must have proved they own this email address (the CRM holds the proofs and checks them)
    if (!(await isEmailVerified(input.email, input.emailProof))) {
      throw new ZiteError({ code: 'BAD_REQUEST', message: 'Email not verified', userFacingMessage: 'Please verify your email address to unlock your Portal.' });
    }

    // the CRM's public booking page matches the lead by email, then phone, and opens on the 15-minute chat.
    // The link in the saved report has no proof or Portal token in it (it is rendered before the lead exists, and the PDF can be forwarded);
    // the link handed back to this visitor's browser carries both, so the booking page skips a second check and books against this exact lead.
    const reportBookingUrl = chatBookingUrl(input);

    // the report they were shown, rendered once so the CRM can link to it. The report was built before the visitor gave their details,
    // so its "Schedule 15-min Chat" link is the plain one: swap in this lead's own pre-filled link so the saved copy books in one step.
    let reportUrl: string | null = null;
    if (input.reportHtml?.startsWith('<!doctype html>')) {
      try {
        const html = input.reportHtml.split(chatBookingUrl().replace(/&/g, '&amp;')).join(reportBookingUrl.replace(/&/g, '&amp;'));
        reportUrl = (await ZitePdf.renderHtml({ html, filename: 'watts-better-report.pdf' })).url;
      } catch (e) {
        console.error('createLead: report render failed', e instanceof Error ? e.message : e);
      }
    }

    const notes = [
      ...(input.scheduledChat ? ['REQUESTED A 15-MIN CHAT: chose a time first, then confirmed their details; their Portal was created and the chat booked against it straight away (check the calendar).', ...(input.chatQuestions ? [`QUESTIONS FOR THE CHAT: ${input.chatQuestions}`] : []), ''] : []),
      input.notes,
      '',
      reportUrl ? `REPORT (PDF): ${reportUrl}` : 'REPORT: could not be generated at the time',
      `EMAIL: ${input.email} verified (6-digit code or email button) before this request was accepted`,
      `CONSENT: given on the planner at ${new Date().toISOString()} — "${input.consentText}"`,
    ].join('\n');

    let res: Response;
    try {
      res = await fetch(`${base}/api/ingestLead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // the CRM reads its request fields from "inputs" (a bare body arrives empty and is refused as a bad key)
        body: JSON.stringify({
          mode: 'live',
          inputs: {
            // every submission is its own lead with its own portal link: never merged into an earlier lead with the same email or phone
            // (which would overwrite that lead and hand back its portal, including to someone who only typed another person's email)
            allowDuplicate: true,
            ...(input.scheduledChat ? { scheduledChat: true } : {}),
            apiKey, name: input.name, phone: input.phone || undefined, email: input.email, address: input.address || undefined, leadSource: 'Web', notes,
            ...(input.energy ?? {}),
            // the report and the unlocked solution show in the lead's Portal, and the report is linked from the email they get
            ...(reportUrl ? { reportUrl } : {}),
            ...(input.solution ? { plannerSolution: JSON.stringify(input.solution) } : {}),
            // lets the "Verify my email" button in the email open this Portal
            emailProof: input.emailProof,
          },
        }),
      });
    } catch (e) {
      console.error('createLead: CRM unreachable', e instanceof Error ? e.message : e);
      throw sorry('CRM unreachable');
    }
    let data: { success?: boolean; leadId?: string; duplicate?: boolean; portalToken?: string; portalUrl?: string; emailSent?: boolean; error?: string; message?: string } | null = null;
    try { data = await res.json(); } catch { /* handled below */ }
    if (!res.ok || !data?.success || !data.leadId) {
      console.error('createLead: ingestLead failed', res.status, data?.error, data?.message);
      throw sorry(res.status === 401 ? 'CRM rejected the API key (401) — check the ZITE_CRM_API_KEY secret' : `CRM rejected the lead (${res.status})`);
    }

    // the booking link names this lead's own Portal token, so the chat time lands on (and shows in) this visitor's Portal
    const portalToken = data.portalToken || data.portalUrl?.split('/').filter(Boolean).pop();
    const bookingUrl = chatBookingUrl(input, input.emailProof, portalToken);

    // The Portal token only exists after ingestLead; save the complete replay against that exact customer Portal now.
    let replaySaved = false;
    if (portalToken && input.replayData) {
      try {
        const replayResponse = await fetch(`${base}/api/savePlannerReplay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'live', inputs: { apiKey, token: portalToken, replayData: input.replayData } }),
        });
        let replayResult: { success?: boolean; error?: string } | null = null;
        try { replayResult = await replayResponse.json() as { success?: boolean; error?: string }; } catch { /* a 2xx response is enough if the endpoint has no JSON body */ }
        replaySaved = replayResponse.ok && replayResult?.success !== false;
        if (!replaySaved) console.error('createLead: planner replay save failed', replayResponse.status, replayResult?.error);
      } catch (e) {
        console.error('createLead: CRM replay endpoint unreachable', e instanceof Error ? e.message : e);
      }
    }

    return {
      replaySaved,
      leadId: data.leadId,
      duplicate: !!data.duplicate,
      portalUrl: data.portalUrl || null,
      portalToken: portalToken || null,
      reportUrl,
      emailSent: !!data.emailSent,
      bookingUrl,
    };
  }
