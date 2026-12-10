import { CRM_BASE_URL } from './chat';

/**
 * Server-side calls to the Watts Better CRM's email verification endpoints (the CRM owns the codes, links and proofs).
 * The CRM reads its request fields from "inputs" and answers with the endpoint's output as the body.
 */
export async function crmCall<T>(name: 'sendEmailCode' | 'verifyEmailCode' | 'checkEmailVerified', inputs: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetch(`${CRM_BASE_URL}/api/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'live', inputs }),
  });
  let data: T | null = null;
  try { data = (await res.json()) as T; } catch { /* leave null */ }
  return { ok: res.ok, status: res.status, data };
}

/** True only when the CRM confirms this proof belongs to this address and the address has been verified (code or email link). */
export async function isEmailVerified(email: string, proof: string): Promise<boolean> {
  try {
    const r = await crmCall<{ verified?: boolean }>('checkEmailVerified', { email, proof });
    return r.ok && r.data?.verified === true;
  } catch (e) {
    console.error('isEmailVerified: CRM unreachable', e instanceof Error ? e.message : e);
    return false;
  }
}
