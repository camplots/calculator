import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { timerValue } from '../server/optimise';
import type { Config, Home, Prices } from '../lib/types';
import type { Tariff } from '../lib/sim';

export default createEndpoint({
  description: 'Works out what moving the hot water controlled load to a daytime timer is worth a year',
  inputSchema: z.object({ home: z.custom<Home>(), prices: z.custom<Prices>(), system: z.custom<Config>(), tariff: z.custom<Tariff>() }),
  outputSchema: z.object({ yearly: z.number() }),
  execute: async ({ input }) => ({ yearly: timerValue(input.home, input.prices, input.system, input.tariff).yearly }),
});
