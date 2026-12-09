import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CreateAndInvoiceInput } from '@repo/schemas';
import { invoiceLines, products, quoteLines } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { resetDb, testDb } from '../../../test/db';
import { DATE, seedQuoteStages, TIME } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant } from './invoices.setup';

describe('invoices keep the period of a recurring line', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('copies the period of the quote line and returns it in the detail', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    await testDb
      .update(quoteLines)
      .set({ periodType: 'month', periodStart: '2027-03-01' })
      .where(eq(quoteLines.quoteId, seed.quoteId));
    const api = callerFor(tenant, { id: tenant.userId });

    const created = await api.invoices.create({
      quoteId: seed.quoteId,
      paymentMethodId: seed.paymentMethodId,
    });

    const rows = await testDb
      .select()
      .from(invoiceLines)
      .where(eq(invoiceLines.invoiceId, created.id));
    expect(rows.filter((r) => r.kind === 'line')).toMatchObject([
      { periodType: 'month', periodStart: '2027-03-01' },
    ]);
    const detail = await api.invoices.getById({ id: created.id });
    expect(detail.lines).toMatchObject([{ periodType: 'month', periodStart: '2027-03-01' }]);
  });

  it('carries the period of a new quote through create and invoice', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    await testDb
      .update(products)
      .set({ billingPeriod: 'month' })
      .where(eq(products.id, seed.productId));
    const api = callerFor(tenant, { id: tenant.userId });
    const input: CreateAndInvoiceInput = {
      data: {
        clientId: seed.clientId,
        eventTypeId: seed.eventTypeId,
        eventDate: DATE,
        eventTime: TIME,
        isDraft: false,
        selectOptionsAtQuote: false,
        lines: [
          {
            productId: seed.productId,
            quantity: 1,
            subtotal: 1000,
            periodStart: '2027-03-01',
            selections: [],
          },
        ],
      },
      paymentMethodId: seed.paymentMethodId,
      collect: false,
    };

    const result = await api.invoices.createAndInvoice(input);

    const detail = await api.invoices.getById({ id: result.invoiceId });
    expect(detail.lines).toMatchObject([{ periodType: 'month', periodStart: '2027-03-01' }]);
  });
});
