import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';

const fields = z.object({
  days: z.number().optional(),
  startDate: z.string().optional(),
  tariffMode: z.enum(['tou', 'flat']).optional(),
  supply: z.number().optional(), // c/day
  feedIn: z.number().optional(), // c/kWh
  rates: z.object({ flat: z.number(), peak: z.number(), shoulder: z.number(), offpeak: z.number() }).partial().optional(), // c/kWh
  use: z.object({ flat: z.number(), peak: z.number(), shoulder: z.number(), offpeak: z.number() }).partial().optional(), // kWh
  exported: z.number().optional(),
  invoiceTotal: z.number().optional(),
});

/**
 * Bill ingestion. The extraction provider is plugged in later: set the secrets
 * ZITE_BILL_PARSER_URL (and optionally ZITE_BILL_PARSER_KEY). The provider receives
 * { fileUrl, fileName, mimeType } and should return JSON matching `fields`.
 */
export default createEndpoint({
  description: 'Reads an uploaded electricity bill and extracts the figures to fill in the form',
  inputSchema: z.object({ fileUrl: z.string().url(), fileName: z.string(), mimeType: z.string() }),
  outputSchema: z.object({ configured: z.boolean(), fields: fields.optional(), message: z.string() }),
  execute: async ({ input }) => {
    const env = process.env as Record<string, string | undefined>;
    const url = env.ZITE_BILL_PARSER_URL;
    if (!url) {
      return { configured: false, message: 'Your bill was uploaded, but automatic reading isn’t switched on yet. Please enter the figures below for now.' };
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(env.ZITE_BILL_PARSER_KEY ? { Authorization: `Bearer ${env.ZITE_BILL_PARSER_KEY}` } : {}) },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      console.error('Bill parser failed', res.status, await res.text());
      return { configured: true, message: 'We couldn’t read that bill. Try a clearer PDF or photo, or enter the figures manually.' };
    }
    const parsed = fields.safeParse(await res.json());
    if (!parsed.success) {
      console.error('Bill parser returned unexpected shape', parsed.error.message);
      return { configured: true, message: 'The bill was read but the figures didn’t look right. Please check and enter them manually.' };
    }
    return { configured: true, fields: parsed.data, message: 'Bill read — please check the figures below.' };
  },
});
