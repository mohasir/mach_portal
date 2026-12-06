import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QUOTE_STAGE } from '@repo/schemas';
import {
  clients,
  invoiceLines,
  invoices,
  paymentMethods,
  products,
  quoteCharges,
  quotes,
} from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { ErrorCodes } from '../../../lib/errors';
import { resetDb, testDb, ALL_TOGGLEABLE_FEATURES } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant, setStage } from './invoices.setup';

const invoiceRows = () => testDb.select().from(invoices);

describe('issuing an invoice', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('copies the client, lines, charges, totals and payment instructions', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    await testDb.insert(quoteCharges).values({
      tenantId: tenant.id,
      quoteId: seed.quoteId,
      name: 'Service fee',
      kind: 'fixed',
      value: 50,
      amount: 50,
    });
    const api = callerFor(tenant, { id: tenant.userId });

    const created = await api.invoices.create({
      quoteId: seed.quoteId,
      paymentMethodId: seed.paymentMethodId,
    });
    expect(created.number).toBe('INV-000001');

    const [invoice] = await invoiceRows();
    expect(invoice).toMatchObject({
      id: created.id,
      quoteId: seed.quoteId,
      seq: 1,
      status: 'issued',
      total: 1000,
      clientName: 'Client tenant-a',
      paymentMethodName: 'Efectivo',
      paymentMethodType: 'cash',
    });
    const lines = await testDb
      .select()
      .from(invoiceLines)
      .where(eq(invoiceLines.invoiceId, created.id));
    expect(lines.map((l) => [l.kind, l.name, l.quantity, l.amount]).sort()).toEqual([
      ['charge', 'Service fee', null, 50],
      ['line', 'Menu tenant-a', 10, 1000],
    ]);
  });

  it('stays unchanged when the client, the product or the method are edited afterwards', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const created = await api.invoices.create({
      quoteId: seed.quoteId,
      paymentMethodId: seed.paymentMethodId,
    });
    const before = {
      invoice: await invoiceRows(),
      lines: await testDb.select().from(invoiceLines),
    };

    await testDb.update(clients).set({ name: 'Renamed' }).where(eq(clients.id, seed.clientId));
    await testDb.update(products).set({ name: 'Renamed' }).where(eq(products.id, seed.productId));
    await testDb
      .update(paymentMethods)
      .set({ name: 'Renamed' })
      .where(eq(paymentMethods.id, seed.paymentMethodId));

    expect({
      invoice: await invoiceRows(),
      lines: await testDb.select().from(invoiceLines),
    }).toEqual(before);
    expect(created.id).toBe(before.invoice[0]!.id);
  });

  it('leaves the payment instructions empty when no method is given', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    await callerFor(tenant, { id: tenant.userId }).invoices.create({ quoteId: seed.quoteId });
    expect((await invoiceRows())[0]).toMatchObject({
      paymentMethodName: null,
      paymentMethodType: null,
    });
  });

  it.each([
    ['pending', { stageId: QUOTE_STAGE.PENDING }],
    ['sent', { stageId: QUOTE_STAGE.QUOTED }],
    ['cancelled', { stageId: QUOTE_STAGE.CANCELLED }],
    ['archived', { archivedAt: new Date() }],
  ])('rejects a %s quote without writing anything', async (_label, patch) => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    await testDb.update(quotes).set(patch).where(eq(quotes.id, seed.quoteId));
    await expect(
      callerFor(tenant, { id: tenant.userId }).invoices.create({ quoteId: seed.quoteId }),
    ).rejects.toMatchObject({ cause: { code: ErrorCodes.invoice.QUOTE_NOT_APPROVED } });
    expect(await invoiceRows()).toEqual([]);
  });

  it('rejects a second active invoice for the same quote', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    await api.invoices.create({ quoteId: seed.quoteId });
    await expect(api.invoices.create({ quoteId: seed.quoteId })).rejects.toMatchObject({
      cause: { code: ErrorCodes.invoice.ALREADY_INVOICED },
    });
    expect(await invoiceRows()).toHaveLength(1);
  });

  it('rejects an inactive method and a method of another tenant', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const { seed: other } = await seedInvoicingTenant('tenant-b');
    const api = callerFor(tenant, { id: tenant.userId });
    await testDb
      .update(paymentMethods)
      .set({ isActive: false })
      .where(eq(paymentMethods.id, seed.paymentMethodId));
    await expect(
      api.invoices.create({ quoteId: seed.quoteId, paymentMethodId: seed.paymentMethodId }),
    ).rejects.toMatchObject({ cause: { code: ErrorCodes.paymentMethod.INACTIVE } });
    await expect(
      api.invoices.create({ quoteId: seed.quoteId, paymentMethodId: other.paymentMethodId }),
    ).rejects.toMatchObject({ cause: { code: ErrorCodes.paymentMethod.NOT_FOUND } });
    expect(await invoiceRows()).toEqual([]);
  });

  it('is rejected when the invoicing module is off', async () => {
    const { tenant, seed } = await seedInvoicingTenant(
      'tenant-a',
      ALL_TOGGLEABLE_FEATURES.filter((f) => f !== 'invoicing'),
    );
    await expect(
      callerFor(tenant, { id: tenant.userId }).invoices.create({ quoteId: seed.quoteId }),
    ).rejects.toMatchObject({ cause: { code: ErrorCodes.feature.NOT_ENABLED } });
  });

  it('copies the tax document only when the client tax data add-on is on', async () => {
    for (const [slug, features, expected] of [
      ['with', ALL_TOGGLEABLE_FEATURES, '123'],
      ['without', ALL_TOGGLEABLE_FEATURES.filter((f) => f !== 'clientTaxData'), null],
    ] as const) {
      const { tenant, seed } = await seedInvoicingTenant(slug, features);
      await testDb
        .update(clients)
        .set({ documentType: 'national_id', documentNumber: '123' })
        .where(eq(clients.id, seed.clientId));
      await setStage(seed.quoteId, QUOTE_STAGE.CONFIRMED);
      const created = await callerFor(tenant, { id: tenant.userId }).invoices.create({
        quoteId: seed.quoteId,
      });
      const [row] = await testDb.select().from(invoices).where(eq(invoices.id, created.id));
      expect(row!.documentNumber, slug).toBe(expected);
    }
  });
});
