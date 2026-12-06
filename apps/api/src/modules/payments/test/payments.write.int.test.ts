import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { QUOTE_STAGE, type QuoteStageId } from '@repo/schemas';
import { eventHistory, quotePayments, quotes } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { ErrorCodes } from '../../../lib/errors';
import {
  addMember,
  addMemberWithGrants,
  createTestTenant,
  createTestUser,
  resetDb,
  testDb,
  ALL_TOGGLEABLE_FEATURES,
  type TestTenant,
} from '../../../test/db';
import { seedEventsTenant, seedQuoteStages, type EventsSeed } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';

const storage = vi.hoisted(() => ({
  upload: vi.fn(async ({ key }: { key: string }) => ({ url: `http://r2/${key}` })),
  delete: vi.fn(async () => undefined),
}));
vi.mock('../../../lib/storage', () => ({ getStorageProvider: () => storage }));

async function seedTenant(slug: string, features = ALL_TOGGLEABLE_FEATURES) {
  const tenant = await createTestTenant(slug, slug, { features });
  const owner = await createTestUser();
  await addMember(owner.id, tenant.id, 'superadmin');
  const full: TestTenant = { ...tenant, userId: owner.id };
  return { tenant: full, seed: await seedEventsTenant(full, slug) };
}

const quoteRow = async (id: string) =>
  (await testDb.select().from(quotes).where(eq(quotes.id, id)))[0]!;
const paymentsOf = (quoteId: string) =>
  testDb.select().from(quotePayments).where(eq(quotePayments.quoteId, quoteId));
const historyTypes = async (eventId: string) =>
  (
    await testDb
      .select({ type: eventHistory.type })
      .from(eventHistory)
      .where(eq(eventHistory.eventId, eventId))
  ).map((h) => h.type);
const setStage = (quoteId: string, stageId: QuoteStageId) =>
  testDb.update(quotes).set({ stageId }).where(eq(quotes.id, quoteId));

const data = (paymentMethodId: string, amount: number) => ({
  paymentMethodId,
  amount,
  paidAt: '2026-01-01',
});

