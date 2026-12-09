import { z } from 'zod';
import { zite } from 'zitejs/db';
import { isEmailVerified } from '../lib/crmVerify';
import { buildLeadPayload, PlannerInputs } from './leadPayload';
import { createLeadCore, leadOutputSchema } from './lead';
import { bookChatCore } from './chatBooking';

/**
 * A Portal waiting on the visitor's email check. When the verification email goes out, the planner saves the visitor's details and
 * figures here, keyed by a hash of the proof. Whoever sees the address verified first (the planner tab, or the "Verify my email"
 * button via the CRM) finishes it: the lead and Portal are created once, the chat booked if one was picked, and everyone after that
 * gets the same result back.
 */
export const stagedDetailsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(250).optional(),
  consentText: z.string().trim().min(10).max(1200),
  scheduledChat: z.boolean().optional(),
  chatQuestions: z.string().trim().max(1000).optional(),
  /** The chat time picked first (local Brisbane "YYYY-MM-DDTHH:MM:SS"), booked as soon as the Portal exists. */
  slot: z.string().max(25).optional(),
});
export type StagedDetails = z.infer<typeof stagedDetailsSchema>;

export const completeOutputSchema = z.object({
  status: z.enum(['done', 'pending', 'unverified', 'missing', 'failed']),
  lead: leadOutputSchema.optional(),
  /** The booked chat time, when one was picked and it could be booked. */
  chatAt: z.string().optional(),
  /** The picked time could not be booked (it may have been taken meanwhile). */
  chatFailed: z.boolean().optional(),
});
export type CompleteOutput = z.infer<typeof completeOutputSchema>;

const sha = async (s: string) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
};
/** How long a finish in progress holds off other callers before it is treated as stalled. */
const CLAIM_MS = 90_000;

async function findStaged(proofHash: string) {
  const { records } = await zite.stagedPortals.findAll({ filters: { proofHash }, limit: 1 });
  return records[0];
}

export async function stagePortal(proof: string, details: StagedDetails, planner: PlannerInputs) {
  const proofHash = await sha(proof);
  const existing = await findStaged(proofHash);
  if (existing?.status === 'Done') return; // already finished: nothing to change
  const record = { proofHash, email: details.email.trim(), proof, payload: JSON.stringify({ details, planner }), status: 'Staged', claimedAt: null, result: null };
  if (existing) await zite.stagedPortals.update({ id: existing.id, record });
  else await zite.stagedPortals.create({ record });
}

export async function completeStaged(by: { proof: string } | { proofHash: string }): Promise<CompleteOutput> {
  const proofHash = 'proof' in by ? await sha(by.proof) : by.proofHash;
  const rec = await findStaged(proofHash);
  if (!rec) return { status: 'missing' };
  if (rec.status === 'Done' && rec.result) return JSON.parse(rec.result) as CompleteOutput;
  if (rec.status === 'Claimed' && rec.claimedAt && Date.now() - new Date(rec.claimedAt).getTime() < CLAIM_MS) return { status: 'pending' };
  if (!rec.proof || !rec.payload || !rec.email) return { status: 'missing' };
  if ('proof' in by && by.proof !== rec.proof) return { status: 'missing' };
  if (!(await isEmailVerified(rec.email, rec.proof))) return { status: 'unverified' };

  // claim it, then check the claim held: the planner tab and the email button can arrive together
  const nonce = crypto.randomUUID();
  await zite.stagedPortals.update({ id: rec.id, record: { status: 'Claimed', claimedAt: new Date().toISOString(), result: `claim:${nonce}` } });
  await new Promise((r) => setTimeout(r, 400));
  const again = await findStaged(proofHash);
  if (again?.result !== `claim:${nonce}`) return again?.status === 'Done' && again.result ? JSON.parse(again.result) as CompleteOutput : { status: 'pending' };

  const { details, planner } = JSON.parse(rec.payload) as { details: StagedDetails; planner: PlannerInputs };
  let out: CompleteOutput;
  try {
    const payload = buildLeadPayload(planner);
    const lead = await createLeadCore({
      name: details.name, email: details.email, phone: details.phone, address: details.address, emailProof: rec.proof, consentText: details.consentText,
      ...(details.scheduledChat ? { scheduledChat: true, chatQuestions: details.chatQuestions } : {}),
      notes: payload.notes, energy: payload.energy, solution: payload.solution, replayData: payload.replayData, reportHtml: payload.reportHtml,
    });
    out = { status: 'done', lead };
    if (details.scheduledChat && details.slot) {
      try {
        const b = await bookChatCore({ name: details.name, email: details.email, phone: details.phone ?? '', startTime: details.slot, notes: details.chatQuestions, emailProof: rec.proof, portalToken: lead.portalToken ?? undefined });
        out = { ...out, chatAt: b.startTime, lead: { ...lead, portalUrl: b.portalUrl ?? lead.portalUrl } };
      } catch (e) {
        console.error('completeStaged: chat booking failed', e instanceof Error ? e.message : e);
        out = { ...out, chatFailed: true };
      }
    }
  } catch (e) {
    console.error('completeStaged: lead creation failed', e instanceof Error ? e.message : e);
    await zite.stagedPortals.update({ id: rec.id, record: { status: 'Failed', claimedAt: null, result: null } });
    return { status: 'failed' };
  }
  // the raw proof is no longer needed once the Portal exists
  await zite.stagedPortals.update({ id: rec.id, record: { status: 'Done', result: JSON.stringify(out), proof: null, payload: null } });
  return out;
}
