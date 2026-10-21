import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { ZitePdf } from 'zitejs/pdf';

export default createEndpoint({
  description: 'Renders the full solar and battery report as a downloadable PDF',
  inputSchema: z.object({ html: z.string() }),
  outputSchema: z.object({ url: z.string() }),
  execute: async ({ input }) => {
    if (input.html.length > 400_000 || !input.html.startsWith('<!doctype html>')) {
      throw new ZiteError({ code: 'INTERNAL_ERROR', message: 'Invalid report HTML', userFacingMessage: 'The report could not be generated.' });
    }
    const { url } = await ZitePdf.renderHtml({ html: input.html, filename: 'watts-better-report.pdf' });
    return { url };
  },
});
