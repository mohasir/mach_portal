import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settleBackgroundTasks } from '../../../lib/background';
import { ErrorCodes } from '../../../lib/errors';
import { resetDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { addApprovedQuotes, seedInvoicingTenant } from './invoices.setup';

describe('archiving an invoiced quote', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('is refused while the invoice is active and allowed once it is voided', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const [quoteId] = await addApprovedQuotes(tenant, seed, 1);
    const api = callerFor(tenant, { id: tenant.userId });
    const invoice = await api.invoices.create({ quoteId: quoteId! });

    expect(await api.quotes.canArchive({ id: quoteId! })).toEqual({ canArchive: false });
    await expect(api.quotes.archive({ id: quoteId! })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      cause: { code: ErrorCodes.quote.HAS_ACTIVE_INVOICE },
    });

    await api.invoices.void({ id: invoice.id, reason: 'mistake' });
    await expect(api.quotes.archive({ id: quoteId! })).resolves.toBeTruthy();
  });
});
