import { and, eq, ne } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QUOTE_STAGE } from '@repo/schemas';
import { invoices, quotes } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { ErrorCodes } from '../../../lib/errors';
import { resetDb, testDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { InvoicesRepository } from '../invoices.repository';
import { addApprovedQuotes, seedInvoicingTenant } from './invoices.setup';

describe('invoice numbers and emissions under concurrency', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('leaves one active invoice when the same quote is invoiced twice at once', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const results = await Promise.allSettled([
      api.invoices.create({ quoteId: seed.quoteId }),
      api.invoices.create({ quoteId: seed.quoteId }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ cause: { code: ErrorCodes.invoice.ALREADY_INVOICED } });
    expect(await testDb.select().from(invoices)).toHaveLength(1);
  });

  it('hands out consecutive numbers to simultaneous emissions on different quotes', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const extra = await addApprovedQuotes(tenant, seed, 4);
    const api = callerFor(tenant, { id: tenant.userId });
    await Promise.all([seed.quoteId, ...extra].map((quoteId) => api.invoices.create({ quoteId })));
    const numbers = (await testDb.select().from(invoices)).map((i) => i.number).sort();
    expect(numbers).toEqual(['INV-000001', 'INV-000002', 'INV-000003', 'INV-000004', 'INV-000005']);
  });

  it('gives the number back when the emitting transaction rolls back', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    await expect(
      testDb.transaction(async (tx) => {
        await new InvoicesRepository(tx, tenant.id).emit(seed.quoteId, {
          userId: tenant.userId,
          includeDocument: false,
        });
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(await testDb.select().from(invoices)).toEqual([]);

    const created = await callerFor(tenant, { id: tenant.userId }).invoices.create({
      quoteId: seed.quoteId,
    });
    expect(created.number).toBe('INV-000001');
  });

  it('never ends with a cancelled quote that still has an active invoice', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const ids = [seed.quoteId, ...(await addApprovedQuotes(tenant, seed, 3))];
    const api = callerFor(tenant, { id: tenant.userId });
    await Promise.allSettled(
      ids.flatMap((id) => [api.invoices.create({ quoteId: id }), api.quotes.cancel({ id })]),
    );
    for (const id of ids) {
      const [quote] = await testDb.select().from(quotes).where(eq(quotes.id, id));
      const active = await testDb
        .select()
        .from(invoices)
        .where(and(eq(invoices.quoteId, id), ne(invoices.status, 'voided')));
      const cancelled = quote!.stageId === QUOTE_STAGE.CANCELLED;
      expect(cancelled && active.length > 0, id).toBe(false);
    }
  });
});
