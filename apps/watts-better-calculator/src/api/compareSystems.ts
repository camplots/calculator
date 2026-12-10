import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { evaluate } from '../server/optimise';
import type { Home, Option, Prices } from '../lib/types';
import type { Settings } from '../lib/sim';

const cfg = (s: Settings) => ({ newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase });

export default createEndpoint({
  description: 'Projects ten years of savings for the recommended system and the visitor’s tweaked one',
  inputSchema: z.object({ home: z.custom<Home>(), prices: z.custom<Prices>(), rec: z.custom<Settings>(), cur: z.custom<Settings>() }),
  outputSchema: z.object({ a: z.custom<Option>(), b: z.custom<Option>() }),
  execute: async ({ input }) => {
    const { home, prices, rec, cur } = input;
    const a = evaluate({ ...home, existingPv: rec.existingPv }, prices, cfg(rec), rec.tariff).o;
    const b = evaluate({ ...home, existingPv: cur.existingPv }, prices, cfg(cur), cur.tariff).o;
    return { a, b };
  },
});
