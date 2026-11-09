import { createEndpoint } from 'zitejs/backend';
import { createLeadCore, leadInputSchema, leadOutputSchema } from '../server/lead';

export default createEndpoint({
  description: 'Saves the visitor’s details, energy profile and full report to their Watts Better Portal and returns the Portal link',
  inputSchema: leadInputSchema,
  outputSchema: leadOutputSchema,
  execute: async ({ input }) => createLeadCore(input),
});
