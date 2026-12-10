import { z } from 'zod';

/**
 * Bill scanning, the parts that don't depend on which AI reads the bill: the figures we ask for, the shape the bill form wants,
 * and the checks that decide which figures the visitor is asked to confirm before the form is filled in.
 */

export const FIGURE_KEYS = [
  'days', 'supply', 'feedIn', 'feedInFirstKwh', 'feedInRate2',
  'rate_flat', 'rate_peak', 'rate_shoulder', 'rate_offpeak',
  'use_flat', 'use_peak', 'use_shoulder', 'use_offpeak',
  'exported', 'invoiceTotal',
  'use_cl', 'rate_cl', 'supply_cl', // the controlled load, if the bill has one
] as const;
export type FigureKey = (typeof FIGURE_KEYS)[number];

export const BRACKETS = ['flat', 'peak', 'shoulder', 'offpeak'] as const;
export type BracketKey = (typeof BRACKETS)[number];
/** Where a stepped or changing price can be listed: a usage bracket, or the controlled load ('cl'). */
export const TIER_BRACKETS = [...BRACKETS, 'cl'] as const;
export type TierBracket = (typeof TIER_BRACKETS)[number];

/** What each figure is called when we ask about it, and the range a normal Australian bill falls in (outside it, we ask). */
export const FIGURE_META: Record<FigureKey, { label: string; unit: string; lo: number; hi: (days: number) => number }> = {
  days: { label: 'Days on the bill', unit: 'days', lo: 25, hi: () => 100 },
  supply: { label: 'Daily supply charge', unit: 'c/day', lo: 40, hi: () => 300 },
  feedIn: { label: 'Solar feed-in rate', unit: 'c/kWh', lo: 0, hi: () => 25 },
  feedInFirstKwh: { label: 'Solar feed-in first-stage allowance', unit: 'kWh/day', lo: 0.1, hi: () => 100 },
  feedInRate2: { label: 'Solar feed-in rate after first stage', unit: 'c/kWh', lo: 0, hi: () => 25 },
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
  use_cl: { label: 'Controlled load usage', unit: 'kWh', lo: 0, hi: (d) => d * 40 },
  rate_cl: { label: 'Controlled load price', unit: 'c/kWh', lo: 5, hi: () => 60 },
  supply_cl: { label: 'Controlled load supply charge', unit: 'c/day', lo: 0, hi: () => 100 },
};

const periodRate = z.object({ flat: z.number(), peak: z.number(), shoulder: z.number(), offpeak: z.number() }).partial();

