import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { Bill, Calibration, billErrors } from '../lib/bill';
import { calibrate } from '../server/calibrate';

export default createEndpoint({
  description: 'Replicates a typical daily energy profile from the figures on an electricity bill',
  inputSchema: z.object({ bill: z.custom<Bill>() }),
  outputSchema: z.object({ calib: z.custom<Calibration>() }),
  execute: async ({ input }) => {
    const errors = billErrors(input.bill);
    if (errors.length) throw new ZiteError({ code: 'BAD_REQUEST', message: errors[0], userFacingMessage: errors[0] });
    return { calib: calibrate(input.bill) };
  },
});
