import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import OpenAI from 'openai';

export default createEndpoint({
  description: 'Uses GPT-4o Vision to extract tariff and consumption data from an electricity bill image or PDF',
  inputSchema: z.object({
    fileUrl: z.string(),
  }),
  outputSchema: z.object({
    name: z.string(),
    address: z.string(),
    tariffType: z.enum(['tou', 'flat']),
    peakRate: z.number(),
    shoulderRate: z.number(),
    offPeakRate: z.number(),
    flatRate: z.number(),
    dailySupplyCharge: z.number(),
    feedInTariff: z.number(),
    peakStartHour: z.number(),
    peakEndHour: z.number(),
    shoulderStartHour: z.number(),
    shoulderEndHour: z.number(),
    isCappedPlan: z.boolean(),
    dailyGridImport: z.number(),
    peakPercent: z.number(),
    shoulderPercent: z.number(),
    dayTimePercent: z.number(),
    hasSolar: z.boolean(),
    dailySolarExport: z.number(),
    confidence: z.string(),
    notes: z.string(),
  }),
  execute: async ({ input }) => {
    const client = new OpenAI({ apiKey: process.env.ZITE_OPENAI_ACCESS_TOKEN });

    const systemPrompt = `You are an expert at reading Australian electricity bills.
Extract all tariff and consumption data accurately from the bill image.
Convert all monetary rates to decimal $/kWh or $/day format (e.g. 44.12 cents = 0.4412).
For TOU hours, use 24-hour integers (e.g. 16 for 4:00 PM).
If any value cannot be determined from the bill, use sensible Australian defaults.
Respond ONLY with a valid JSON object — no markdown, no explanation.`;

    const extractionPrompt = `Extract data from this Australian electricity bill and return a JSON object with EXACTLY these fields:

{
  "name": "customer full name (string, empty if not found)",
  "address": "supply address (string, empty if not found)",
  "tariffType": "tou if bill shows separate peak/shoulder/offpeak rates, otherwise flat",
  "peakRate": "peak usage rate $/kWh decimal (e.g. 0.44, default 0.44)",
  "shoulderRate": "shoulder usage rate $/kWh decimal (e.g. 0.29, default 0.29 or same as offpeak if no shoulder)",
  "offPeakRate": "off-peak usage rate $/kWh decimal (e.g. 0.22, default 0.22)",
  "flatRate": "flat usage rate $/kWh decimal for flat plans (0 if TOU plan, default 0.30)",
  "dailySupplyCharge": "daily supply/service/network charge in $/day (e.g. 1.31)",
  "feedInTariff": "solar feed-in tariff or export credit $/kWh (0 if not shown)",
  "peakStartHour": "peak period start hour 0-23 (default 16)",
  "peakEndHour": "peak period end hour 0-23 (default 21)",
  "shoulderStartHour": "shoulder period start hour 0-23 (default 7)",
  "shoulderEndHour": "shoulder period end hour 0-23 (default 16)",
  "isCappedPlan": "true if bill shows CL1, CL2, Tariff 31, Tariff 33, or Controlled Load",
  "dailyGridImport": "average daily kWh imported from grid (total kWh / billing days, default 20)",
  "peakPercent": "estimated % of daily usage in peak hours (default 40)",
  "shoulderPercent": "estimated % of daily usage in shoulder hours (default 35)",
  "dayTimePercent": "estimated % of usage between 8am-4pm (default 40)",
  "hasSolar": "true if bill shows solar export credits or feed-in",
  "dailySolarExport": "average daily kWh exported to grid (0 if no solar)",
  "confidence": "high, medium, or low",
  "notes": "brief note on assumptions or anything unusual (string)"
}`;

    const completion = await client.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: extractionPrompt },
            { type: 'image_url', image_url: { url: input.fileUrl, detail: 'high' } },
          ],
        },
      ],
      response_format: { type: 'json_object' },
      max_tokens: 1200,
    });

    const raw = completion.choices[0].message.content || '{}';
    const p = JSON.parse(raw);

    return {
      name: String(p.name || ''),
      address: String(p.address || ''),
      tariffType: (p.tariffType === 'flat' ? 'flat' : 'tou') as 'flat' | 'tou',
      peakRate: Number(p.peakRate) || 0.44,
      shoulderRate: Number(p.shoulderRate) || 0.29,
      offPeakRate: Number(p.offPeakRate) || 0.22,
      flatRate: Number(p.flatRate) || 0.30,
      dailySupplyCharge: Number(p.dailySupplyCharge) || 1.31,
      feedInTariff: Number(p.feedInTariff) || 0,
      peakStartHour: Math.round(Number(p.peakStartHour)) || 16,
      peakEndHour: Math.round(Number(p.peakEndHour)) || 21,
      shoulderStartHour: Math.round(Number(p.shoulderStartHour)) || 7,
      shoulderEndHour: Math.round(Number(p.shoulderEndHour)) || 16,
      isCappedPlan: Boolean(p.isCappedPlan),
      dailyGridImport: Number(p.dailyGridImport) || 20,
      peakPercent: Number(p.peakPercent) || 40,
      shoulderPercent: Number(p.shoulderPercent) || 35,
      dayTimePercent: Number(p.dayTimePercent) || 40,
      hasSolar: Boolean(p.hasSolar),
      dailySolarExport: Number(p.dailySolarExport) || 0,
      confidence: String(p.confidence || 'medium'),
      notes: String(p.notes || ''),
    };
  },
});
