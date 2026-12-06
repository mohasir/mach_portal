import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { paymentsIncomeQuerySchema, paymentsListQuerySchema, QUOTE_STAGE } from '@repo/schemas';
import { moduleOfResource } from '@repo/guards';
import { quotes } from '../../../db/schema';
import {
  addMember,
  ALL_TOGGLEABLE_FEATURES,
  createTestTenant,
  createTestUser,
  resetDb,
  testDb,
} from '../../../test/db';
import { seedEventsTenant, seedQuoteStages, type EventsSeed } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { DashboardRepository } from '../../dashboard/dashboard.repository';

const list = (extra: Record<string, unknown> = {}) =>
  paymentsListQuerySchema.parse({ page: 1, pageSize: 50, sortDir: 'asc', ...extra });

describe('payments of quotes without an event', () => {
  let seed: EventsSeed;
  let tenantId: string;
  let api: ReturnType<typeof callerFor>;

  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
    const tenant = await createTestTenant('tenant-a', 'tenant-a', {
      features: ALL_TOGGLEABLE_FEATURES.filter((f) => f !== 'events'),
    });
    const user = await createTestUser();
    await addMember(user.id, tenant.id, 'superadmin');
    tenantId = tenant.id;
    seed = await seedEventsTenant({ ...tenant, userId: user.id }, 'A');
    api = callerFor(tenant, user);
    await testDb
      .update(quotes)
      .set({ stageId: QUOTE_STAGE.CONFIRMED, total: 800 })
      .where(eq(quotes.id, seed.freeQuoteId));
    await api.payments.register({
      quoteId: seed.freeQuoteId,
      data: { paymentMethodId: seed.paymentMethodId, amount: 500, paidAt: '2026-02-01' },
    });
  });

  it('belongs to the quotes module', () => {
    expect(moduleOfResource('payment')).toBe('quotes');
  });

  it('lists the payment with its quote number and no event data', async () => {
    const { items, pagination } = await api.payments.list(list());
    expect(pagination?.total).toBe(2);
    expect(items.find((p) => p.quoteId === seed.freeQuoteId)).toMatchObject({
      quoteId: seed.freeQuoteId,
      quoteNumber: 'QUO-000003',
      clientName: 'Client A',
      eventId: null,
      eventDate: null,
      eventTypeName: null,
    });
    expect(items.find((p) => p.quoteId === seed.quoteId)?.eventId).toBe(seed.eventId);
  });

  it('narrows by client, and by event type only payments that have an event', async () => {
    expect((await api.payments.list(list({ clientIds: [seed.clientId] }))).items).toHaveLength(2);
    const byType = await api.payments.list(list({ eventTypeIds: [seed.eventTypeId] }));
    expect(byType.items.map((p) => p.quoteId)).toEqual([seed.quoteId]);
  });

  it('counts it as income, on the page and on the dashboard', async () => {
    const income = await api.payments.income(paymentsIncomeQuerySchema.parse({ groupBy: 'year' }));
    expect(income.totalAmount).toBe(800);
    expect(await new DashboardRepository(testDb, tenantId).sumRevenue(2, 2026)).toBe(500);
  });
});
