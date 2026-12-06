import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QUOTE_STAGE } from '@repo/schemas';
import { invoices, quotes } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { ErrorCodes } from '../../../lib/errors';
import { resetDb, testDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant } from './invoices.setup';

describe('voiding an invoice and cancelling its quote', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('records who, when and why, and frees the quote for a new invoice with the next number', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const first = await api.invoices.create({ quoteId: seed.quoteId });

    await api.invoices.void({ id: first.id, reason: 'Wrong client' });
    const [voided] = await testDb.select().from(invoices).where(eq(invoices.id, first.id));
    expect(voided).toMatchObject({
      status: 'voided',
      voidReason: 'Wrong client',
      voidedById: tenant.userId,
    });
    expect(voided!.voidedAt).not.toBeNull();

    const second = await api.invoices.create({ quoteId: seed.quoteId });
    expect(second.number).toBe('INV-000002');
  });

  it('rejects voiding twice and an unknown id', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const created = await api.invoices.create({ quoteId: seed.quoteId });
    await api.invoices.void({ id: created.id, reason: 'x' });
    await expect(api.invoices.void({ id: created.id, reason: 'x' })).rejects.toMatchObject({
      cause: { code: ErrorCodes.invoice.ALREADY_VOIDED },
    });
    await expect(
      api.invoices.void({ id: '7b8f3c9e-52a4-4d1c-9a62-0f6a1d3e4b5c', reason: 'x' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses to cancel a quote with an active invoice, by cancel and by stage change', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const created = await api.invoices.create({ quoteId: seed.quoteId });
    const stage = async () =>
      (await testDb.select().from(quotes).where(eq(quotes.id, seed.quoteId)))[0]!.stageId;

    await expect(api.quotes.cancel({ id: seed.quoteId })).rejects.toMatchObject({
      cause: { code: ErrorCodes.quote.HAS_ACTIVE_INVOICE },
    });
    await expect(
      api.quotes.updateStage({ id: seed.quoteId, stageId: QUOTE_STAGE.CANCELLED }),
    ).rejects.toMatchObject({ cause: { code: ErrorCodes.quote.HAS_ACTIVE_INVOICE } });
    expect(await stage()).toBe(QUOTE_STAGE.CONFIRMED);

    await api.invoices.void({ id: created.id, reason: 'x' });
    await api.quotes.cancel({ id: seed.quoteId });
    expect(await stage()).toBe(QUOTE_STAGE.CANCELLED);
  });
});