describe('payments on the quote', () => {
  let a: TestTenant;
  let sa: EventsSeed;
  let sb: EventsSeed;

  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
    ({ tenant: a, seed: sa } = await seedTenant('tenant-a'));
    ({ seed: sb } = await seedTenant('tenant-b'));
  });
  // Editing a quote regenerates its PDF in the background, which would race the next reset.
  afterEach(() => settleBackgroundTasks());

  const caller = () => callerFor(a, { id: a.userId });
  const register = (quoteId: string, amount: number, method = sa.paymentMethodId) =>
    caller().payments.register({ quoteId, data: data(method, amount) });

  describe('without the events module', () => {
    it('registers, lists and removes on a confirmed quote that has no event', async () => {
      const { tenant, seed } = await seedTenant(
        'tenant-c',
        ALL_TOGGLEABLE_FEATURES.filter((f) => f !== 'events'),
      );
      await testDb
        .update(quotes)
        .set({ stageId: QUOTE_STAGE.CONFIRMED, total: 800, depositAmount: 200 })
        .where(eq(quotes.id, seed.freeQuoteId));
      const api = callerFor(tenant, { id: tenant.userId });

      await api.payments.register({
        quoteId: seed.freeQuoteId,
        data: data(seed.paymentMethodId, 300),
      });
      expect(await quoteRow(seed.freeQuoteId)).toMatchObject({
        depositPaid: true,
        balancePaid: false,
      });
      const summary = await api.payments.forQuote({ quoteId: seed.freeQuoteId });
      expect(summary).toMatchObject({
        totalPaid: 300,
        total: 800,
        paymentStatus: 'partial',
        stageId: QUOTE_STAGE.CONFIRMED,
        isArchived: false,
      });
      const detail = await api.quotes.getById({ id: seed.freeQuoteId });
      expect(detail).toMatchObject({ totalPaid: 300, paymentStatus: 'partial' });
      expect(detail.payments).toHaveLength(1);

      await api.payments.remove({ quoteId: seed.freeQuoteId, paymentId: summary.payments[0]!.id });
      expect(await paymentsOf(seed.freeQuoteId)).toEqual([]);
      expect(await quoteRow(seed.freeQuoteId)).toMatchObject({
        depositPaid: false,
        balancePaid: false,
      });
    });
  });

  it('writes register and remove to the history of the event of the quote', async () => {
    await register(sa.quoteId, 700);
    expect(await historyTypes(sa.eventId)).toContain('payment_registered');
    expect(await quoteRow(sa.quoteId)).toMatchObject({ depositPaid: true, balancePaid: true });
    const event = await caller().events.getById({ id: sa.eventId });
    expect(event).toMatchObject({ totalPaid: 1000, paymentStatus: 'paid' });

    await caller().payments.remove({ quoteId: sa.quoteId, paymentId: sa.paymentId });
    expect(await historyTypes(sa.eventId)).toContain('payment_removed');
    expect(await quoteRow(sa.quoteId)).toMatchObject({ depositPaid: true, balancePaid: false });
    expect(storage.delete).toHaveBeenCalledWith(sa.attachmentKey);
  });

  it.each([
    ['pending', { stageId: QUOTE_STAGE.PENDING }],
    ['sent', { stageId: QUOTE_STAGE.QUOTED }],
    ['cancelled', { stageId: QUOTE_STAGE.CANCELLED }],
    ['archived', { archivedAt: new Date() }],
  ])('rejects a %s quote without writing anything', async (_label, patch) => {
    await testDb.update(quotes).set(patch).where(eq(quotes.id, sa.quoteId));
    await expect(register(sa.quoteId, 100)).rejects.toMatchObject({
      cause: { code: ErrorCodes.payment.QUOTE_NOT_APPROVED },
    });
    expect(await paymentsOf(sa.quoteId)).toHaveLength(1);
  });

  it('rejects an amount over the balance', async () => {
    await expect(register(sa.quoteId, 701)).rejects.toMatchObject({
      cause: { code: ErrorCodes.payment.EXCEEDS_BALANCE },
    });
    expect(await paymentsOf(sa.quoteId)).toHaveLength(1);
  });

  it('never exceeds the total when two payments race', async () => {
    const results = await Promise.allSettled([
      register(sa.quoteId, 600),
      register(sa.quoteId, 600),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await paymentsOf(sa.quoteId)).reduce((n, p) => n + p.amount, 0)).toBe(900);
  });

  it('lets a cancelled quote list, remove and detach its payments', async () => {
    await setStage(sa.quoteId, QUOTE_STAGE.CANCELLED);
    const summary = await caller().payments.forQuote({ quoteId: sa.quoteId });
    expect(summary.payments).toHaveLength(1);
    await caller().payments.removeAttachment({
      quoteId: sa.quoteId,
      attachmentId: sa.attachmentId,
    });
    await caller().payments.remove({ quoteId: sa.quoteId, paymentId: sa.paymentId });
    expect(await paymentsOf(sa.quoteId)).toEqual([]);
  });

  describe('editing a re-sent quote', () => {
    const edit = async (subtotal: number) => {
      await setStage(sa.quoteId, QUOTE_STAGE.QUOTED);
      return caller().quotes.update({
        id: sa.quoteId,
        data: {
          clientId: sa.clientId,
          eventTypeId: sa.eventTypeId,
          isDraft: true,
          selectOptionsAtQuote: false,
          depositRate: 0.5,
          lines: [{ productId: sa.productId, quantity: 10, subtotal, selections: [] }],
        },
      });
    };

    it('rejects a total below what was paid and leaves the quote unchanged', async () => {
      await expect(edit(299)).rejects.toMatchObject({
        cause: { code: ErrorCodes.quote.TOTAL_BELOW_PAID },
      });
      expect(await quoteRow(sa.quoteId)).toMatchObject({ total: 1000 });
    });

    it('recomputes the paid flags against the new total', async () => {
      await edit(300);
      expect(await quoteRow(sa.quoteId)).toMatchObject({
        total: 300,
        depositPaid: true,
        balancePaid: true,
      });
    });
  });

  describe('access', () => {
    const notFound = { code: 'NOT_FOUND' };

    it('does not reach a quote of another tenant', async () => {
      await expect(register(sb.quoteId, 100)).rejects.toMatchObject(notFound);
      await expect(caller().payments.forQuote({ quoteId: sb.quoteId })).rejects.toMatchObject(
        notFound,
      );
      await expect(
        caller().payments.remove({ quoteId: sa.quoteId, paymentId: sb.paymentId }),
      ).rejects.toMatchObject(notFound);
      await expect(
        caller().payments.removeAttachment({ quoteId: sa.quoteId, attachmentId: sb.attachmentId }),
      ).rejects.toMatchObject(notFound);
      expect(await paymentsOf(sb.quoteId)).toHaveLength(1);
    });

    it.each([
      ['payment.* own', 'own', 'all'],
      ['quote.read own', 'all', 'own'],
    ] as const)('does not reach a quote of someone else with %s', async (_label, pay, read) => {
      const me = await createTestUser();
      await addMemberWithGrants(me.id, a.id, [
        [RESOURCES.QUOTE, ACTIONS.READ, read],
        [RESOURCES.PAYMENT, ACTIONS.READ, pay],
        [RESOURCES.PAYMENT, ACTIONS.CREATE, pay],
        [RESOURCES.PAYMENT, ACTIONS.DELETE, pay],
      ]);
      const api = callerFor(a, me).payments;
      await expect(
        api.register({ quoteId: sa.quoteId, data: data(sa.paymentMethodId, 100) }),
      ).rejects.toMatchObject(notFound);
      await expect(api.forQuote({ quoteId: sa.quoteId })).rejects.toMatchObject(notFound);
      await expect(
        api.remove({ quoteId: sa.quoteId, paymentId: sa.paymentId }),
      ).rejects.toMatchObject(notFound);
      await expect(
        api.removeAttachment({ quoteId: sa.quoteId, attachmentId: sa.attachmentId }),
      ).rejects.toMatchObject(notFound);
      expect(await paymentsOf(sa.quoteId)).toHaveLength(1);
    });

    it('hides the payments of a detail from a role without payment.read', async () => {
      const me = await createTestUser();
      await addMemberWithGrants(me.id, a.id, [
        [RESOURCES.QUOTE, ACTIONS.READ, 'all'],
        [RESOURCES.EVENT, ACTIONS.READ, 'all'],
      ]);
      const hidden = { payments: null, totalPaid: null, paymentStatus: null };
      expect(await callerFor(a, me).quotes.getById({ id: sa.quoteId })).toMatchObject(hidden);
      expect(await callerFor(a, me).events.getById({ id: sa.eventId })).toMatchObject(hidden);
    });
  });
});
