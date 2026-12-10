import { createEndpoint } from 'zitejs/backend';
import { bookChatCore, bookInputSchema, bookOutputSchema } from '../server/chatBooking';

export default createEndpoint({
  description: 'Books the 15-minute chat in the Watts Better CRM for a visitor whose email has been verified, against their own Portal, and returns the link to open it',
  inputSchema: bookInputSchema,
  outputSchema: bookOutputSchema,
  execute: async ({ input }) => bookChatCore(input),
});
