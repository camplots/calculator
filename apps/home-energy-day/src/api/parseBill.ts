import { z } from 'zod';
import OpenAI from 'openai';
import { createEndpoint } from 'zitejs/backend';
import { integrations } from 'zitejs/integrations';
import { MODEL_INSTRUCTIONS, MODEL_TOOL, checkSchema, fieldsSchema, interpret, modelOutputSchema } from '../lib/billScan';

/** Models to try, best first. gpt-5.5 runs without a reasoning step so a bill reads in a few seconds. */
const MODELS: { model: string; effort?: string }[] = [{ model: 'gpt-5.5', effort: 'none' }, { model: 'gpt-4.1' }];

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
    const unreadable = 'We couldn’t read that bill. Try a clearer PDF or photo of each page, or enter the figures manually.';

    let apiKey: string;
    try {
      apiKey = (await integrations.get('openai')).accessToken;
    } catch (e) {
      console.error('parseBill: OpenAI connection unavailable', e instanceof Error ? e.message : e);
      return { configured: false, message: 'Your bill was uploaded, but automatic reading isn’t switched on yet. Please enter the figures below for now.' };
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
        return { configured: true, message: unreadable };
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

    const content = [{ type: 'text', text: `Read this electricity bill. The ${parts.length === 1 ? 'file is' : `${parts.length} files are the pages of one bill. They are`} attached.` }, ...parts];
    const client = new OpenAI({ apiKey });
    let output: z.infer<typeof modelOutputSchema> | null = null;
    for (const { model, effort } of MODELS) {
      try {
        const r = await client.chat.completions.create({
          model,
          ...(effort ? { reasoning_effort: effort } : {}),
          messages: [{ role: 'system', content: MODEL_INSTRUCTIONS }, { role: 'user', content }],
          tools: [{ type: 'function', function: { name: MODEL_TOOL.name, description: MODEL_TOOL.description, parameters: MODEL_TOOL.input_schema as unknown as Record<string, unknown> } }],
          tool_choice: { type: 'function', function: { name: MODEL_TOOL.name } },
        } as any);
        const call = (r.choices[0]?.message?.tool_calls ?? [])[0] as { function?: { arguments?: string } } | undefined;
        const parsed = modelOutputSchema.safeParse(JSON.parse(call?.function?.arguments ?? 'null'));
        if (parsed.success) { output = parsed.data; break; }
        console.error('parseBill: unexpected model output', model, parsed.error.message.slice(0, 300));
      } catch (e) {
        console.error('parseBill: model call failed', model, e instanceof Error ? e.message.slice(0, 300) : e);
      }
    }
    if (!output) return { configured: true, message: unreadable };

    const { fields, checks, notices, problem } = interpret(output);
    if (!fields) {
      return { configured: true, message: problem ? `${problem.replace(/[.!]*$/, '')}. Try a clearer PDF or photo of each page, or enter the figures manually.` : unreadable };
    }
    const tou = fields.tariffMode === 'tou';
    const lead = checks.length === 0
      ? 'Bill read — please check the figures below.'
      : `Bill read, but we weren’t sure of ${checks.length === 1 ? 'one figure' : `${checks.length} figures`}: ${checks.map((c) => c.label.toLowerCase()).join(', ')}. Please check ${checks.length === 1 ? 'it' : 'them'} against your bill.`;
    const notes = [...notices, ...(skipped ? [`${skipped === 1 ? 'One file was' : `${skipped} files were`} skipped because it isn’t a PDF or photo we can read.`] : []), ...(tou ? ['Check the hours for each price bracket match your bill.'] : [])];
    return { configured: true, fields, checks, notes, message: [lead, ...notes].join(' ') };
  },
});
