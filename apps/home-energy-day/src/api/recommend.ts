import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { DEFAULT_PRICES, optimise, timerValue } from '../server/optimise';
import type { Home, Prices, Recommendation } from '../lib/types';

export default createEndpoint({
  description: 'Finds the recommended solar and battery systems for a home on its current plan',
  inputSchema: z.object({ home: z.custom<Home>(), threePhase: z.boolean() }),
  outputSchema: z.object({ result: z.custom<Recommendation>(), prices: z.custom<Prices>(), timerWorth: z.number().nullable() }),
  execute: async ({ input }) => {
    const prices = DEFAULT_PRICES;
    const result = optimise(input.home, prices, false, input.threePhase);
    const timerWorth = input.home.tariff.controlled ? timerValue(input.home, prices, result.best, input.home.tariff).yearly : null;
    return { result, prices, timerWorth };
  },
});
