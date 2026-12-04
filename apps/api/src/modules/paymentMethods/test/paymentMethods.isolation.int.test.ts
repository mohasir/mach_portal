import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPaymentMethodSchema } from '@repo/schemas';
import { paymentMethods } from '../../../db/schema';
import { resetDb, seedTwoTenants, testDb, type TestTenant } from '../../../test/db';
import { PaymentMethodsRepository } from '../paymentMethods.repository';
import { PaymentMethodsService } from '../paymentMethods.service';

const notFound = { code: 'NOT_FOUND', cause: { code: 'PAYMENT_METHOD_NOT_FOUND' } };
const foreign = createPaymentMethodSchema.parse({ type: 'cash', name: 'Ajeno', details: {} });

describe('paymentMethods tenant isolation', () => {
  let a: TestTenant;
  let b: TestTenant;
  let repoA: PaymentMethodsRepository;
  let serviceA: PaymentMethodsService;
  let methodB: string;

  const stored = async (id: string) =>
    (await testDb.select().from(paymentMethods).where(eq(paymentMethods.id, id)))[0];

  beforeEach(async () => {
    await resetDb();
    ({ a, b } = await seedTwoTenants());
    repoA = new PaymentMethodsRepository(testDb, a.id);
    serviceA = new PaymentMethodsService(repoA);
    const serviceB = new PaymentMethodsService(new PaymentMethodsRepository(testDb, b.id));
    methodB = (await serviceB.create(foreign)).id;
  });

  it('never returns another tenant method', async () => {
    expect(await serviceA.list()).toEqual([]);
    expect(await serviceA.options({ includeInactive: true })).toEqual([]);
    expect(await repoA.findById(methodB)).toBeUndefined();
    expect(await repoA.findByIds([methodB])).toEqual([]);
  });

  it('allows the same name in both and numbers new methods within the tenant', async () => {
    expect(await repoA.findByName('ajeno')).toBeUndefined();
    await expect(serviceA.create(foreign)).resolves.toMatchObject({ name: 'Ajeno', sortOrder: 0 });
  });

  it('cannot update, disable, enable or reorder another tenant method', async () => {
    await expect(serviceA.update(methodB, { ...foreign, name: 'Hack' })).rejects.toMatchObject(
      notFound,
    );
    await expect(serviceA.disable(methodB)).rejects.toMatchObject(notFound);
    await expect(serviceA.enable(methodB)).rejects.toMatchObject(notFound);
    await expect(serviceA.reorder([methodB])).rejects.toMatchObject({
      cause: { code: 'PAYMENT_METHOD_INVALID_ORDER' },
    });
    await repoA.setOrder([methodB]);
    expect(await stored(methodB)).toMatchObject({ name: 'Ajeno', isActive: true, sortOrder: 0 });
  });
});
