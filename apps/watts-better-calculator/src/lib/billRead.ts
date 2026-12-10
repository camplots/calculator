import { BillCheck, BillFields, MODEL_INSTRUCTIONS, MODEL_TOOL, ModelOutput, interpret, modelOutputSchema } from './billScan';

/** Start with the economical Flash-Lite model; retry with Hydrogen if extraction fails. */
const MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export const UNREADABLE = 'We couldn’t read that bill. Try a clearer PDF or photo of each page, or enter the figures manually.';

type GeminiStep = { type?: string; name?: string; arguments?: unknown };
type GeminiInteraction = { steps?: GeminiStep[] };

function toGeminiContent(page: any) {
  const dataUrl: string = page.type === 'file' ? page.file.file_data : page.image_url.url;
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma < 0) throw new Error('Unsupported bill page data.');
  const mimeType = dataUrl.slice(5, comma).split(';')[0];
  const data = dataUrl.slice(comma + 1);
  return mimeType === 'application/pdf'
    ? { type: 'document', mime_type: mimeType, data }
    : { type: 'image', mime_type: mimeType, data };
}

/** Sends uploaded bill pages to Gemini and returns the validated extraction, or null if no model could read them. */
export async function askModel(apiKey: string, pages: any[]): Promise<ModelOutput | null> {
  const input = [
    { type: 'text', text: `Read all ${pages.length === 1 ? 'attached file' : `${pages.length} attached files`} as one Australian household electricity bill. A PDF may contain multiple pages. Inspect every page, avoid counting duplicate/overlapping pages twice, and do not combine clearly different bills. Extract only the requested bill figures; do not guess.` },
    ...pages.map(toGeminiContent),
  ];
  for (const model of MODELS) {
    try {
      const response = await fetch(GEMINI_INTERACTIONS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          model,
          store: false,
          system_instruction: MODEL_INSTRUCTIONS,
          input,
          tools: [{ type: 'function', name: MODEL_TOOL.name, description: MODEL_TOOL.description, parameters: MODEL_TOOL.input_schema }],
          generation_config: { tool_choice: { allowed_tools: { mode: 'any', tools: [MODEL_TOOL.name] } } },
        }),
      });
      if (!response.ok) throw new Error(`Gemini API returned HTTP ${response.status}`);
      const result = await response.json() as GeminiInteraction;
      const call = result.steps?.find((step) => step.type === 'function_call' && step.name === MODEL_TOOL.name);
      const args = typeof call?.arguments === 'string' ? JSON.parse(call.arguments) : call?.arguments;
      const parsed = modelOutputSchema.safeParse(args ?? null);
      if (parsed.success) return parsed.data;
      console.error('parseBill: unexpected Gemini output', model, parsed.error.message.slice(0, 300));
    } catch (error) {
      console.error('parseBill: Gemini model call failed', model, error instanceof Error ? error.message.slice(0, 300) : 'Unknown error');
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
