import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { QUOTE_STAGE, type QuoteLineInput } from '@repo/schemas';
import { ROLES } from '@repo/guards';
import {
  appSettings,
  clients,
  events,
  optionGroups,
  options,
  products,
  quoteLineOptions,
  quoteStages,
  quotes,
} from '../../../db/schema';
import {
  addMember,
  createTestTenant,
  createTestUser,
  resetDb,
  testDb,
  testUnitId,
} from '../../../test/db';
import { callerFor } from '../../../test/trpcCaller';
import { ConfigRepository } from '../../config/config.repository';
import type { NotificationsRepository } from '../../notifications/notifications.repository';
import { ProductsRepository } from '../../products/products.repository';
import { TemplatesRepository } from '../../templates/templates.repository';
import { QuotePdfContextRepository } from '../quotes.pdfContext';
import { QuotesRepository } from '../quotes.repository';
import { QuotePdfGenerator, QuotesService } from '../quotes.service';

function serviceFor(tenantId: string) {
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
  );
}

const invalidLines = { code: 'BAD_REQUEST', cause: { code: 'QUOTE_INVALID_LINES' } };

describe('quotes and events with deleted catalog rows', () => {
  let tenant: { id: string; slug: string };
  let userId: string;
  let clientId: string;
  let productId: string;
  let groupId: string;
  let mojito: string;
  let paloma: string;
  let quoteId: string;
  let service: QuotesService;

  const api = () => callerFor(tenant, { id: userId });
  const line = (optionIds: string[] = [mojito], quantity = 2): QuoteLineInput => ({
    productId,
    quantity,
    subtotal: quantity * 1000,
    selections: [{ optionGroupId: groupId, optionIds }],
  });
  const input = (lines: QuoteLineInput[]) => ({
    isDraft: false,
    selectOptionsAtQuote: false,
    clientId,
    notes: 'n',
    lines,
  });
  const save = (lines: QuoteLineInput[]) => service.update(quoteId, input(lines), false);
  const chosen = async () =>
    (await testDb.select().from(quoteLineOptions)).map((row) => row.optionId).sort();

  const approve = async () => {
    await testDb.update(quotes).set({ stageId: QUOTE_STAGE.QUOTED }).where(eq(quotes.id, quoteId));
    await service.approve(quoteId, userId, { id: userId, name: 'U' } as never);
    const [event] = await testDb.select().from(events).where(eq(events.quoteId, quoteId));
    return event!.id;
  };
  const select = async (eventId: string, optionIds: string[]) => {
    const detail = await api().events.getById({ id: eventId });
    return api().events.updateSelections({
      eventId,
      selections: [{ quoteLineId: detail.lines[0]!.id, optionGroupId: groupId, optionIds }],
    });
  };

  beforeEach(async () => {
    await resetDb();
    tenant = await createTestTenant('deleted-catalog');
    userId = (await createTestUser()).id;
    await addMember(userId, tenant.id, ROLES.SUPERADMIN);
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
    await testDb.insert(appSettings).values({ tenantId: tenant.id });
    [{ id: clientId }] = (await testDb
      .insert(clients)
      .values({ tenantId: tenant.id, name: 'Client' })
      .returning({ id: clients.id })) as [{ id: string }];
    [{ id: productId }] = (await testDb
      .insert(products)
      .values({
        tenantId: tenant.id,
        name: 'Bar',
        taxRate: 0,
        uomId: await testUnitId(tenant.id, 'pers'),
        price: 1000,
      })
      .returning({ id: products.id })) as [{ id: string }];
    [{ id: groupId }] = (await testDb
      .insert(optionGroups)
      .values({ tenantId: tenant.id, productId, label: 'Drinks' })
      .returning({ id: optionGroups.id })) as [{ id: string }];
    [mojito, paloma] = (
      await testDb
        .insert(options)
        .values(
          ['Mojito', 'Paloma'].map((name) => ({
            tenantId: tenant.id,
            optionGroupId: groupId,
            name,
          })),
        )
        .returning({ id: options.id })
    ).map((row) => row.id) as [string, string];

    service = serviceFor(tenant.id);
    quoteId = (await service.create(input([line()]), userId, false)).id;
  });

  it.each(['product', 'group', 'option'] as const)(
    'rejects a new line with a deleted %s',
    async (kind) => {
      if (kind === 'product') await api().products.delete({ id: productId });
      if (kind === 'group') await api().products.groups.delete({ id: groupId });
      if (kind === 'option') await api().products.options.delete({ id: mojito });

      await expect(service.create(input([line()]), userId, false)).rejects.toMatchObject(
        invalidLines,
      );
    },
  );

  it('re-saves an untouched line of a deleted product and rejects changing it', async () => {
    await api().products.delete({ id: productId });

    await expect(save([line()])).resolves.toMatchObject({ id: quoteId });
    await expect(save([line([mojito], 3)])).rejects.toMatchObject(invalidLines);
  });

  it('lets a line keeping a deleted option change, without letting a new line take it', async () => {
    await api().products.options.delete({ id: mojito });

    await expect(save([line([mojito], 3)])).resolves.toMatchObject({ id: quoteId });
    expect(await chosen()).toEqual([mojito]);

    await expect(save([line([mojito], 3), line([mojito], 5)])).rejects.toMatchObject(invalidLines);
  });

  it('lets a line of a deleted group be changed, keeping or unchecking its options', async () => {
    await api().products.groups.delete({ id: groupId });

    await expect(save([line([mojito], 3)])).resolves.toMatchObject({ id: quoteId });
    await expect(save([line([mojito, paloma], 3)])).rejects.toMatchObject(invalidLines);
    await expect(save([line([], 4)])).resolves.toMatchObject({ id: quoteId });
    expect(await chosen()).toEqual([]);
  });

  it('does not wait for a selection in a group with no option left', async () => {
    await testDb.delete(quoteLineOptions);
    const eventId = await approve();

    await api().products.options.delete({ id: mojito });
    await api().products.options.delete({ id: paloma });

    expect((await api().events.getById({ id: eventId })).selectionsPending).toBe(false);
  });

  it('does not count a deleted group as a pending selection', async () => {
    await testDb.delete(quoteLineOptions);
    const eventId = await approve();
    expect((await api().events.getById({ id: eventId })).selectionsPending).toBe(true);

    await api().products.groups.delete({ id: groupId });

    expect((await api().events.getById({ id: eventId })).selectionsPending).toBe(false);
  });

  it('gives the event detail the creation date of its quote', async () => {
    const eventId = await approve();
    const [quote] = await testDb.select().from(quotes).where(eq(quotes.id, quoteId));

    expect((await api().events.getById({ id: eventId })).quoteCreatedAt).toEqual(quote!.createdAt);
  });

  it('keeps a deleted option while it stays checked and drops it when unchecked', async () => {
    const eventId = await approve();
    await api().products.options.delete({ id: mojito });

    await select(eventId, [mojito, paloma]);
    expect(await chosen()).toEqual([mojito, paloma].sort());

    await select(eventId, [paloma]);
    expect(await chosen()).toEqual([paloma]);

    await expect(select(eventId, [mojito, paloma])).rejects.toMatchObject({
      cause: { code: 'EVENT_INVALID_SELECTIONS' },
    });
  });

  it('leaves the rows of a deleted group alone when saving the other groups', async () => {
    const [food] = await testDb
      .insert(optionGroups)
      .values({ tenantId: tenant.id, productId, label: 'Food' })
      .returning({ id: optionGroups.id });
    const eventId = await approve();
    await api().products.groups.delete({ id: groupId });
    const detail = await api().events.getById({ id: eventId });

    await api().events.updateSelections({
      eventId,
      selections: [{ quoteLineId: detail.lines[0]!.id, optionGroupId: food!.id, optionIds: [] }],
    });

    expect(await chosen()).toEqual([mojito]);
  });
});
