import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { integrations } from 'zitejs/integrations';
import { checkSchema, fieldsSchema } from '../lib/billScan';
import { UNREADABLE, askModel, summarise } from '../lib/billRead';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_TOTAL_BYTES = 28 * 1024 * 1024;

const typeOf = (f: { fileName: string; mimeType: string }) => {
  const t = f.mimeType.toLowerCase();
  if (t === 'application/pdf' || IMAGE_TYPES.includes(t)) return t;
  const ext = f.fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return null;
};

const toBase64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
  return btoa(bin);
};

/**
 * Reads an uploaded electricity bill (one or more PDFs or photos, all pages of the same bill) with the workspace's OpenAI connection.
 * Returns the figures for the bill form, plus any figures the visitor should confirm first. Nothing from the bill is stored or logged.
 */
export default createEndpoint({
  description: 'Reads the uploaded pages of an electricity bill and extracts the figures to fill in the form, flagging any it is unsure of',
  inputSchema: z.object({
    files: z.array(z.object({ fileUrl: z.string().url(), fileName: z.string().max(300), mimeType: z.string().max(100) })).min(1).max(8),
  }),
  outputSchema: z.object({
    configured: z.boolean(),
    fields: fieldsSchema.optional(),
    checks: z.array(checkSchema).optional(),
    notes: z.array(z.string()).optional(),
    message: z.string(),
  }),
  execute: async ({ input }) => {
    let apiKey: string;
    try {
      apiKey = (await integrations.get('openai')).accessToken;
    } catch (e) {
      console.error('parseBill: OpenAI connection unavailable', e instanceof Error ? e.message : e);
      return { configured: false, message: 'Your bill was uploaded, but automatic reading isn’t switched on yet. Please enter the figures on the following pages for now.' };
    }

    // fetch the uploaded pages
    const parts: any[] = [];
    let total = 0, skipped = 0;
    for (const f of input.files) {
      const type = typeOf(f);
      if (!type) { skipped++; continue; }
      let buf: ArrayBuffer;
      try {
        const res = await fetch(f.fileUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        buf = await res.arrayBuffer();
      } catch (e) {
        console.error('parseBill: could not fetch an uploaded page', e instanceof Error ? e.message : e);
        return { configured: true, message: UNREADABLE };
      }
      total += buf.byteLength;
      if (total > MAX_TOTAL_BYTES) return { configured: true, message: 'Those files are too large to read together. Try fewer or smaller pages, or enter the figures manually.' };
      const data = `data:${type};base64,${toBase64(buf)}`;
      parts.push(type === 'application/pdf'
        ? { type: 'file', file: { filename: 'bill.pdf', file_data: data } }
        : { type: 'image_url', image_url: { url: data, detail: 'high' } });
    }
    if (parts.length === 0) {
      return { configured: true, message: 'We can read PDFs and JPG, PNG or WebP photos. Please upload one of those, or enter the figures manually.' };
    }

    const output = await askModel(apiKey, parts);
    return { configured: true, ...summarise(output, skipped) };
  },
});
