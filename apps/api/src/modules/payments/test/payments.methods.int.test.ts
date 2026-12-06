import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { eventHistory, quotePayments, paymentMethods } from '../../../db/schema';
import {
  addMember,
  createTestUser,
  resetDb,
  seedTwoTenants,
  testDb,
  type TestTenant,
} from '../../../test/db';
import { seedEventsTenant, seedQuoteStages, type EventsSeed } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';

describe('payments over the payment methods catalog', () => {
  let a: TestTenant;
  let owner: { id: string };
  let sa: EventsSeed;
  let sb: EventsSeed;
  let bankId: string;

  beforeEach(async () => {
    await resetDb();
    const tenants = await seedTwoTenants();
    a = tenants.a;
    owner = await createTestUser();
    await addMember(owner.id, a.id, 'superadmin');
    await seedQuoteStages();
    sa = await seedEventsTenant(tenants.a, 'A');
    sb = await seedEventsTenant(tenants.b, 'B');
    const [bank] = await testDb
      .insert(paymentMethods)
      .values({ tenantId: a.id, type: 'bank', name: 'BCP soles', details: {} })
      .returning({ id: paymentMethods.id });
    bankId = bank!.id;
  });

  const caller = () => callerFor(a, owner);
  const register = (paymentMethodId: string) =>
    caller().payments.register({
      quoteId: sa.quoteId,
      data: { paymentMethodId, amount: 100, paidAt: '2026-01-01' },
    });
  const registered = () =>
    testDb
      .select()
      .from(quotePayments)
      .where(and(eq(quotePayments.quoteId, sa.quoteId), eq(quotePayments.amount, 100)));

  it('copies the name and type of the method, which a later rename does not change', async () => {
    await register(bankId);
    await testDb
      .update(paymentMethods)
      .set({ name: 'BBVA soles' })
      .where(eq(paymentMethods.id, bankId));
    expect(await registered()).toEqual([
      expect.objectContaining({
        paymentMethodId: bankId,
        methodName: 'BCP soles',
        methodType: 'bank',
      }),
    ]);
    const detail = await caller().events.getById({ id: sa.eventId });
    expect(detail.payments).toContainEqual(
      expect.objectContaining({ methodId: bankId, methodName: 'BCP soles', methodType: 'bank' }),
    );
    const history = await testDb
      .select({ data: eventHistory.data })
      .from(eventHistory)
      .where(eq(eventHistory.eventId, sa.eventId));
    expect(history).toContainEqual({
      data: expect.objectContaining({ amount: 100, methodId: bankId, methodName: 'BCP soles' }),
    });
  });

  it('rejects an inactive method without writing anything', async () => {
    await testDb
      .update(paymentMethods)
      .set({ isActive: false })
      .where(eq(paymentMethods.id, bankId));
    await expect(register(bankId)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      cause: { code: 'PAYMENT_METHOD_INACTIVE' },
    });
    expect(await registered()).toEqual([]);
  });

  it('rejects a method of another organization', async () => {
    await expect(register(sb.paymentMethodId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      cause: { code: 'PAYMENT_METHOD_NOT_FOUND' },
    });
    expect(await registered()).toEqual([]);
  });
});
