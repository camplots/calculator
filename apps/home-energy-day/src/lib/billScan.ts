import { z } from 'zod';

/**
 * Bill scanning, the parts that don't depend on which AI reads the bill: the figures we ask for, the shape the bill form wants,
 * and the checks that decide which figures the visitor is asked to confirm before the form is filled in.
 */

export const FIGURE_KEYS = [
  'days', 'supply', 'feedIn',
  'rate_flat', 'rate_peak', 'rate_shoulder', 'rate_offpeak',
  'use_flat', 'use_peak', 'use_shoulder', 'use_offpeak',
  'exported', 'invoiceTotal',
] as const;
export type FigureKey = (typeof FIGURE_KEYS)[number];

export const BRACKETS = ['flat', 'peak', 'shoulder', 'offpeak'] as const;
export type BracketKey = (typeof BRACKETS)[number];

/** What each figure is called when we ask about it, and the range a normal Australian bill falls in (outside it, we ask). */
export const FIGURE_META: Record<FigureKey, { label: string; unit: string; lo: number; hi: (days: number) => number }> = {
  days: { label: 'Days on the bill', unit: 'days', lo: 25, hi: () => 100 },
  supply: { label: 'Daily supply charge', unit: 'c/day', lo: 40, hi: () => 300 },
  feedIn: { label: 'Solar feed-in rate', unit: 'c/kWh', lo: 0, hi: () => 25 },
  rate_flat: { label: 'Usage price (single rate)', unit: 'c/kWh', lo: 8, hi: () => 80 },
  rate_peak: { label: 'Peak price', unit: 'c/kWh', lo: 8, hi: () => 90 },
  rate_shoulder: { label: 'Shoulder price', unit: 'c/kWh', lo: 8, hi: () => 80 },
  rate_offpeak: { label: 'Off-peak price', unit: 'c/kWh', lo: 5, hi: () => 70 },
  use_flat: { label: 'Electricity used (single rate)', unit: 'kWh', lo: 1, hi: (d) => d * 80 },
  use_peak: { label: 'Peak usage', unit: 'kWh', lo: 0, hi: (d) => d * 60 },
  use_shoulder: { label: 'Shoulder usage', unit: 'kWh', lo: 0, hi: (d) => d * 60 },
  use_offpeak: { label: 'Off-peak usage', unit: 'kWh', lo: 0, hi: (d) => d * 60 },
  exported: { label: 'Solar exported', unit: 'kWh', lo: 0, hi: (d) => d * 50 },
  invoiceTotal: { label: 'Total on the bill', unit: '$', lo: 10, hi: () => 5000 },
};

const periodRate = z.object({ flat: z.number(), peak: z.number(), shoulder: z.number(), offpeak: z.number() }).partial();

/** The figures that fill the bill form (the same shape the bill form already reads). */
export const fieldsSchema = z.object({
  days: z.number().optional(),
  startDate: z.string().optional(),
  tariffMode: z.enum(['tou', 'flat']).optional(),
  supply: z.number().optional(), // c/day
  feedIn: z.number().optional(), // c/kWh
  rates: periodRate.optional(), // c/kWh
  use: periodRate.optional(), // kWh
  exported: z.number().optional(),
  invoiceTotal: z.number().optional(),
});
export type BillFields = z.infer<typeof fieldsSchema>;

/** A figure we want the visitor to confirm: our best reading of it (null when it couldn't be found), and why we're not sure. */
export const checkSchema = z.object({
  key: z.enum(FIGURE_KEYS),
  label: z.string(),
  unit: z.string(),
  value: z.number().nullable(),
  note: z.string(),
});
export type BillCheck = z.infer<typeof checkSchema>;

/** What the AI hands back. */
export const modelOutputSchema = z.object({
  is_electricity_bill: z.boolean(),
  problem: z.string().nullish(),
  period_start: z.string().nullish(),
  brackets: z.array(z.enum(BRACKETS)),
  has_solar_export: z.boolean(),
  figures: z.array(z.object({
    key: z.enum(FIGURE_KEYS),
    value: z.number().nullable(),
    sure: z.boolean(),
    note: z.string().nullish(),
  })),
});
export type ModelOutput = z.infer<typeof modelOutputSchema>;

