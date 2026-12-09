import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { QUOTE_STAGE, type QuoteLineInput } from '@repo/schemas';
import {
  appSettings,
  clients,
  events,
  products,
  quoteLines,
  quoteStages,
  quotes,
} from '../../../db/schema';
import {
  createTestUser,
  createTestTenant,
  addMember,
  resetDb,
  testDb,
  testUnitId,
} from '../../../test/db';
import { ConfigRepository } from '../../config/config.repository';
import type { NotificationsRepository } from '../../notifications/notifications.repository';
import { ProductsRepository } from '../../products/products.repository';
import { TemplatesRepository } from '../../templates/templates.repository';
import { QuotePdfContextRepository } from '../quotes.pdfContext';
import { QuotesRepository } from '../quotes.repository';
import { QuotePdfGenerator, QuotesService } from '../quotes.service';

function serviceFor(tenantId: string, priceTiersActive: boolean, eventsActive = true) {
  const pdf = new QuotePdfGenerator(
    (fn) => testDb.transaction(fn),
    (tx) => ({
      quotes: new QuotesRepository(tx, tenantId),
      products: new ProductsRepository(tx, tenantId),
      templates: new TemplatesRepository(tx, tenantId),
      context: new QuotePdfContextRepository(tx, tenantId),
    }),
    priceTiersActive,
  );
  const notifications = { create: async () => undefined } as unknown as NotificationsRepository;
  return new QuotesService(
    new QuotesRepository(testDb, tenantId),
    new ConfigRepository(testDb, tenantId),
    notifications,
    pdf,
    () => undefined,
    priceTiersActive,
    eventsActive,
    true,
  );
}

describe('requireDeposit setting', () => {
  let tenantId: string;
  let userId: string;
  let clientId: string;
  let productId: string;

  beforeEach(async () => {
    await resetDb();
    tenantId = (await createTestTenant('deposit')).id;
    userId = (await createTestUser()).id;
    await addMember(userId, tenantId);
    await testDb
      .insert(quoteStages)
      .values(
        Object.values(QUOTE_STAGE).map((id) => ({
          id,
          label: `stage ${id}`,
          color: '#000000',
          sortOrder: id,
        })),
      )
      .onConflictDoNothing();
    [{ id: clientId }] = (await testDb
      .insert(clients)
      .values({ tenantId, name: 'Client' })
      .returning({ id: clients.id })) as [{ id: string }];
    [{ id: productId }] = (await testDb
      .insert(products)
      .values({ tenantId, name: 'Bar', taxRate: 0, uomId: await testUnitId(tenantId) })
      .returning({ id: products.id })) as [{ id: string }];
  });

  async function createQuote(depositRate?: number) {
    const created = await serviceFor(tenantId, false).create(
      {
        isDraft: false,
        selectOptionsAtQuote: false,
        clientId,
        depositRate,
        lines: [{ productId, quantity: 1, subtotal: 100000, selections: [] }],
      },
      userId,
      false,
    );
    if (!('id' in created)) throw new Error('expected a quote');
    const [row] = await testDb.select().from(quotes).where(eq(quotes.id, created.id));
    return row!;
  }

  it('starts with the default rate when the deposit is required', async () => {
    await testDb.insert(appSettings).values({ tenantId, requireDeposit: true, depositRate: 0.4 });
    const row = await createQuote();
    expect(row.depositRate).toBe(0.4);
    expect(row.depositAmount).toBe(40000);
  });

  it('starts without a deposit when it is not required', async () => {
    await testDb.insert(appSettings).values({ tenantId, requireDeposit: false, depositRate: 0.4 });
    const row = await createQuote();
    expect(row.depositRate).toBe(0);
    expect(row.depositAmount).toBe(0);
  });

  it('lets a quote ask for a deposit even when the setting is off', async () => {
    await testDb.insert(appSettings).values({ tenantId, requireDeposit: false });
    const row = await createQuote(0.3);
    expect(row.depositRate).toBe(0.3);
    expect(row.depositAmount).toBe(30000);
  });
});
