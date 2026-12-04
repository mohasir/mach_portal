import { beforeEach, describe, expect, it } from 'vitest';
import { createPaymentMethodSchema } from '@repo/schemas';
import { paymentMethods } from '../../../db/schema';
import {
  addMember,
  addMemberWithGrants,
  createTestUser,
  resetDb,
  seedTwoTenants,
  testDb,
  type TestTenant,
} from '../../../test/db';
import { callerFor } from '../../../test/trpcCaller';
import { PaymentMethodsRepository } from '../paymentMethods.repository';
import { PaymentMethodsService } from '../paymentMethods.service';

const nameTaken = { code: 'CONFLICT', cause: { code: 'PAYMENT_METHOD_NAME_TAKEN' } };
const invalidOrder = { code: 'BAD_REQUEST', cause: { code: 'PAYMENT_METHOD_INVALID_ORDER' } };
const bank = createPaymentMethodSchema.parse({
  type: 'bank',
  name: 'BCP soles',
  details: { bankName: 'BCP', holder: 'ACME SAC', accountNumber: '123-456' },
  notes: 'Enviar constancia',
});
const cash = createPaymentMethodSchema.parse({ type: 'cash', name: 'Efectivo', details: {} });

describe('payment methods', () => {
  let a: TestTenant;
  let service: PaymentMethodsService;

  beforeEach(async () => {
    await resetDb();
    ({ a } = await seedTwoTenants());
    service = new PaymentMethodsService(new PaymentMethodsRepository(testDb, a.id));
  });

  const names = async () => (await service.list()).map((m) => m.name);

  it('creates methods at the end of the order, active', async () => {
    await service.create(bank);
    const created = await service.create(cash);
    expect(created).toEqual({
      id: expect.any(String),
      type: 'cash',
      name: 'Efectivo',
      details: {},
      notes: null,
      isActive: true,
      sortOrder: 1,
    });
    expect(await names()).toEqual(['BCP soles', 'Efectivo']);
  });

  it('keeps the name unique regardless of case', async () => {
    const created = await service.create(bank);
    await expect(service.create({ ...cash, name: 'bcp SOLES' })).rejects.toMatchObject(nameTaken);
    const other = await service.create(cash);
    await expect(service.update(other.id, { ...cash, name: 'BCP Soles' })).rejects.toMatchObject(
      nameTaken,
    );
    await expect(service.update(created.id, { ...bank, name: 'bcp soles' })).resolves.toMatchObject(
      { name: 'bcp soles' },
    );
  });

  it('rejects a duplicate name at the database too', async () => {
    await service.create(cash);
    await expect(
      testDb
        .insert(paymentMethods)
        .values({ tenantId: a.id, type: 'cash', name: 'EFECTIVO', details: {} }),
    ).rejects.toThrow();
  });

  it('updates the data and clears the notes that were removed', async () => {
    const { id } = await service.create(bank);
    const updated = await service.update(id, {
      type: 'bank',
      name: 'BCP dólares',
      details: { bankName: 'BCP', holder: 'ACME SAC', accountNumber: '999' },
    });
    expect(updated).toMatchObject({
      name: 'BCP dólares',
      details: { accountNumber: '999' },
      notes: null,
    });
  });

  it('never changes the type', async () => {
    const { id } = await service.create(bank);
    await expect(service.update(id, { ...cash, name: 'BCP soles' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      cause: { code: 'PAYMENT_METHOD_TYPE_IMMUTABLE' },
    });
  });

  it('answers NOT_FOUND for an unknown id', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const notFound = { code: 'NOT_FOUND', cause: { code: 'PAYMENT_METHOD_NOT_FOUND' } };
    await expect(service.update(id, cash)).rejects.toMatchObject(notFound);
    await expect(service.disable(id)).rejects.toMatchObject(notFound);
  });

  it('leaves inactive methods out of the options unless asked', async () => {
    const { id } = await service.create(bank);
    await service.create(cash);
    await service.disable(id);
    expect((await service.options()).map((m) => m.name)).toEqual(['Efectivo']);
    expect((await service.options({ includeInactive: true })).map((m) => m.name)).toEqual([
      'BCP soles',
      'Efectivo',
    ]);
    await service.enable(id);
    expect(await service.options()).toHaveLength(2);
  });

  it('reorders the whole catalog or nothing', async () => {
    const first = (await service.create(bank)).id;
    const second = (await service.create(cash)).id;
    const unknown = '00000000-0000-4000-8000-000000000001';
    for (const ids of [[second], [second, second], [second, unknown], [second, first, unknown]])
      await expect(service.reorder(ids)).rejects.toMatchObject(invalidOrder);
    expect(await names()).toEqual(['BCP soles', 'Efectivo']);
    await service.reorder([second, first]);
    expect(await names()).toEqual(['Efectivo', 'BCP soles']);
  });

  describe('router permissions', () => {
    it('lists the options to whoever handles payments, not to whoever only quotes', async () => {
      const callerWith = async (resource: string) => {
        const user = await createTestUser();
        await addMemberWithGrants(user.id, a.id, [[resource, 'create', 'all']]);
        return callerFor(a, user).paymentMethods;
      };
      await expect((await callerWith('payment')).options()).resolves.toEqual([]);
      await expect((await callerWith('quote')).options()).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });

    const memberCaller = async (role: 'admin' | 'operator') => {
      const user = await createTestUser();
      await addMember(user.id, a.id, role);
      return callerFor(a, user).paymentMethods;
    };

    it('lets an admin manage the catalog but not re-enable a method', async () => {
      const caller = await memberCaller('admin');
      const { id } = await caller.create(cash);
      await caller.disable({ id });
      await expect(caller.enable({ id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('lets an operator read but not write', async () => {
      await service.create(cash);
      const caller = await memberCaller('operator');
      expect(await caller.list()).toHaveLength(1);
      expect(await caller.options()).toHaveLength(1);
      await expect(caller.create(bank)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });
});