/** The figures that fill the bill form (the same shape the bill form already reads). */
export const fieldsSchema = z.object({
  days: z.number().optional(),
  startDate: z.string().optional(),
  tariffMode: z.enum(['tou', 'flat']).optional(),
  brackets: z.array(z.enum(BRACKETS)).optional(),
  supply: z.number().optional(), // c/day
  feedIn: z.number().optional(), // c/kWh
  feedInTier: z.object({ firstKwh: z.number().optional(), rate2: z.number().optional() }).nullable().optional(),
  rates: periodRate.optional(), // c/kWh
  use: periodRate.optional(), // kWh
  exported: z.number().optional(),
  invoiceTotal: z.number().optional(),
  /** Whether the bill shows solar exports (a feed-in line or credit) */
  hasSolarExport: z.boolean().optional(),
  /** The controlled load: an object when the bill has one (any figure we couldn't find is left out), null when the bill has none. */
  controlled: z.object({ kWh: z.number(), rate: z.number(), supply: z.number() }).partial().nullable().optional(),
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
  has_two_stage_feed_in: z.boolean(),
  has_controlled_load: z.boolean().nullish(),
  prices_include_gst: z.boolean().nullish(),
  different_bills: z.boolean().nullish(),
  usage_covers_whole_period: z.boolean().nullish(),
  usage_lines_days: z.number().nullish(),
  average_daily_usage: z.number().nullish(),
  pages_note: z.string().nullish(),
  figures: z.array(z.object({
    key: z.enum(FIGURE_KEYS),
    value: z.number().nullable(),
    sure: z.boolean(),
    note: z.string().nullish(),
  })),
  tiers: z.array(z.object({ bracket: z.enum(TIER_BRACKETS), kwh: z.number(), cents: z.number() })).nullish(),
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
      has_two_stage_feed_in: { type: 'boolean', description: 'true only when the solar feed-in credit has a first-stage allowance and a different rate after it; otherwise false' },
      has_controlled_load: { type: ['boolean', 'null'], description: 'true if the bill charges a controlled load tariff (a separate cheaper tariff for a dedicated circuit, usually hot water; may be called off-peak 2, CL1, CL2, tariff 31 or 33); false if it clearly has none; null if you cannot tell' },
      prices_include_gst: { type: ['boolean', 'null'], description: 'true if the usage prices and supply charge as printed include GST, false if they are printed without GST, null if you cannot tell' },
      different_bills: { type: ['boolean', 'null'], description: 'true if the files clearly come from different bills (different billing periods or issue dates, or different accounts). Do not repeat any of those details' },
      usage_covers_whole_period: { type: ['boolean', 'null'], description: 'true if the usage charges for the WHOLE billing period are on the pages you were given; false if part of them are missing (for example the pages are only part of a longer bill, or the usage lines cover fewer days than the billing period)' },
      usage_lines_days: { type: ['number', 'null'], description: 'How many days the usage lines you can see add up to (for example a block of 44 days plus a block of 8 days is 52). null if you cannot tell' },
      average_daily_usage: { type: ['number', 'null'], description: 'The printed average daily electricity usage in kWh/day only when explicitly stated for the whole billing period; null if absent or only calculated from a partial usage block' },
      pages_note: { type: ['string', 'null'], description: 'When pages look to be missing: one plain sentence saying which (for example "This is page 3 of 3, so pages 1 and 2 with your usage and prices are missing"). Otherwise null' },
      tiers: {
        type: ['array', 'null'],
        description: 'Only when the usage price of a bracket steps with volume (for example the first 1,100 kWh at one price, the rest at another) or changes part-way through the bill: one entry per step or per part of the period, with the kWh used in that part and its price as printed',
        items: {
          type: 'object',
          properties: {
            bracket: { type: 'string', enum: [...TIER_BRACKETS] },
            kwh: { type: 'number', description: 'kWh billed at this step (not the step threshold)' },
            cents: { type: 'number', description: 'price of this step in cents per kWh, as printed' },
          },
          required: ['bracket', 'kwh', 'cents'],
        },
      },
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
    required: ['is_electricity_bill', 'brackets', 'has_solar_export', 'has_two_stage_feed_in', 'figures'],
  },
} as const;

