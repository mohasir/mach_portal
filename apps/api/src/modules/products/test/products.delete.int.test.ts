import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACTIONS, RESOURCES, ROLES } from '@repo/guards';
import { withTenantTx } from '../../../db';
import {
  clients,
  optionGroups,
  options,
  productPriceTiers,
  products,
  quoteLineOptions,
  quoteLines,
  quoteStages,
  quotes,
} from '../../../db/schema';
import {
  addMemberWithGrants,
  createTestTenant,
  createTestUser,
  resetDb,
  seedTwoTenants,
  addMember,
  testDb,
  testUnitId,
  type TestTenant,
} from '../../../test/db';
import { callerFor } from '../../../test/trpcCaller';
import { ProductImagesRepository } from '../products.images.repository';
import { ProductImageUploader } from '../products.images.service';

const insertProduct = async (tenantId: string, name: string, sku: string | null = null) =>
  (
    await testDb
      .insert(products)
      .values({ tenantId, name, sku, price: 100, taxRate: 0, uomId: await testUnitId(tenantId) })
      .returning({ id: products.id })
  )[0]!.id;

const insertGroup = async (tenantId: string, productId: string, label: string) =>
  (
    await testDb
      .insert(optionGroups)
      .values({ tenantId, productId, label })
      .returning({ id: optionGroups.id })
  )[0]!.id;

const insertOption = async (tenantId: string, optionGroupId: string, name: string) =>
  (
    await testDb
      .insert(options)
      .values({ tenantId, optionGroupId, name })
      .returning({ id: options.id })
  )[0]!.id;

const productRow = async (id: string) =>
  (await testDb.select().from(products).where(eq(products.id, id)))[0]!;
const groupRow = async (id: string) =>
  (await testDb.select().from(optionGroups).where(eq(optionGroups.id, id)))[0]!;
const optionRow = async (id: string) =>
  (await testDb.select().from(options).where(eq(options.id, id)))[0]!;

const notFound = (code: string) => ({ code: 'NOT_FOUND', cause: { code } });

