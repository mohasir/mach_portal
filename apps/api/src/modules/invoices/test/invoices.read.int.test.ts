import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { invoices, quoteCharges, tenantFeatures } from '../../../db/schema';
import { clearFeatureCache } from '../../../lib/features/cache';
import { settleBackgroundTasks } from '../../../lib/background';
import { addMemberWithGrants, createTestUser, resetDb, testDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { addApprovedQuotes, seedInvoicingTenant } from './invoices.setup';

const notFound = { code: 'NOT_FOUND' };

describe('reading invoices', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('derives the status from the payments of the quote and lets a void win', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const [quoteId] = await addApprovedQuotes(tenant, seed, 1);
    const api = callerFor(tenant, { id: tenant.userId });
    const { id } = await api.invoices.create({ quoteId: quoteId! });
    const statusOf = async () => (await api.invoices.getById({ id })).status;
    const pay = (amount: number) =>
      api.payments.register({
        quoteId: quoteId!,
        data: { paymentMethodId: seed.paymentMethodId, amount, paidAt: '2026-01-01' },
      });

    expect(await statusOf()).toBe('issued');
    await pay(200);
    expect(await statusOf()).toBe('partial');
    await pay(300);
    expect(await statusOf()).toBe('paid');
    expect((await api.invoices.getById({ id })).totalPaid).toBe(500);
    await api.invoices.void({ id, reason: 'x' });
    expect(await statusOf()).toBe('voided');
  });

  it('returns the frozen copy in the detail', async () => {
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
    const { id } = await api.invoices.create({
      quoteId: seed.quoteId,
      paymentMethodId: seed.paymentMethodId,
    });
    const detail = await api.invoices.getById({ id });
    expect(detail).toMatchObject({
      id,
      number: 'INV-000001',
      quoteId: seed.quoteId,
      quoteNumber: 'QUO-000001',
      clientName: 'Client tenant-a',
      total: 1000,
      totalPaid: 300,
      paymentStatus: 'partial',
      status: 'partial',
      paymentMethod: { name: 'Efectivo', type: 'cash' },
    });
    expect(detail.lines.map((l) => l.name)).toEqual(['Menu tenant-a']);
    expect(detail.charges.map((c) => [c.name, c.amount])).toEqual([['Service fee', 50]]);
  });

  it('exposes the stored pdf on the detail, and hides it once the invoice is voided', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const created = await api.invoices.create({ quoteId: seed.quoteId });
    const empty = await api.invoices.getById({ id: created.id });
    expect(empty.pdfUrl).toBeNull();
    expect(empty.pdfGeneratedAt).toBeNull();

    const generatedAt = new Date('2026-12-01T10:00:00Z');
    await testDb
      .update(invoices)
      .set({ pdfUrl: 'https://files.test/a.pdf', pdfKey: 'k/a.pdf', pdfGeneratedAt: generatedAt })
      .where(eq(invoices.id, created.id));
    const stored = await api.invoices.getById({ id: created.id });
    expect(stored.pdfUrl).toBe('https://files.test/a.pdf');
    expect(stored.pdfGeneratedAt).toEqual(generatedAt);
    expect(stored).not.toHaveProperty('pdfKey');

    await api.invoices.void({ id: created.id, reason: 'x' });
    const voided = await api.invoices.getById({ id: created.id });
    expect(voided.pdfUrl).toBeNull();
    expect(voided.pdfGeneratedAt).toBeNull();
  });

  it('filters, searches, sorts and paginates the list', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const extra = await addApprovedQuotes(tenant, seed, 2);
    const api = callerFor(tenant, { id: tenant.userId });
    const first = await api.invoices.create({ quoteId: seed.quoteId });
    const second = await api.invoices.create({ quoteId: extra[0]! });
    await api.invoices.create({ quoteId: extra[1]! });
    await api.invoices.void({ id: second.id, reason: 'x' });

    const all = await api.invoices.list({ sortBy: 'number', sortDir: 'asc' });
    expect(all.items.map((i) => i.number)).toEqual(['INV-000001', 'INV-000002', 'INV-000003']);
    expect(all.items.map((i) => i.status)).toEqual(['partial', 'voided', 'issued']);

    const voided = await api.invoices.list({ status: 'voided' });
    expect(voided.items.map((i) => i.id)).toEqual([second.id]);
    const partial = await api.invoices.list({ status: 'partial' });
    expect(partial.items.map((i) => i.id)).toEqual([first.id]);
    expect((await api.invoices.list({ search: 'INV-000003' })).items.map((i) => i.number)).toEqual([
      'INV-000003',
    ]);
    expect((await api.invoices.list({ dateFrom: '2999-01-01' })).items).toEqual([]);
    expect((await api.invoices.list({ clientIds: [crypto.randomUUID()] })).items).toEqual([]);

    const page = await api.invoices.list({
      page: 2,
      pageSize: 2,
      sortBy: 'number',
      sortDir: 'asc',
    });
    expect(page.items.map((i) => i.number)).toEqual(['INV-000003']);
    expect(page.pagination).toMatchObject({ total: 3, page: 2, pageSize: 2, totalPages: 2 });
  });

  it('shows the active invoice on the quote detail, only to who can read invoices', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    expect((await api.quotes.getById({ id: seed.quoteId })).activeInvoice).toBeNull();
    const created = await api.invoices.create({ quoteId: seed.quoteId });
    expect((await api.quotes.getById({ id: seed.quoteId })).activeInvoice).toEqual({
      id: created.id,
      number: 'INV-000001',
    });

    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [[RESOURCES.QUOTE, ACTIONS.READ, 'all']]);
    expect(
      (await callerFor(tenant, me).quotes.getById({ id: seed.quoteId })).activeInvoice,
    ).toBeNull();

    await api.invoices.void({ id: created.id, reason: 'x' });
    expect((await api.quotes.getById({ id: seed.quoteId })).activeInvoice).toBeNull();
  });

  it('keeps invoices readable when the invoicing module is switched off', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const { id } = await api.invoices.create({ quoteId: seed.quoteId });
    await testDb
      .update(tenantFeatures)
      .set({ enabled: false })
      .where(
        and(eq(tenantFeatures.tenantId, tenant.id), eq(tenantFeatures.featureKey, 'invoicing')),
      );
    clearFeatureCache(tenant.id);

    expect((await api.invoices.list({})).items).toHaveLength(1);
    expect((await api.invoices.getById({ id })).id).toBe(id);
    await expect(api.invoices.void({ id, reason: 'x' })).rejects.toMatchObject({
      cause: { code: 'FEATURE_NOT_ENABLED' },
    });
    expect((await testDb.select().from(invoices))[0]!.status).toBe('issued');
  });

  it('does not reach an invoice of another tenant or outside the own scope', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const { tenant: other, seed: otherSeed } = await seedInvoicingTenant('tenant-b');
    const foreign = await callerFor(other, { id: other.userId }).invoices.create({
      quoteId: otherSeed.quoteId,
    });
    const mine = await callerFor(tenant, { id: tenant.userId }).invoices.create({
      quoteId: seed.quoteId,
    });
    const api = callerFor(tenant, { id: tenant.userId }).invoices;
    await expect(api.getById({ id: foreign.id })).rejects.toMatchObject(notFound);
    expect((await api.list({})).items.map((i) => i.id)).toEqual([mine.id]);

    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [
      [RESOURCES.QUOTE, ACTIONS.READ, 'own'],
      [RESOURCES.INVOICE, ACTIONS.READ, 'own'],
    ]);
    const own = callerFor(tenant, me).invoices;
    await expect(own.getById({ id: mine.id })).rejects.toMatchObject(notFound);
    expect((await own.list({})).items).toEqual([]);
  });
});
