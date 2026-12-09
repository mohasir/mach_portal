import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductsRepository } from '../products.repository';
import { ProductsService } from '../products.service';

const unit = {
  id: 'u1',
  name: 'Persona',
  pluralName: 'Personas',
  code: 'pers',
  dimension: 'quantity' as const,
  isActive: true,
};

const copy = {
  id: 'new-id',
  name: 'Barra (copia)',
  shortDescription: null,
  longDescription: null,
  isPremium: false,
  isActive: true,
  sortOrder: 3,
  price: null,
  uomId: 'u1',
  categoryId: null,
  sku: null,
  minQuantity: 1,
};

function makeRepo() {
  return {
    softDeleteProduct: vi.fn().mockResolvedValue({ id: 'p-1' }),
    softDeleteOptionGroup: vi.fn().mockResolvedValue({ id: 'grp-1' }),
    softDeleteOption: vi.fn().mockResolvedValue({ id: 'opt-1' }),
    findProductById: vi.fn().mockResolvedValue({ id: 'id-1', name: 'Barra' }),
    findProductByName: vi.fn().mockResolvedValue(undefined),
    duplicateProduct: vi.fn().mockResolvedValue(copy),
    findTierQuantities: vi.fn().mockResolvedValue([]),
    findUnit: vi.fn().mockResolvedValue(unit),
    findProductImages: vi.fn().mockResolvedValue([]),
  };
}

describe('ProductsService.duplicateProduct', () => {
  let repo: ReturnType<typeof makeRepo>;
  let service: ProductsService;

  beforeEach(() => {
    repo = makeRepo();
    service = new ProductsService(repo as unknown as ProductsRepository, true);
  });

  it('names the copy after the source with a "copia" suffix', async () => {
    await expect(service.duplicateProduct('id-1')).resolves.toMatchObject({ id: 'new-id' });
    expect(repo.duplicateProduct).toHaveBeenCalledWith('id-1', 'Barra (copia)', false);
  });

  it('increments the suffix while the name is taken', async () => {
    repo.findProductByName
      .mockResolvedValueOnce({ id: 'a' })
      .mockResolvedValueOnce({ id: 'b' })
      .mockResolvedValueOnce(undefined);
    await service.duplicateProduct('id-1');
    expect(repo.duplicateProduct).toHaveBeenCalledWith('id-1', 'Barra (copia 3)', false);
  });

  it('rejects an unknown product', async () => {
    repo.findProductById.mockResolvedValue(undefined);
    await expect(service.duplicateProduct('nope')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      cause: { code: 'PRODUCT_NOT_FOUND' },
    });
    expect(repo.duplicateProduct).not.toHaveBeenCalled();
  });
});

describe('ProductsService delete', () => {
  let repo: ReturnType<typeof makeRepo>;
  let service: ProductsService;

  beforeEach(() => {
    repo = makeRepo();
    service = new ProductsService(repo as unknown as ProductsRepository, true);
  });

  it.each([
    ['deleteProduct', 'softDeleteProduct', 'PRODUCT_NOT_FOUND'],
    ['deleteOptionGroup', 'softDeleteOptionGroup', 'OPTION_GROUP_NOT_FOUND'],
    ['deleteOption', 'softDeleteOption', 'OPTION_NOT_FOUND'],
  ] as const)('%s answers NOT_FOUND when nothing was marked', async (method, write, code) => {
    repo[write].mockResolvedValue(undefined);
    await expect(service[method]('nope')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      cause: { code },
    });
  });
});

describe('ProductsService price and quotable', () => {
  const row = {
    id: 'p1',
    name: 'Barra',
    shortDescription: null,
    longDescription: null,
    isPremium: false,
    isActive: true,
    sortOrder: 0,
    price: null as number | null,
    uomId: 'u1',
    categoryId: null,
    sku: null,
    minQuantity: 1,
  };
  const tier = { id: 't1', productId: 'p1', quantity: 30, price: 1000, sortOrder: 0 };
  const emptyTree = {
    groupRows: [],
    optionRows: [],
    lookups: { units: new Map([['u1', unit]]), categories: new Map(), images: new Map() },
  };

  it('exposes price and quotable on the catalog, keeping stored tiers with the add-on off', async () => {
    const repo = {
      findTree: vi.fn().mockResolvedValue({
        productRows: [
          { ...row, id: 'p1' },
          { ...row, id: 'p2', price: 5 },
          { ...row, id: 'p3' },
        ],
        tierRows: [tier, { ...tier, id: 't2', productId: 'p3' }],
        ...emptyTree,
      }),
      findUsage: vi.fn().mockResolvedValue({ optionIds: new Set(), groupIds: new Set() }),
    };
    const off = await new ProductsService(repo as unknown as ProductsRepository, false).catalog(
      true,
    );
    expect(off.map((p) => [p.price, p.quotable])).toEqual([
      [null, false],
      [5, true],
      [null, false],
    ]);
    expect(off[0]!.priceTiers).toHaveLength(1);

    const on = await new ProductsService(repo as unknown as ProductsRepository, true).catalog(true);
    expect(on.map((p) => p.quotable)).toEqual([true, true, true]);
  });

  it('computes quotable on a written product from its stored tiers', async () => {
    const repo = {
      findProductByName: vi.fn().mockResolvedValue(undefined),
      createProduct: vi.fn().mockResolvedValue(row),
      findDefaultTaxRate: vi.fn().mockResolvedValue(0),
      findTierQuantities: vi.fn().mockResolvedValue([{ quantity: 1 }, { quantity: 2 }]),
      findUnit: vi.fn().mockResolvedValue(unit),
      findProductImages: vi.fn().mockResolvedValue([]),
    };
    const input = { name: 'Barra', isPremium: false, tiers: [], uomId: 'u1' };
    const withTiers = new ProductsService(repo as unknown as ProductsRepository, true);
    await expect(withTiers.createProduct(input)).resolves.toMatchObject({
      price: null,
      quotable: true,
    });
    const without = new ProductsService(repo as unknown as ProductsRepository, false);
    await expect(without.createProduct(input)).resolves.toMatchObject({ quotable: false });
  });
});

describe('ProductsService billingPeriod add-on gate', () => {
  const notEnabled = {
    code: 'FORBIDDEN',
    cause: { code: 'FEATURE_NOT_ENABLED' },
  };
  const makeService = (recurringActive: boolean) => {
    const repo = makeRepo();
    const service = new ProductsService(
      repo as unknown as ProductsRepository,
      true,
      undefined,
      true,
      recurringActive,
    );
    return { repo, service };
  };
  const input = { name: 'Redes', isPremium: false, tiers: [], billingPeriod: 'month' as const };

  it('rejects writing a periodicity without the add-on', async () => {
    const { service } = makeService(false);
    await expect(service.updateProduct('id-1', input)).rejects.toMatchObject(notEnabled);
    await expect(service.createProduct(input)).rejects.toMatchObject(notEnabled);
  });

  it('does not gate an omitted periodicity', async () => {
    const { repo, service } = makeService(false);
    const { billingPeriod: _omit, ...withoutPeriod } = input;
    Object.assign(repo, {
      updateProduct: vi.fn().mockResolvedValue({ ...copy, id: 'id-1' }),
      findProductImages: vi.fn().mockResolvedValue([]),
    });
    await expect(service.updateProduct('id-1', withoutPeriod)).resolves.toMatchObject({
      id: 'id-1',
    });
  });
});
