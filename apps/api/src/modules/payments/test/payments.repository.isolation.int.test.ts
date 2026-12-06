import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { eventHistory, quotePaymentAttachments, quotePayments, quotes } from '../../../db/schema';
import { resetDb, seedTwoTenants, testDb, type TestTenant } from '../../../test/db';
import {
  insertPayment,
  seedEventsTenant,
  seedQuoteStages,
  type EventsSeed,
} from '../../../test/fixtures/events';
import { PaymentsRepository } from '../payments.repository';

const payment = (methodId: string, amount: number) => ({
  paymentMethodId: methodId,
  amount,
  paidAt: '2030-01-01',
});

const paymentsOf = (tenantId: string) =>
  testDb.select().from(quotePayments).where(eq(quotePayments.tenantId, tenantId));

const attachmentOn = async (tenantId: string, paymentId: string, key: string) => {
  const [row] = await testDb
    .insert(quotePaymentAttachments)
    .values({
      tenantId,
      paymentId,
      key,
      url: 'u',
      fileName: 'f',
      mimeType: 'image/png',
      size: 1,
    })
    .returning({ id: quotePaymentAttachments.id });
  return row!.id;
};

describe('payments repository tenant isolation', () => {
  let a: TestTenant;
  let b: TestTenant;
  let sa: EventsSeed;
  let sb: EventsSeed;
  let repoA: PaymentsRepository;

  beforeEach(async () => {
    await resetDb();
    ({ a, b } = await seedTwoTenants());
    await seedQuoteStages();
    sa = await seedEventsTenant(a, 'A');
    sb = await seedEventsTenant(b, 'B');
    repoA = new PaymentsRepository(testDb, a.id);
  });

  it('reads nothing of another tenant', async () => {
    expect(await repoA.findQuote(sb.quoteId)).toBeUndefined();
    expect((await repoA.findByQuote(sb.quoteId)).paymentRows).toEqual([]);
    expect(await repoA.findPaymentById(sb.paymentId)).toBeUndefined();
  });

  it('registers and removes only inside the tenant, stamping what it writes', async () => {
    expect(await repoA.register(sb.quoteId, payment(sa.paymentMethodId, 1), a.userId)).toBe(
      'not-found',
    );
    expect(await repoA.remove(sb.quoteId, sb.paymentId, a.userId)).toBeUndefined();
    expect(await repoA.remove(sa.quoteId, sb.paymentId, a.userId)).toBeUndefined();
    expect(await paymentsOf(b.id)).toHaveLength(1);

    expect(await repoA.register(sa.quoteId, payment(sa.paymentMethodId, 700), a.userId)).toBe('ok');
    expect(await paymentsOf(a.id)).toHaveLength(2);
    const bHistory = await testDb
      .select()
      .from(eventHistory)
      .where(eq(eventHistory.tenantId, b.id));
    expect(bHistory).toHaveLength(1);
  });

  it('a B payment on an A quote is neither read, summed nor removable', async () => {
    const stray = await insertPayment(b.id, sa.eventId, 600);
    expect((await repoA.findByQuote(sa.quoteId)).paymentRows.map((p) => p.id)).toEqual([
      sa.paymentId,
    ]);
    expect(await repoA.findPaymentById(stray)).toBeUndefined();
    expect(await repoA.remove(sa.quoteId, stray, a.userId)).toBeUndefined();
    // 300 + 700 fits the 1000 total only if the stray 600 is not summed.
    expect(await repoA.register(sa.quoteId, payment(sa.paymentMethodId, 700), a.userId)).toBe('ok');
  });

  it('an A payment on a B quote is not found and never writes the quote', async () => {
    const stray = await insertPayment(a.id, sb.eventId, 1);
    await testDb.update(quotes).set({ depositPaid: true }).where(eq(quotes.id, sb.quoteId));
    expect(await repoA.findPaymentById(stray)).toBeUndefined();
    expect(await repoA.remove(sb.quoteId, stray, a.userId)).toBeUndefined();
    const [row] = await testDb.select().from(quotes).where(eq(quotes.id, sb.quoteId));
    expect(row?.depositPaid).toBe(true);
  });

  it('createAttachment stamps the tenant', async () => {
    const row = await repoA.createAttachment({
      paymentId: sa.paymentId,
      key: 'k',
      url: 'u',
      fileName: 'f.png',
      mimeType: 'image/png',
      size: 1,
      createdById: a.userId,
    });
    expect(row?.tenantId).toBe(a.id);
  });

  it('never reads or deletes an attachment across tenants', async () => {
    const onOwnPayment = await attachmentOn(b.id, sa.paymentId, 'stray-b');
    const strayPayment = await insertPayment(b.id, sa.eventId, 1);
    const onStrayPayment = await attachmentOn(a.id, strayPayment, 'stray-a');

    expect((await repoA.findByQuote(sa.quoteId)).attachmentRows.map((r) => r.id)).toEqual([
      sa.attachmentId,
    ]);
    for (const id of [sb.attachmentId, onOwnPayment, onStrayPayment]) {
      expect(await repoA.deleteAttachment(sa.quoteId, id)).toBeUndefined();
    }
    expect(await repoA.deleteAttachment(sb.quoteId, sb.attachmentId)).toBeUndefined();
    expect((await repoA.deleteAttachment(sa.quoteId, sa.attachmentId))?.key).toBe(sa.attachmentKey);
  });
});
