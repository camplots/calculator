import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { ZitePdf } from 'zitejs/pdf';
import { buildReport } from '../server/report';
import type { Bill, Calibration } from '../lib/bill';
import type { Settings } from '../lib/sim';
import type { Home, Prices } from '../lib/types';

export default createEndpoint({
  description: 'Builds the full solar and battery report, as a web page or a downloadable PDF',
  inputSchema: z.object({
    bill: z.custom<Bill>(), calib: z.custom<Calibration>(), home: z.custom<Home>(), prices: z.custom<Prices>(),
    rec: z.custom<Settings>(), cur: z.custom<Settings>(),
    chatUrl: z.string().optional(), portalUrl: z.string().optional(), hasPortal: z.boolean(),
    mode: z.enum(['pdf', 'web']),
  }),
  outputSchema: z.object({ url: z.string().optional(), html: z.string().optional() }),
  execute: async ({ input }) => {
    const { mode, hasPortal, ...p } = input;
    const html = buildReport({ ...p, progress: { portal: hasPortal } }, mode);
    if (mode === 'web') return { html };
    const { url } = await ZitePdf.renderHtml({ html, filename: 'watts-better-report.pdf' });
    return { url };
  },
});