/** The same shape as a JSON schema, for the AI's tool call. */
export const MODEL_TOOL = {
  name: 'report_bill',
  description: 'Report the figures read from the electricity bill.',
  input_schema: {
    type: 'object',
    properties: {
      is_electricity_bill: { type: 'boolean', description: 'false if the upload is not an electricity bill, or is too unclear to read at all' },
      problem: { type: ['string', 'null'], description: 'When is_electricity_bill is false: one short plain-English sentence on why' },
      period_start: { type: ['string', 'null'], description: 'First day of the billing period, YYYY-MM-DD' },
      brackets: { type: 'array', items: { type: 'string', enum: [...BRACKETS] }, description: 'The usage price brackets on the bill. ["flat"] for a single rate; otherwise the time-of-use ones that appear (peak, shoulder, offpeak)' },
      has_solar_export: { type: 'boolean', description: 'true if the bill shows solar exports or a feed-in credit' },
      figures: {
        type: 'array',
        description: 'One entry for every figure you can find or were looking for',
        items: {
          type: 'object',
          properties: {
            key: { type: 'string', enum: [...FIGURE_KEYS] },
            value: { type: ['number', 'null'], description: 'The figure in the unit named in the instructions, or null if it is not on the bill' },
            sure: { type: 'boolean', description: 'true only if the figure is printed plainly and its unit is clear' },
            note: { type: ['string', 'null'], description: 'When not sure: what you saw, in plain words (under 120 characters)' },
          },
          required: ['key', 'value', 'sure'],
        },
      },
    },
    required: ['is_electricity_bill', 'brackets', 'has_solar_export', 'figures'],
  },
} as const;

export const MODEL_INSTRUCTIONS = `You read Australian household electricity bills. The files are the pages (PDF pages or photos) of ONE bill. If they turn out to be different bills, read the most recent one. Report the figures by calling report_bill. Never repeat personal details (name, address, account or meter numbers); only the numbers asked for.

Figures to report, each in the unit shown:
- days: days in the billing period.
- supply: the daily supply charge, in cents per day, GST included.
- use_flat / use_peak / use_shoulder / use_offpeak: kWh bought from the grid over the whole billing period in that price bracket. Add up lines that belong to the same bracket.
- rate_flat / rate_peak / rate_shoulder / rate_offpeak: usage price in cents per kWh, GST included.
- exported: kWh sent back to the grid (solar export) over the period. feedIn: the feed-in rate paid for exports, in cents per kWh.
- invoiceTotal: dollars charged for this period, GST included. Not the amount due including earlier balances, and not a credit or rebate figure.

Rules:
- "brackets" is ["flat"] for a single-rate bill, or the time-of-use brackets that appear ("peak", "shoulder", "offpeak"). Some bills have only peak and off-peak; do not invent a shoulder.
- Give a usage figure and a price for every bracket you list.
- Ignore controlled load / dedicated circuit / hot water tariffs, demand charges, one-off fees and green power levies. They are not general usage.
- Convert dollars to cents (0.31 per kWh is 31 c/kWh). If prices are shown only without GST, multiply by 1.1 and set sure to false with a note that you added GST.
- If the usage price steps up or down with volume (tiers), use the average price across the usage (weighted by kWh), set sure to false and say so in the note.
- If the feed-in rate has two stages, report the first-stage rate, set sure to false and say so.
- Set sure to false whenever you had to guess, the print is blurry or cut off, pages disagree, or the unit or GST basis is unclear. Use sure true only when the figure is printed plainly.
- Never guess a missing number: use null and explain in the note.
- has_solar_export is false when the bill shows no solar exports or feed-in credit; in that case you do not need exported or feedIn.
- If the upload is not an electricity bill, or is too unclear to read, set is_electricity_bill to false and say why in problem.`;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The set of figures a bill like this one has to give us. */
const requiredKeys = (m: ModelOutput): FigureKey[] => {
  const keys: FigureKey[] = ['days', 'supply'];
  m.brackets.forEach((k) => keys.push(`rate_${k}` as FigureKey, `use_${k}` as FigureKey));
  if (m.has_solar_export) keys.push('exported', 'feedIn');
  return keys;
};