describe('catalog delete', () => {
  let a: TestTenant;
  let b: TestTenant;
  let productId: string;
  let groupId: string;
  let optionId: string;

  let admins: Map<string, { id: string }>;
  const api = (tenant: TestTenant = a) => callerFor(tenant, admins.get(tenant.id)!).products;

  beforeEach(async () => {
    await resetDb();
    ({ a, b } = await seedTwoTenants());
    admins = new Map();
    for (const tenant of [a, b]) {
      const user = await createTestUser();
      await addMember(user.id, tenant.id, ROLES.SUPERADMIN);
      admins.set(tenant.id, user);
    }
    productId = await insertProduct(a.id, 'Menu', 'm-1');
    groupId = await insertGroup(a.id, productId, 'Drinks');
    optionId = await insertOption(a.id, groupId, 'Mojito');
  });

  it('marks a product, its groups and options with one date and keeps isActive', async () => {
    await expect(api().delete({ id: productId })).resolves.toEqual({ id: productId });

    const [product, group, option] = await Promise.all([
      productRow(productId),
      groupRow(groupId),
      optionRow(optionId),
    ]);
    expect(product.deletedAt).toBeInstanceOf(Date);
    expect(group.deletedAt).toEqual(product.deletedAt);
    expect(option.deletedAt).toEqual(product.deletedAt);
    expect([product.isActive, group.isActive, option.isActive]).toEqual([true, true, true]);
  });

  it('marks only the options when a group is deleted', async () => {
    await api().groups.delete({ id: groupId });

    expect((await productRow(productId)).deletedAt).toBeNull();
    expect((await groupRow(groupId)).deletedAt).toBeInstanceOf(Date);
    expect((await optionRow(optionId)).deletedAt).toBeInstanceOf(Date);
  });

  it('keeps the date of rows deleted before the cascade', async () => {
    await api().groups.delete({ id: groupId });
    const first = (await groupRow(groupId)).deletedAt;

    await api().delete({ id: productId });

    expect((await groupRow(groupId)).deletedAt).toEqual(first);
    expect((await optionRow(optionId)).deletedAt).toEqual(first);
  });

  it('answers NOT_FOUND to a second delete and keeps the first date', async () => {
    await api().delete({ id: productId });
    const first = (await productRow(productId)).deletedAt;

    await expect(api().delete({ id: productId })).rejects.toMatchObject(
      notFound('PRODUCT_NOT_FOUND'),
    );
    await expect(api().groups.delete({ id: groupId })).rejects.toMatchObject(
      notFound('OPTION_GROUP_NOT_FOUND'),
    );
    await expect(api().options.delete({ id: optionId })).rejects.toMatchObject(
      notFound('OPTION_NOT_FOUND'),
    );
    expect((await productRow(productId)).deletedAt).toEqual(first);
  });

  it('does not let another tenant delete', async () => {
    await expect(api(b).delete({ id: productId })).rejects.toMatchObject(
      notFound('PRODUCT_NOT_FOUND'),
    );
    await expect(api(b).groups.delete({ id: groupId })).rejects.toMatchObject(
      notFound('OPTION_GROUP_NOT_FOUND'),
    );
    await expect(api(b).options.delete({ id: optionId })).rejects.toMatchObject(
      notFound('OPTION_NOT_FOUND'),
    );
    expect((await productRow(productId)).deletedAt).toBeNull();
    expect((await optionRow(optionId)).deletedAt).toBeNull();
  });

  it('requires product.delete', async () => {
    const user = await createTestUser();
    await addMemberWithGrants(user.id, a.id, [[RESOURCES.PRODUCT, ACTIONS.DISABLE, 'all']]);

    await expect(callerFor(a, user).products.delete({ id: productId })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('hides deleted rows from list, catalog and prices unless asked for', async () => {
    await api().delete({ id: productId });

    expect(await api().list()).toEqual([]);
    expect(await api().catalog()).toEqual([]);
    expect(await api().prices.list()).toEqual([]);

    const [full] = await api().catalog({ includeDeleted: true });
    expect(full).toMatchObject({ id: productId, deletedAt: expect.any(Date) });
    expect(full!.optionGroups[0]!.deletedAt).toEqual(full!.deletedAt);
    expect(full!.optionGroups[0]!.options[0]!.deletedAt).toEqual(full!.deletedAt);
  });

  it('answers NOT_FOUND to writes on a deleted product', async () => {
    await api().delete({ id: productId });
    const gone = notFound('PRODUCT_NOT_FOUND');
    const data = {
      name: 'Other',
      isPremium: false,
      uomId: await testUnitId(a.id),
      price: 100,
      tiers: [],
    };

    await expect(api().update({ id: productId, data })).rejects.toMatchObject(gone);
    await expect(api().enable({ id: productId })).rejects.toMatchObject(gone);
    await expect(api().disable({ id: productId })).rejects.toMatchObject(gone);
    await expect(api().duplicate({ id: productId })).rejects.toMatchObject(gone);
    await expect(
      api().prices.update({ id: productId, data: { tiers: [{ quantity: 5, price: 10 }] } }),
    ).rejects.toMatchObject(gone);
    await expect(
      api().groups.create({ productId, label: 'New', selectionType: 'select' }),
    ).rejects.toMatchObject(gone);
    expect(await testDb.select().from(productPriceTiers)).toEqual([]);
  });

  it('refuses an image upload on a deleted product before storing anything', async () => {
    await api().delete({ id: productId });
    const uploader = new ProductImageUploader(
      (fn) => withTenantTx(a.id, fn, testDb),
      (tx) => new ProductImagesRepository(tx, a.id),
      a.id,
      true,
      {
        upload: () => Promise.reject(new Error('must not upload')),
      } as never,
    );

    await expect(
      uploader.add(productId, { buffer: Buffer.from(''), originalname: 'x.png' }, a.userId),
    ).rejects.toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
  });

  it('answers NOT_FOUND to writes on a deleted group or option', async () => {
    await api().groups.delete({ id: groupId });
    const group = notFound('OPTION_GROUP_NOT_FOUND');
    const option = notFound('OPTION_NOT_FOUND');

    await expect(
      api().groups.update({ id: groupId, data: { label: 'X', selectionType: 'select' } }),
    ).rejects.toMatchObject(group);
    await expect(api().groups.enable({ id: groupId })).rejects.toMatchObject(group);
    await expect(api().groups.disable({ id: groupId })).rejects.toMatchObject(group);
    await expect(
      api().options.create({ optionGroupId: groupId, name: 'New' }),
    ).rejects.toMatchObject(group);
    await expect(api().options.update({ id: optionId, data: { name: 'X' } })).rejects.toMatchObject(
      option,
    );
    await expect(api().options.enable({ id: optionId })).rejects.toMatchObject(option);
    await expect(api().options.disable({ id: optionId })).rejects.toMatchObject(option);
  });

  it('leaves deleted groups and options out of a duplicate', async () => {
    const kept = await insertGroup(a.id, productId, 'Food');
    await insertOption(a.id, kept, 'Taco');
    const gone = await insertOption(a.id, kept, 'Nacho');
    await api().options.delete({ id: gone });
    await api().groups.delete({ id: groupId });

    const copy = await api().duplicate({ id: productId });
    const tree = (await api().catalog({ includeDeleted: true })).find((p) => p.id === copy.id)!;

    expect(tree.optionGroups.map((g) => g.label)).toEqual(['Food']);
    expect(tree.optionGroups[0]!.options.map((o) => o.name)).toEqual(['Taco']);
  });

  it('frees the name and SKU of a deleted product', async () => {
    await api().delete({ id: productId });

    await expect(
      api().create({ name: 'Menu', sku: 'M-1', isPremium: false, price: 100, tiers: [] }),
    ).resolves.toMatchObject({ name: 'Menu', sku: 'M-1' });
  });

  it('deletes groups and options with the product when the options module is off', async () => {
    const tenant = await createTestTenant('no-options', 'no-options', { features: [] });
    const user = await createTestUser();
    await addMember(user.id, tenant.id, ROLES.SUPERADMIN);
    const id = await insertProduct(tenant.id, 'Menu');
    const group = await insertGroup(tenant.id, id, 'Drinks');
    const option = await insertOption(tenant.id, group, 'Mojito');

    await callerFor(tenant, user).products.delete({ id });

    expect((await groupRow(group)).deletedAt).toBeInstanceOf(Date);
    expect((await optionRow(option)).deletedAt).toBeInstanceOf(Date);
  });

  it('deletes an option a quote already uses, keeping the selection', async () => {
    await testDb
      .insert(quoteStages)
      .values({ id: 1, label: 'stage 1', color: '#000000', sortOrder: 1 })
      .onConflictDoNothing();
    const [client] = await testDb
      .insert(clients)
      .values({ tenantId: a.id, name: 'Laura' })
      .returning({ id: clients.id });
    const [quote] = await testDb
      .insert(quotes)
      .values({ tenantId: a.id, seq: 1, number: 'Q-1', clientId: client!.id })
      .returning({ id: quotes.id });
    const [line] = await testDb
      .insert(quoteLines)
      .values({
        tenantId: a.id,
        quoteId: quote!.id,
        productId,
        uomId: await testUnitId(a.id),
        quantity: 1,
        subtotal: 100,
        taxRate: 0,
        taxAmount: 0,
      })
      .returning({ id: quoteLines.id });
    await testDb
      .insert(quoteLineOptions)
      .values({ tenantId: a.id, quoteLineId: line!.id, optionId, optionGroupId: groupId });

    await api().options.delete({ id: optionId });

    expect(await testDb.select().from(quoteLineOptions)).toHaveLength(1);
    expect((await optionRow(optionId)).deletedAt).toBeInstanceOf(Date);
  });
});