export const MODEL_INSTRUCTIONS = `You read Australian household electricity bills for an energy-use calculator. The attachments can be one or more photos and/or PDFs; a PDF can contain several pages, and each photo is usually one page. Inspect every page in every attachment, in the order provided, before extracting anything. The pages are intended to be ONE bill, but the customer may have omitted pages, uploaded a duplicate page, or accidentally included pages from different bills. Treat repeated/overlapping pages as one page and never count their usage twice. Combine figures only when the pages clearly belong to the same billing period; if they clearly come from different bills, set different_bills to true and do not combine or choose between them. Set usage_covers_whole_period to false only when there is clear evidence that some of the period’s usage charges are missing (for example, a visible page number shows other pages are absent, or the usage-line dates/days cover less than the billing period). Do not infer missing usage just because only one page or file was uploaded, or because the bill is laid out across several pages. When you can establish a partial period, explain the evidence in pages_note and give usage_lines_days; otherwise leave usage_covers_whole_period null. Extract average_daily_usage only when the bill explicitly prints an average daily usage for the entire billing period; do not calculate it from a partial usage line. Still report every figure that IS visible (prices, supply charge, usage lines visible, and the total for the period). Read printed figures and units carefully, including decimals, cents versus dollars, kWh versus kW, and date ranges. Never infer a figure from the amount due or calculate a rate from a line total. Report the figures by calling report_bill. Never repeat personal details (name, address, account or meter numbers); only the numbers asked for.

Figures to report, each in the unit shown:
- days: days in the billing period.
- average_daily_usage: average daily electricity usage in kWh/day, only when the bill explicitly prints a whole-period average.
- supply: the daily supply charge, in cents per day, exactly as printed.
- use_flat / use_peak / use_shoulder / use_offpeak: kWh bought from the grid over the whole billing period in that price bracket. Add up lines that belong to the same bracket.
- rate_flat / rate_peak / rate_shoulder / rate_offpeak: usage price in cents per kWh, exactly as printed.
- exported: kWh sent back to the grid (solar export) over the period. feedIn: the first-stage feed-in rate in cents per kWh. If a bill has a two-stage feed-in rate, also report feedInFirstKwh as the amount covered by the first stage in kWh/day and feedInRate2 as the rate after that threshold in cents per kWh.
- invoiceTotal: dollars charged for this period, GST included. Not the amount due including earlier balances, and not a credit or rebate figure.

Rules:
- "brackets" is ["flat"] for a single-rate bill, or the time-of-use brackets that appear ("peak", "shoulder", "offpeak"). Some bills have only peak and off-peak; do not invent a shoulder.
- Give a usage figure and a price for every bracket you list.
- A controlled load (a separate tariff for a dedicated circuit, usually hot water, shown as controlled load, off-peak 2, CL1, CL2, or tariff 31 or 33) is never part of the general brackets. Set has_controlled_load to true when the bill charges one and report use_cl (kWh over the whole billing period), rate_cl (its price in c/kWh) and supply_cl (its own daily supply charge in c/day, often printed as 'Supply Charge Controlled Load'). If there is more than one controlled load tariff, add their kWh, list each one's kWh and price in tiers with bracket 'cl' (so the price can be averaged), and add their supply charges. Set has_controlled_load to false when the bill clearly has none, null if you cannot tell.
- Ignore demand charges, one-off fees and green power levies. They are not general usage.
- Convert dollars to cents (0.31 per kWh is 31 c/kWh) and do no other arithmetic on prices. Do NOT add or remove GST yourself: report prices as printed and say in prices_include_gst whether they include GST.
- If the usage price of a bracket steps with volume, or the price changes part-way through the bill (a price change or plan change, with a separate block of charges for each part of the period), list every step or part in tiers (kWh used in it and its price as printed). Give use_<bracket> as the total kWh and leave rate_<bracket> null.
- days is the whole billing period. supply is the daily supply charge; if it changed part-way through the bill, give the latest one, set sure to false and say so in the note.
- Set has_two_stage_feed_in to true only when the bill explicitly shows a first-stage feed-in allowance and a different rate after that allowance; otherwise false. For a two-stage feed-in, report feedIn as the first-stage rate, feedInFirstKwh as the first-stage threshold in kWh/day (divide a whole-bill-period threshold by days if needed), and feedInRate2 as the following rate. Set sure false for any unclear figure and explain in its note. Feed-in rates have no GST added.
- Set sure to false whenever you had to guess, the print is blurry or cut off, pages disagree, or the unit or GST basis is unclear. Use sure true only when the figure is printed plainly.
- Never guess a missing number: use null and explain in the note.
- has_solar_export is false when the bill shows no solar exports or feed-in credit; in that case you do not need exported or feedIn.
- If the upload is not an electricity bill, or is too unclear to read, set is_electricity_bill to false and say why in problem.`;

const round2 = (n: number) => Math.round(n * 100) / 100;
const cents = (n: number) => `${round2(n)}c`;

