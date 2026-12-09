import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { QUOTE_STAGE, type QuoteLineInput } from '@repo/schemas';
import { appSettings, clients, products, quoteStages } from '../../../db/schema';
import {
  addMember,
  createTestTenant,
  createTestUser,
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

function serviceFor(tenantId: string, recurringActive: boolean) {
  const pdf = new QuotePdfGenerator(
    (fn) => testDb.transaction(fn),
    (tx) => ({
      quotes: new QuotesRepository(tx, tenantId),
      products: new ProductsRepository(tx, tenantId),
      templates: new TemplatesRepository(tx, tenantId),
      context: new QuotePdfContextRepository(tx, tenantId),
    }),
    false,
  );
  return new QuotesService(
    new QuotesRepository(testDb, tenantId),
    new ConfigRepository(testDb, tenantId),
    { create: async () => undefined } as unknown as NotificationsRepository,
    pdf,
    () => undefined,
    false,
    true,
    true,
    false,
    recurringActive,
  );
}

const periodRequired = { code: 'BAD_REQUEST', cause: { code: 'QUOTE_PERIOD_REQUIRED' } };
const periodInvalid = { code: 'BAD_REQUEST', cause: { code: 'QUOTE_PERIOD_INVALID' } };

describe('quote line periods', () => {
  let tenantId: string;
  let otherTenantId: string;
  let userId: string;
  let clientId: string;
  let monthlyId: string;
  let oneOffId: string;
  let service: QuotesService;

  const line = (productId: string, extra: Partial<QuoteLineInput> = {}): QuoteLineInput => ({
    productId,
    quantity: 1,
    subtotal: 1000,
    selections: [],
    ...extra,
  });
  const input = (lines: QuoteLineInput[], notes = 'first') => ({
    isDraft: false,
    selectOptionsAtQuote: false,
    clientId,
    notes,
    lines,
  });
  const periodsOf = async (quoteId: string) =>
    (await service.getById(quoteId)).lines.map((l) => [l.periodType, l.periodStart]);

  beforeEach(async () => {
    await resetDb();
    tenantId = (await createTestTenant('periods')).id;
    otherTenantId = (await createTestTenant('periods-other')).id;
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
    await testDb.insert(appSettings).values({ tenantId });
    [{ id: clientId }] = (await testDb
      .insert(clients)
      .values({ tenantId, name: 'Client' })
      .returning({ id: clients.id })) as [{ id: string }];
    const uomId = await testUnitId(tenantId, 'pers');
    [{ id: monthlyId }, { id: oneOffId }] = (await testDb
      .insert(products)
      .values([
        { tenantId, name: 'Redes', taxRate: 0, uomId, price: 1000, billingPeriod: 'month' },
        { tenantId, name: 'Logo', taxRate: 0, uomId, price: 1000 },
      ])
      .returning({ id: products.id })) as [{ id: string }, { id: string }];
    service = serviceFor(tenantId, true);
  });

  it('stores the periodicity of the product and the start of the line', async () => {
    const quote = await service.create(
      input([line(monthlyId, { periodStart: '2027-03-01' }), line(oneOffId)]),
      userId,
      false,
    );
    expect(await periodsOf(quote.id)).toEqual([
      ['month', '2027-03-01'],
      [null, null],
    ]);
  });

  it('requires a start for a recurring line and rejects an invalid one', async () => {
    await expect(service.create(input([line(monthlyId)]), userId, false)).rejects.toMatchObject(
      periodRequired,
    );
    await expect(
      service.create(input([line(monthlyId, { periodStart: '2027-03-02' })]), userId, false),
    ).rejects.toMatchObject(periodInvalid);
    await expect(
      service.create(input([line(oneOffId, { periodStart: '2027-03-01' })]), userId, false),
    ).rejects.toMatchObject(periodInvalid);
  });

  it('rejects a period on a new line when the add-on is off', async () => {
    const off = serviceFor(tenantId, false);
    await expect(
      off.create(input([line(monthlyId, { periodStart: '2027-03-01' })]), userId, false),
    ).rejects.toMatchObject(periodInvalid);
  });

  it('keeps a saved period when the product stops being recurring and the add-on goes off', async () => {
    const quote = await service.create(
      input([line(monthlyId, { periodStart: '2027-03-01' })]),
      userId,
      false,
    );
    await testDb.update(products).set({ billingPeriod: null }).where(eq(products.id, monthlyId));
    const off = serviceFor(tenantId, false);
    await off.update(
      quote.id,
      input([line(monthlyId, { periodStart: '2027-03-01' })], 'edited'),
      false,
    );
    expect(await periodsOf(quote.id)).toEqual([['month', '2027-03-01']]);
  });

  it('treats a line whose only change is the period as modified and validates it', async () => {
    const quote = await service.create(
      input([line(monthlyId, { periodStart: '2027-03-01' })]),
      userId,
      false,
    );
    await service.update(
      quote.id,
      input([line(monthlyId, { periodStart: '2027-04-01' })], 'edited'),
      false,
    );
    expect(await periodsOf(quote.id)).toEqual([['month', '2027-04-01']]);
    await expect(
      service.update(
        quote.id,
        input([line(monthlyId, { periodStart: '2027-04-15' })], 'again'),
        false,
      ),
    ).rejects.toMatchObject(periodInvalid);
  });

  it('does not read the periodicity of a product of another organization', async () => {
    const foreign = new QuotesRepository(testDb, otherTenantId);
    expect((await foreign.findProductBillingPeriods([monthlyId])).size).toBe(0);
  });
});
