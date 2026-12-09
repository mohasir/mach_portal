import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { products } from '../../../db/schema';
import { resetDb, seedTwoTenants, testDb, testUnitId, type TestTenant } from '../../../test/db';
import { ProductsRepository } from '../products.repository';
import { ProductsService } from '../products.service';

const notEnabled = { code: 'FORBIDDEN', cause: { code: 'FEATURE_NOT_ENABLED' } };

describe('product billing period', () => {
  let a: TestTenant;
  let b: TestTenant;
  let withAddon: ProductsService;
  let withoutAddon: ProductsService;
  let base: { name: string; isPremium: boolean; tiers: []; uomId: string };

  beforeEach(async () => {
    await resetDb();
    ({ a, b } = await seedTwoTenants());
    const repo = new ProductsRepository(testDb, a.id);
    withAddon = new ProductsService(repo, true, undefined, true, true);
    withoutAddon = new ProductsService(repo, true, undefined, true, false);
    base = { name: 'Redes sociales', isPremium: false, tiers: [], uomId: await testUnitId(a.id) };
  });

  it('stores and returns the periodicity with the add-on on', async () => {
    const created = await withAddon.createProduct({ ...base, billingPeriod: 'month' });
    expect(created).toMatchObject({ billingPeriod: 'month' });
  });

  it('rejects writing a periodicity with the add-on off', async () => {
    await expect(
      withoutAddon.createProduct({ ...base, billingPeriod: 'month' }),
    ).rejects.toMatchObject(notEnabled);
    expect(await testDb.select().from(products).where(eq(products.tenantId, a.id))).toEqual([]);
  });

  it('clears it with null and keeps it when omitted on update', async () => {
    const { id } = await withAddon.createProduct({ ...base, billingPeriod: 'quarter' });
    await expect(withAddon.updateProduct(id, base)).resolves.toMatchObject({
      billingPeriod: 'quarter',
    });
    await expect(
      withAddon.updateProduct(id, { ...base, billingPeriod: null }),
    ).resolves.toMatchObject({ billingPeriod: null });
  });

  it('still returns a stored periodicity once the add-on is off', async () => {
    const { id } = await withAddon.createProduct({ ...base, billingPeriod: 'year' });
    await expect(withoutAddon.updateProduct(id, base)).resolves.toMatchObject({
      billingPeriod: 'year',
    });
  });

  it('copies the periodicity when duplicating', async () => {
    const { id } = await withAddon.createProduct({ ...base, billingPeriod: 'week' });
    await expect(withAddon.duplicateProduct(id)).resolves.toMatchObject({ billingPeriod: 'week' });
  });

  it('does not reach the products of another organization', async () => {
    const { id } = await withAddon.createProduct({ ...base, billingPeriod: 'month' });
    const other = new ProductsService(
      new ProductsRepository(testDb, b.id),
      true,
      undefined,
      true,
      true,
    );
    await expect(other.updateProduct(id, { ...base, billingPeriod: null })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    const [row] = await testDb.select().from(products).where(eq(products.id, id));
    expect(row!.billingPeriod).toBe('month');
  });
});