/**
 * Turns what the AI read into the form's figures, plus the figures worth confirming with the visitor: ones the AI wasn't sure of,
 * ones that were outside what a normal bill shows, and ones it couldn't find at all.
 */
export function interpret(m: ModelOutput): { fields?: BillFields; checks: BillCheck[]; problem?: string } {
  if (!m.is_electricity_bill || m.brackets.length === 0) {
    return { checks: [], problem: m.problem?.trim() || undefined };
  }
  const byKey = new Map(m.figures.map((f) => [f.key, f]));
  const val = (k: FigureKey) => { const v = byKey.get(k)?.value; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
  const days = val('days');
  const spanDays = days && days > 0 ? days : 91;

  const checks: BillCheck[] = [];
  const ask = (key: FigureKey, note: string) => {
    const meta = FIGURE_META[key];
    const v = val(key);
    checks.push({ key, label: meta.label, unit: meta.unit, value: v === null ? null : round2(v), note });
  };

  for (const key of requiredKeys(m)) {
    const f = byKey.get(key);
    const v = val(key);
    const meta = FIGURE_META[key];
    if (v === null) { ask(key, f?.note?.trim() || 'We couldn’t find this on your bill.'); continue; }
    if (v < 0) { ask(key, 'That came out negative, which can’t be right.'); continue; }
    if (v < meta.lo || v > meta.hi(spanDays)) {
      ask(key, f?.note?.trim() && !f.sure ? f.note.trim() : v < meta.lo ? 'This is lower than a normal bill shows.' : 'This is higher than a normal bill shows.');
      continue;
    }
    if (!f?.sure) ask(key, f?.note?.trim() || 'The print was hard to read.');
  }

  const startDate = m.period_start && /^\d{4}-\d{2}-\d{2}$/.test(m.period_start) ? m.period_start : undefined;
  const tou = m.brackets.some((k) => k !== 'flat');
  const rates: Record<string, number> = {};
  const use: Record<string, number> = {};
  for (const k of BRACKETS) {
    const r = val(`rate_${k}` as FigureKey), u = val(`use_${k}` as FigureKey);
    if (m.brackets.includes(k)) {
      if (r !== null && r > 0) rates[k] = round2(r);
      if (u !== null && u >= 0) use[k] = round2(u);
    } else if (tou && k !== 'flat') {
      use[k] = 0; // a bracket this bill doesn't have must not keep the form's starting figure
    }
  }
  const exported = m.has_solar_export ? val('exported') : 0;
  const feedIn = m.has_solar_export ? val('feedIn') : null;
  const total = val('invoiceTotal');
  const supply = val('supply');
  const fields: BillFields = {
    ...(days !== null && days > 0 ? { days: Math.round(days) } : {}),
    ...(startDate ? { startDate } : {}),
    tariffMode: tou ? 'tou' : 'flat',
    ...(supply !== null && supply >= 0 ? { supply: round2(supply) } : {}),
    ...(feedIn !== null && feedIn >= 0 ? { feedIn: round2(feedIn) } : {}),
    ...(Object.keys(rates).length ? { rates } : {}),
    ...(Object.keys(use).length ? { use } : {}),
    ...(exported !== null && exported >= 0 ? { exported: round2(exported) } : {}),
    ...(total !== null && total > 0 ? { invoiceTotal: round2(total) } : {}),
  };
  return { fields, checks };
}

/** Sets one confirmed figure in the fields. */
export function withFigure(f: BillFields, key: FigureKey, v: number): BillFields {
  if (key === 'days') return { ...f, days: Math.max(1, Math.round(v)) };
  if (key === 'supply' || key === 'feedIn' || key === 'exported' || key === 'invoiceTotal') return { ...f, [key]: v };
  const [kind, bracket] = key.split('_') as ['rate' | 'use', BracketKey];
  const group = kind === 'rate' ? 'rates' : 'use';
  return { ...f, [group]: { ...(f[group] ?? {}), [bracket]: v } };
}
