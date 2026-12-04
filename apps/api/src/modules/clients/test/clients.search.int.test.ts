import { beforeEach, describe, expect, it } from 'vitest';
import { clientsListQuerySchema } from '@repo/schemas';
import { clients, quotes } from '../../../db/schema';
import { addMember, createTestUser, resetDb, seedTwoTenants, testDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { ClientsRepository } from '../clients.repository';

describe('clients search', () => {
  let repo: ClientsRepository;

  beforeEach(async () => {
    await resetDb();
    const { a } = await seedTwoTenants();
    await testDb.insert(clients).values(
      ['Promo 50% off', 'Ana_Maria', 'Back\\slash', 'Plain'].map((name) => ({
        tenantId: a.id,
        name,
      })),
    );
    repo = new ClientsRepository(testDb, a.id);
  });

  const names = async (search: string) =>
    (await repo.findPaginated(clientsListQuerySchema.parse({ search }))).items
      .map((c) => c.name)
      .sort();

  it.each([
    ['%', ['Promo 50% off']],
    ['_', ['Ana_Maria']],
    ['\\', ['Back\\slash']],
    ['%%', []],
    ['la', ['Back\\slash', 'Plain']],
  ])('takes %j literally', async (search, expected) => {
    expect(await names(search)).toEqual(expected);
  });
});

describe('clients by full name', () => {
  let repo: ClientsRepository;
  let caller: ReturnType<typeof callerFor>;

  beforeEach(async () => {
    await resetDb();
    const { a } = await seedTwoTenants();
    await seedQuoteStages();
    const owner = await createTestUser();
    await addMember(owner.id, a.id, 'superadmin');
    caller = callerFor(a, owner);
    const [ana] = await testDb
      .insert(clients)
      .values([
        { tenantId: a.id, name: 'Ana', lastName: 'Zúñiga', documentNumber: 'V-123' },
        { tenantId: a.id, name: 'Ana', lastName: 'Pérez' },
      ])
      .returning({ id: clients.id });
    await testDb
      .insert(quotes)
      .values({ tenantId: a.id, seq: 1, number: 'QUO-000001', clientId: ana!.id, stageId: 1 });
    repo = new ClientsRepository(testDb, a.id);
  });

  const fullNames = async (query: object, searchDocument = false) =>
    (await repo.findPaginated(clientsListQuerySchema.parse(query), { searchDocument })).items.map(
      (c) => c.fullName,
    );

  it.each([false, true])(
    'finds a client by name and last name (nameOnly: %s)',
    async (nameOnly) => {
      expect(await fullNames({ search: 'ana pér', nameOnly })).toEqual(['Ana Pérez']);
    },
  );

  it('sorts by full name', async () => {
    expect(await fullNames({ sortBy: 'name', sortDir: 'asc' })).toEqual([
      'Ana Pérez',
      'Ana Zúñiga',
    ]);
  });

  it('searches document numbers only when asked to', async () => {
    expect(await fullNames({ search: 'V-123' })).toEqual([]);
    expect(await fullNames({ search: 'V-123' }, true)).toEqual(['Ana Zúñiga']);
  });

  it('names the client in full in quotes, also when searching them', async () => {
    const { items } = await caller.quotes.list({ search: 'ana zú' });
    expect(items.map((q) => q.clientName)).toEqual(['Ana Zúñiga']);
  });
});
