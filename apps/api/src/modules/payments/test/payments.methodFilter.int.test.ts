import { beforeEach, describe, expect, it } from 'vitest';
import { paymentsListQuerySchema } from '@repo/schemas';
import { resetDb, seedTwoTenants, testDb } from '../../../test/db';
import {
  insertPayment,
  seedEventsTenant,
  seedQuoteStages,
  type EventsSeed,
} from '../../../test/fixtures/events';
import { PaymentsRepository } from '../payments.repository';

describe('payments filtered by method', () => {
  let sa: EventsSeed;
  let repo: PaymentsRepository;
  let earlier: string;

  beforeEach(async () => {
    await resetDb();
    const { a } = await seedTwoTenants();
    await seedQuoteStages();
    sa = await seedEventsTenant(a, 'A');
    // A cash payment from before the catalog: it keeps a name and a type but no method.
    earlier = await insertPayment(a.id, sa.eventId, 50);
    repo = new PaymentsRepository(testDb, a.id);
  });

  const idsFor = async (filter: Record<string, unknown>) => {
    const query = paymentsListQuerySchema.parse({ page: 1, pageSize: 50, ...filter });
    const { items, total } = await repo.findPaginated(query);
    expect(total).toBe(items.length);
    return items.map((p) => p.id).sort();
  };

  it('matches a method by id', async () => {
    expect(await idsFor({ methodIds: [sa.paymentMethodId] })).toEqual([sa.paymentId]);
  });

  it('matches by type only the payments without a method', async () => {
    expect(await idsFor({ methodTypes: ['cash'] })).toEqual([earlier]);
    expect(await idsFor({ methodTypes: ['bank'] })).toEqual([]);
  });

  it('matches either when both are given', async () => {
    expect(await idsFor({ methodIds: [sa.paymentMethodId], methodTypes: ['cash'] })).toEqual(
      [sa.paymentId, earlier].sort(),
    );
  });

  it('returns the method data of each payment', async () => {
    const query = paymentsListQuerySchema.parse({ page: 1, pageSize: 50 });
    expect((await repo.findPaginated(query)).items).toContainEqual(
      expect.objectContaining({
        id: sa.paymentId,
        methodId: sa.paymentMethodId,
        methodName: 'Efectivo',
        methodType: 'cash',
      }),
    );
  });
});
