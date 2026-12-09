import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { QUOTE_STAGE, type CreateAndInvoiceInput } from '@repo/schemas';
import {
  appSettings,
  documentSequences,
  events,
  invoices,
  paymentMethods,
  quotePayments,
  quotes,
} from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { PaymentsService } from '../../payments/payments.service';
import {
  ALL_TOGGLEABLE_FEATURES,
  addMemberWithGrants,
  createTestUser,
  resetDb,
  testDb,
} from '../../../test/db';
import { seedQuoteStages, DATE, TIME } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant } from './invoices.setup';

type Settlement = 'never' | 'ask' | 'always';

async function setup(settlement: Settlement = 'ask', features = ALL_TOGGLEABLE_FEATURES) {
  const ctx = await seedInvoicingTenant('tenant-a', features);
  await testDb
    .update(appSettings)
    .set({ invoiceSettlement: settlement })
    .where(eq(appSettings.tenantId, ctx.tenant.id));
  // Rows the fixture already holds, so each test counts only what the call writes.
  const before = {
    quotes: (await testDb.select().from(quotes)).length,
    events: (await testDb.select().from(events)).length,
    payments: (await testDb.select().from(quotePayments)).length,
  };
  return { ...ctx, before };
}

const input = (
  seed: { clientId: string; productId: string; paymentMethodId: string; eventTypeId: string },
  collect: boolean,
  paymentMethodId = seed.paymentMethodId,
): CreateAndInvoiceInput => ({
  data: {
    clientId: seed.clientId,
    eventTypeId: seed.eventTypeId,
    eventDate: DATE,
    eventTime: TIME,
    isDraft: false,
    selectOptionsAtQuote: false,
    lines: [{ productId: seed.productId, quantity: 10, subtotal: 1000, selections: [] }],
  },
  paymentMethodId,
  collect,
});

const counts = async () => ({
  quotes: (await testDb.select().from(quotes)).length,
  events: (await testDb.select().from(events)).length,
  invoices: (await testDb.select().from(invoices)).length,
  payments: (await testDb.select().from(quotePayments)).length,
});

