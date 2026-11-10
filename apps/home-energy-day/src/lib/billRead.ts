import OpenAI from 'openai';
import { BillCheck, BillFields, MODEL_INSTRUCTIONS, MODEL_TOOL, ModelOutput, interpret, modelOutputSchema } from './billScan';

/** Server side only (it needs the OpenAI key). The bill-reading steps shared by the endpoint and its tests. */

/** Models to try, best first. gpt-5.5 runs without a reasoning step so a bill reads in a few seconds. */
const MODELS: { model: string; effort?: string }[] = [{ model: 'gpt-5.5', effort: 'none' }, { model: 'gpt-4.1' }];

export const UNREADABLE = 'We couldn’t read that bill. Try a clearer PDF or photo of each page, or enter the figures manually.';

/** Sends the bill's pages to the AI and returns what it read, or null if no model could read them. */
export async function askModel(apiKey: string, pages: any[]): Promise<ModelOutput | null> {
  const content = [{ type: 'text', text: `Read this electricity bill. The ${pages.length === 1 ? 'file is' : `${pages.length} files are the pages of one bill. They are`} attached.` }, ...pages];
  const client = new OpenAI({ apiKey });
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
      if (parsed.success) return parsed.data;
      console.error('parseBill: unexpected model output', model, parsed.error.message.slice(0, 300));
    } catch (e) {
      console.error('parseBill: model call failed', model, e instanceof Error ? e.message.slice(0, 300) : e);
    }
  }
  return null;
}

/**
 * What the visitor is told: the figures to fill in (none if the pages can't be read as one whole bill), the ones to confirm, and a message.
 * `skipped` is how many uploaded files were of a type we can't read.
 */
export function summarise(output: ModelOutput | null, skipped: number): { fields?: BillFields; checks?: BillCheck[]; notes?: string[]; message: string } {
  if (!output) return { message: UNREADABLE };
  const { fields, checks, notices, problem } = interpret(output);
  if (!fields) return { message: problem ?? UNREADABLE };
  const tou = fields.tariffMode === 'tou';
  const lead = checks.length === 0
    ? 'Bill read — please check the figures on the following pages.'
    : `Bill read, but we weren’t sure of ${checks.length === 1 ? 'one figure' : `${checks.length} figures`}: ${checks.map((c) => c.label.toLowerCase()).join(', ')}. Please check ${checks.length === 1 ? 'it' : 'them'} against your bill.`;
  const notes = [
    ...notices,
    ...(skipped ? [`${skipped === 1 ? 'One file was' : `${skipped} files were`} skipped because it isn’t a PDF or photo we can read.`] : []),
    ...(tou ? ['Check the hours for each price bracket match your bill.'] : []),
  ];
  return { fields, checks, notes, message: [lead, ...notes].join(' ') };
}
