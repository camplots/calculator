import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { DEFAULT_PRICES, optimise } from '../server/optimise';
import { previewTariff, upliftOf } from '../server/plans';
import type { Home, Uplift } from '../lib/types';

export default createEndpoint({
  description: 'Works out how much better results could be on a battery-friendly electricity plan',
  inputSchema: z.object({ home: z.custom<Home>(), threePhase: z.boolean() }),
  outputSchema: z.object({ uplift: z.custom<Uplift>() }),
  execute: async ({ input }) => {
    const { home, threePhase } = input;
    const a = optimise(home, DEFAULT_PRICES, false, threePhase);
    const b = optimise({ ...home, tariff: previewTariff(home.tariff) }, DEFAULT_PRICES, true, threePhase);
    return { uplift: upliftOf(a, b, DEFAULT_PRICES.escalation) };
  },
});