describe('creating and invoicing in one step', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await settleBackgroundTasks();
  });

  it('ask without collecting: approved quote, event and invoice, no payment', async () => {
    const { tenant, seed, before } = await setup('ask');
    const api = callerFor(tenant, { id: tenant.userId });

    const result = await api.invoices.createAndInvoice(input(seed, false));

    expect(result.number).toBe('INV-000001');
    const [quote] = await testDb.select().from(quotes).where(eq(quotes.id, result.quoteId));
    expect(quote).toMatchObject({ stageId: QUOTE_STAGE.CONFIRMED, total: 1000 });
    expect(await counts()).toEqual({
      quotes: before.quotes + 1,
      events: before.events + 1,
      invoices: 1,
      payments: before.payments,
    });
    const detail = await api.invoices.getById({ id: result.invoiceId });
    expect(detail).toMatchObject({
      status: 'issued',
      paymentMethod: { type: 'cash' },
    });
  });

  it('ask collecting: registers one payment for the total and the invoice reads paid', async () => {
    const { tenant, seed, before } = await setup('ask');
    const api = callerFor(tenant, { id: tenant.userId });

    const result = await api.invoices.createAndInvoice(input(seed, true));

    const payments = await testDb
      .select()
      .from(quotePayments)
      .where(eq(quotePayments.quoteId, result.quoteId));
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ amount: 1000, paymentMethodId: seed.paymentMethodId });
    expect((await counts()).payments).toBe(before.payments + 1);
    expect(await api.invoices.getById({ id: result.invoiceId })).toMatchObject({ status: 'paid' });
  });

  it('dates the automatic payment with the day the client sends', async () => {
    const { tenant, seed } = await setup('always');
    const api = callerFor(tenant, { id: tenant.userId });

    const result = await api.invoices.createAndInvoice({
      ...input(seed, false),
      paidAt: '2020-01-15',
    });

    const [payment] = await testDb
      .select()
      .from(quotePayments)
      .where(eq(quotePayments.quoteId, result.quoteId));
    expect(payment?.paidAt).toBe('2020-01-15');
  });

  it('never ignores collect: true', async () => {
    const { tenant, seed, before } = await setup('never');
    const api = callerFor(tenant, { id: tenant.userId });

    await api.invoices.createAndInvoice(input(seed, true));

    expect((await counts()).payments).toBe(before.payments);
  });

  it('always charges even with collect: false', async () => {
    const { tenant, seed, before } = await setup('always');
    const api = callerFor(tenant, { id: tenant.userId });

    const result = await api.invoices.createAndInvoice(input(seed, false));

    expect((await counts()).payments).toBe(before.payments + 1);
    expect(await api.invoices.getById({ id: result.invoiceId })).toMatchObject({ status: 'paid' });
  });

  it('creates no event when the events module is off', async () => {
    const features = ALL_TOGGLEABLE_FEATURES.filter((f) => f !== 'events');
    const { tenant, seed, before } = await setup('ask', features);
    const api = callerFor(tenant, { id: tenant.userId });

    await api.invoices.createAndInvoice(input(seed, false));

    const now = await counts();
    expect(now.events).toBe(before.events);
    expect(now.invoices).toBe(1);
  });

  it('rolls everything back for an inactive method', async () => {
    const { tenant, seed, before } = await setup('ask');
    await testDb
      .update(paymentMethods)
      .set({ isActive: false })
      .where(eq(paymentMethods.id, seed.paymentMethodId));
    const api = callerFor(tenant, { id: tenant.userId });

    await expect(api.invoices.createAndInvoice(input(seed, false))).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });

    expect(await counts()).toEqual({
      quotes: before.quotes,
      events: before.events,
      invoices: 0,
      payments: before.payments,
    });
  });

  it('rejects a method of another tenant without writing anything', async () => {
    const { tenant, seed } = await setup('ask');
    const api = callerFor(tenant, { id: tenant.userId });
    const other = await seedInvoicingTenant('tenant-b');
    const beforeOwn = (await testDb.select().from(quotes).where(eq(quotes.tenantId, tenant.id)))
      .length;

    await expect(
      api.invoices.createAndInvoice(input(seed, false, other.seed.paymentMethodId)),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect((await counts()).invoices).toBe(0);
    const mine = await testDb.select().from(quotes).where(eq(quotes.tenantId, tenant.id));
    expect(mine).toHaveLength(beforeOwn);
  });

  it('a failure while registering the payment rolls back everything, number included', async () => {
    const { tenant, seed, before } = await setup('always');
    vi.spyOn(PaymentsService.prototype, 'register').mockRejectedValueOnce(new Error('boom'));
    const api = callerFor(tenant, { id: tenant.userId });

    await expect(api.invoices.createAndInvoice(input(seed, true))).rejects.toThrow();

    expect(await counts()).toEqual({
      quotes: before.quotes,
      events: before.events,
      invoices: 0,
      payments: before.payments,
    });
    expect(await testDb.select().from(documentSequences)).toEqual([]);
    const retry = await api.invoices.createAndInvoice(input(seed, false));
    expect(retry.number).toBe('INV-000001');
  });

  it('forbids collecting without payment.create and writes nothing', async () => {
    const { tenant, seed, before } = await setup('ask');
    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [
      [RESOURCES.QUOTE, ACTIONS.CREATE, 'all'],
      [RESOURCES.QUOTE, ACTIONS.UPDATE, 'all'],
      [RESOURCES.QUOTE, ACTIONS.READ, 'all'],
      [RESOURCES.INVOICE, ACTIONS.CREATE, 'all'],
    ]);
    const api = callerFor(tenant, me).invoices;

    await expect(api.createAndInvoice(input(seed, true))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(await counts()).toEqual({
      quotes: before.quotes,
      events: before.events,
      invoices: 0,
      payments: before.payments,
    });

    await expect(api.createAndInvoice(input(seed, false))).resolves.toMatchObject({
      number: 'INV-000001',
    });
  });

  it('graduates a saved draft and invoices it without creating another quote', async () => {
    const { tenant, seed } = await setup('ask');
    const api = callerFor(tenant, { id: tenant.userId });
    const draft = await api.quotes.create({ ...input(seed, false).data, isDraft: true });
    const before = await counts();

    const result = await api.invoices.createAndInvoice({
      ...input(seed, false),
      quoteId: draft.id,
    });

    expect(result.quoteId).toBe(draft.id);
    const [quote] = await testDb.select().from(quotes).where(eq(quotes.id, draft.id));
    expect(quote).toMatchObject({
      isDraft: false,
      stageId: QUOTE_STAGE.CONFIRMED,
      total: 1000,
    });
    expect(await counts()).toEqual({ ...before, invoices: 1, events: before.events + 1 });
  });

  it('rejects a quote that is no longer editable and writes nothing', async () => {
    const { tenant, seed } = await setup('ask');
    const api = callerFor(tenant, { id: tenant.userId });
    const done = await api.invoices.createAndInvoice(input(seed, false));
    const before = await counts();

    await expect(
      api.invoices.createAndInvoice({ ...input(seed, false), quoteId: done.quoteId }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    expect(await counts()).toEqual(before);
  });

  it('rejects the draft of another tenant', async () => {
    const { tenant, seed } = await setup('ask');
    const other = await seedInvoicingTenant('tenant-b');
    const foreign = await callerFor(other.tenant, { id: other.tenant.userId }).quotes.create({
      ...input(other.seed, false).data,
      isDraft: true,
    });
    const api = callerFor(tenant, { id: tenant.userId });
    const before = await counts();

    await expect(
      api.invoices.createAndInvoice({ ...input(seed, false), quoteId: foreign.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(await counts()).toEqual(before);
  });

  it('an own-scope user creates and invoices only the quote they just made', async () => {
    const { tenant, seed } = await setup('always');
    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [
      [RESOURCES.QUOTE, ACTIONS.CREATE, 'all'],
      [RESOURCES.QUOTE, ACTIONS.UPDATE, 'own'],
      [RESOURCES.QUOTE, ACTIONS.READ, 'own'],
      [RESOURCES.INVOICE, ACTIONS.CREATE, 'own'],
      [RESOURCES.INVOICE, ACTIONS.READ, 'own'],
      [RESOURCES.PAYMENT, ACTIONS.CREATE, 'own'],
    ]);
    const api = callerFor(tenant, me).invoices;

    const result = await api.createAndInvoice(input(seed, false));

    const [quote] = await testDb.select().from(quotes).where(eq(quotes.id, result.quoteId));
    expect(quote).toMatchObject({ createdById: me.id, stageId: QUOTE_STAGE.CONFIRMED });
    expect(await api.getById({ id: result.invoiceId })).toMatchObject({ status: 'paid' });
  });
});