/** The set of figures a bill like this one has to give us. */
const requiredKeys = (m: ModelOutput): FigureKey[] => {
  const keys: FigureKey[] = ['days', 'supply'];
  m.brackets.forEach((k) => keys.push(`rate_${k}` as FigureKey, `use_${k}` as FigureKey));
  if (m.has_solar_export) keys.push('exported', 'feedIn');
  if (m.has_two_stage_feed_in) keys.push('feedInFirstKwh', 'feedInRate2');
  if (m.has_controlled_load === true) keys.push('use_cl', 'rate_cl', 'supply_cl');
  return keys;
};

/**
 * Turns what the AI read into the form's figures, plus the figures worth confirming with the visitor: ones the AI wasn't sure of,
 * ones that were outside what a normal bill shows, and ones it couldn't find at all. The arithmetic the form needs (adding GST,
 * averaging stepped prices) is done here, not by the AI. `notices` are things worth telling the visitor that need no answer.
 */
export function interpret(raw: ModelOutput): { fields?: BillFields; checks: BillCheck[]; notices: string[]; problem?: string } {
  const notices: string[] = [];
  // a bill with one usage bracket is a single-rate bill, whatever the retailer calls it (Origin's general usage is labelled "Peak")
  const only = raw.brackets.length === 1 && raw.brackets[0] !== 'flat' ? raw.brackets[0] : null;
  const m: ModelOutput = !only ? raw : {
    ...raw,
    brackets: ['flat'],
    figures: raw.figures.map((f) => (f.key === `rate_${only}` ? { ...f, key: 'rate_flat' as const } : f.key === `use_${only}` ? { ...f, key: 'use_flat' as const } : f)),
    tiers: raw.tiers?.map((t) => (t.bracket === only ? { ...t, bracket: 'flat' as const } : t)),
  };
  // pages that don't add up to one whole bill can't be read reliably: say so, rather than filling in a few figures and leaving the rest
  const incomplete = () => {
    const where = m.pages_note?.trim().replace(/[.!\s]*$/, '');
    return { checks: [], notices, problem: `We couldn’t find all of your usage and prices on these pages.${where ? ` ${where}.` : ''} Add the missing pages and read again, or enter your figures manually.` };
  };
  if (!m.is_electricity_bill) {
    const why = m.problem?.trim().replace(/[.!\s]*$/, '');
    return { checks: [], notices, problem: `${why ? `${why}. ` : ''}Try a clearer PDF or photo of each page, or enter your figures manually.` };
  }
  if (m.different_bills === true) {
    return { checks: [], notices, problem: 'These pages look like they come from different bills, so we can’t combine them. Remove any that don’t belong, then read again.' };
  }
  if (m.brackets.length === 0) return incomplete();
  const byKey = new Map(m.figures.map((f) => [f.key, f]));
  const sure = (k: FigureKey) => byKey.get(k)?.sure === true;
  const printed = (k: FigureKey) => { const v = byKey.get(k)?.value; return typeof v === 'number' && Number.isFinite(v) ? v : null; };

  // GST: the form wants prices with GST. Add it when the bill prints them without.
  const gst = m.prices_include_gst === false ? 1.1 : 1;
  if (m.prices_include_gst === false) notices.push('Your bill shows prices without GST, so we added 10% to match the form.');
  if (m.prices_include_gst == null) notices.push('We couldn’t tell whether the prices on your bill include GST. We’ve assumed they do, so check them against your bill.');
  const withGst = (k: FigureKey, v: number | null) => (v === null ? null : k === 'supply' || k === 'supply_cl' || k.startsWith('rate_') ? v * gst : v);

  // stepped prices can't be represented in the form: use the average price across the kWh used, and ask the visitor to confirm it
  const stepped = new Map<TierBracket, { kwh: number; rate: number; steps: number[] }>();
  for (const k of TIER_BRACKETS) {
    const t = (m.tiers ?? []).filter((x) => x.bracket === k && x.kwh > 0 && x.cents > 0);
    if (t.length >= 2) {
      const kwh = t.reduce((a, x) => a + x.kwh, 0);
      stepped.set(k, { kwh, rate: t.reduce((a, x) => a + x.kwh * x.cents, 0) / kwh, steps: t.map((x) => x.cents) });
    }
  }
  // When a single-rate bill prints a whole-period daily average, it gives us a better full-period total than a partial usage line.
  const periodDays = printed('days');
  const covered = m.usage_lines_days ?? 0;
  const confirmedPartial = m.usage_covers_whole_period === false && covered > 0 && periodDays !== null && periodDays > 0 && covered < periodDays;
  const usageKey = `use_${m.brackets[0]}` as FigureKey;
  const averageTotal = m.brackets.length === 1 && periodDays !== null && periodDays > 0
    && typeof m.average_daily_usage === 'number' && Number.isFinite(m.average_daily_usage) && m.average_daily_usage >= 0
    ? m.average_daily_usage * periodDays : null;
  const useAverage = averageTotal !== null && (m.usage_covers_whole_period === false || !sure(usageKey));
  if (useAverage) notices.push('We used the bill’s printed average daily usage to estimate electricity use for the full billing period.');
  let scale = 1;
  const value = (k: FigureKey): number | null => {
    const [kind, bracket] = k.split('_') as [string, TierBracket];
    const s = stepped.get(bracket);
    if (kind === 'use' && useAverage && bracket === m.brackets[0]) return averageTotal!;
    if (s && kind === 'rate') return s.rate * gst;
    if (s && kind === 'use' && printed(k) === null) return s.kwh * scale;
    const v = withGst(k, printed(k));
    return kind === 'use' && v !== null ? v * scale : v;
  };

  // three or more of the usage, price and supply figures missing is not "a figure or two to confirm": the pages are incomplete
  const missingCore = requiredKeys(m).filter((k) => !k.endsWith('_cl') && (k === 'supply' || k.startsWith('rate_') || k.startsWith('use_')) && value(k) === null);
  if (missingCore.length >= 3) return incomplete();

  const days = value('days');
  const spanDays = days && days > 0 ? days : 91;
  // Scale a confirmed partial usage block only when no printed whole-period average can replace it.
  const partialUse = confirmedPartial && !useAverage;
  if (partialUse) scale = days! / covered;
  const checks: BillCheck[] = [];
  const ask = (key: FigureKey, v: number | null, note: string) => {
    const meta = FIGURE_META[key];
    checks.push({ key, label: meta.label, unit: meta.unit, value: v === null ? null : round2(v), note });
  };

  for (const key of requiredKeys(m)) {
    const f = byKey.get(key);
    const v = value(key);
    const meta = FIGURE_META[key];
    const bracket = key.split('_')[1] as TierBracket;
    if (key.startsWith('rate_') && stepped.has(bracket) && new Set(stepped.get(bracket)!.steps).size > 1) {
      ask(key, v, `Your bill has stepped prices (${stepped.get(bracket)!.steps.map(cents).join(' then ')}). We used the average across your usage.`);
      continue;
    }
    if (partialUse && key.startsWith('use_')) {
      ask(key, v, v !== null && scale > 1
        ? `Your pages show ${round2(v / scale)} kWh over ${covered} of ${spanDays} days. We scaled that up to the whole bill, so please check it, or add the page with the earlier charges.`
        : 'Your pages show the usage for only part of the bill. Check this against the whole bill, or add the missing page.');
      continue;
    }
    if (v === null) { ask(key, null, f?.note?.trim() || 'We couldn’t find this on your bill.'); continue; }
    if (v < 0) { ask(key, v, 'That came out negative, which can’t be right.'); continue; }
    if (v < meta.lo || v > meta.hi(spanDays)) {
      ask(key, v, f?.note?.trim() && !sure(key) ? f.note.trim() : v < meta.lo ? 'This is lower than a normal bill shows.' : 'This is higher than a normal bill shows.');
      continue;
    }
    if (!sure(key) && !(useAverage && key.startsWith('use_')) && !(key.startsWith('rate_') && stepped.has(bracket))) ask(key, v, f?.note?.trim() || 'The print was hard to read.');
  }

  const startDate = m.period_start && /^\d{4}-\d{2}-\d{2}$/.test(m.period_start) ? m.period_start : undefined;
  const tou = m.brackets.some((k) => k !== 'flat');
  const rates: Record<string, number> = {};
  const use: Record<string, number> = {};
  for (const k of BRACKETS) {
    const r = value(`rate_${k}` as FigureKey), u = value(`use_${k}` as FigureKey);
    if (m.brackets.includes(k)) {
      if (r !== null && r > 0) rates[k] = round2(r);
      if (u !== null && u >= 0) use[k] = round2(u);
    } else if (tou && k !== 'flat') {
      use[k] = 0; // a bracket this bill doesn't have must not keep the form's starting figure
    }
  }
  const exported = m.has_solar_export ? value('exported') : 0;
  const feedIn = m.has_solar_export ? value('feedIn') : null;
  const total = value('invoiceTotal');
  const supply = value('supply');
  // the controlled load: an object when the bill has one (a figure we couldn't find is left out), null when it has none, left alone when we couldn't tell
  const num = (v: number | null) => (v !== null && Number.isFinite(v) && v >= 0 ? round2(v) : undefined);
  const controlled = m.has_controlled_load === true
    ? { ...(num(value('use_cl')) !== undefined ? { kWh: num(value('use_cl'))! } : {}), ...(num(value('rate_cl')) !== undefined ? { rate: num(value('rate_cl'))! } : {}), ...(num(value('supply_cl')) !== undefined ? { supply: num(value('supply_cl'))! } : {}) }
    : m.has_controlled_load === false ? null : undefined;
  const fields: BillFields = {
    hasSolarExport: m.has_solar_export === true,
    ...(controlled !== undefined ? { controlled } : {}),
    ...(days !== null && days > 0 ? { days: Math.round(days) } : {}),
    ...(startDate ? { startDate } : {}),
    tariffMode: tou ? 'tou' : 'flat',
    brackets: m.brackets,
    ...(supply !== null && supply >= 0 ? { supply: round2(supply) } : {}),
    ...(feedIn !== null && feedIn >= 0 ? { feedIn: round2(feedIn) } : {}),
    feedInTier: m.has_two_stage_feed_in ? {
      ...(value('feedInFirstKwh') !== null ? { firstKwh: round2(value('feedInFirstKwh')!) } : {}),
      ...(value('feedInRate2') !== null ? { rate2: round2(value('feedInRate2')!) } : {}),
    } : null,
    ...(Object.keys(rates).length ? { rates } : {}),
    ...(Object.keys(use).length ? { use } : {}),
    ...(exported !== null && exported >= 0 ? { exported: round2(exported) } : {}),
    ...(total !== null && total > 0 ? { invoiceTotal: round2(total) } : {}),
  };
  return { fields, checks, notices };
}

/** Sets one confirmed figure in the fields. */
export function withFigure(f: BillFields, key: FigureKey, v: number): BillFields {
  if (key === 'use_cl' || key === 'rate_cl' || key === 'supply_cl') {
    return { ...f, controlled: { ...(f.controlled ?? {}), [key === 'use_cl' ? 'kWh' : key === 'rate_cl' ? 'rate' : 'supply']: v } };
  }
  if (key === 'days') return { ...f, days: Math.max(1, Math.round(v)) };
  if (key === 'supply' || key === 'feedIn' || key === 'exported' || key === 'invoiceTotal') return { ...f, [key]: v };
  if (key === 'feedInFirstKwh' || key === 'feedInRate2') {
    return { ...f, feedInTier: { ...(f.feedInTier ?? {}), [key === 'feedInFirstKwh' ? 'firstKwh' : 'rate2']: v } };
  }
  const [kind, bracket] = key.split('_') as ['rate' | 'use', BracketKey];
  const group = kind === 'rate' ? 'rates' : 'use';
  return { ...f, [group]: { ...(f[group] ?? {}), [bracket]: v } };
}
