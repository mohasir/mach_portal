import { and, asc, eq, max, ne, sql, type SQL, isNull, inArray } from 'drizzle-orm';
import type {
  CreateOptionGroupInput,
  CreateOptionInput,
  CreateProductInput,
  PriceTierInput,
  UpdateOptionGroupInput,
  UpdateOptionInput,
} from '@repo/schemas';
import { NEUTRAL_UNIT_CODE } from '@repo/schemas';
import type { Executor, Tx } from '../../db';
import { tenantEq } from '../../lib/tenancy/tenantEq';
import {
  appSettings,
  options,
  optionGroups,
  productCategories,
  productPriceTiers,
  products,
  unitsOfMeasure,
} from '../../db/schema';
import { ProductImagesRepository } from './products.images.repository';
import {
  categoryRefColumns,
  productCostColumns,
  publicOptionColumns,
  publicOptionGroupColumns,
  publicProductColumns,
  publicTierColumns,
  unitRefColumns,
  type CategoriesById,
  type UnitsById,
} from './products.resource';

// The cost is selected only when the caller states it may read it; every read defaults to
// leaving it out.
const productColumns = (withCost: boolean) =>
  withCost ? productCostColumns : publicProductColumns;

// `tiers` left undefined keeps the stored tiers; an array (even empty) replaces them.
export type ProductWriteInput = Omit<CreateProductInput, 'tiers'> & { tiers?: PriceTierInput[] };

const liveProduct = isNull(products.deletedAt);
const liveGroup = isNull(optionGroups.deletedAt);
const liveOption = isNull(options.deletedAt);

// The database clock, so the date compares with `quotes.created_at` and is the same for every row
// of one cascade.
const deletedNow = { deletedAt: sql`now()` };

export class ProductsRepository {
  private images: ProductImagesRepository;

  constructor(
    private db: Executor,
    private tenantId: string,
  ) {
    this.images = new ProductImagesRepository(db, tenantId);
  }

  async findTree(includeInactive: boolean, withCost = false, includeDeleted = false) {
    const activeOnly = (col: SQL | undefined) => (includeInactive ? undefined : col);
    const liveOnly = (col: SQL | undefined) => (includeDeleted ? undefined : col);
    const productWhere = and(
      tenantEq(products, this.tenantId),
      liveOnly(liveProduct),
      activeOnly(eq(products.isActive, true)),
    );
    const tierWhere = tenantEq(productPriceTiers, this.tenantId);
    const groupWhere = and(
      tenantEq(optionGroups, this.tenantId),
      liveOnly(liveGroup),
      activeOnly(eq(optionGroups.isActive, true)),
    );
    const optionWhere = and(
      tenantEq(options, this.tenantId),
      liveOnly(liveOption),
      activeOnly(eq(options.isActive, true)),
    );

    const [productRows, tierRows, groupRows, optionRows, units, categories, images] =
      await Promise.all([
        this.db
          .select(productColumns(withCost))
          .from(products)
          .where(productWhere)
          .orderBy(asc(products.sortOrder)),
        this.db
          .select(publicTierColumns)
          .from(productPriceTiers)
          .where(tierWhere)
          .orderBy(asc(productPriceTiers.sortOrder)),
        this.db
          .select(publicOptionGroupColumns)
          .from(optionGroups)
          .where(groupWhere)
          .orderBy(asc(optionGroups.sortOrder)),
        this.db
          .select(publicOptionColumns)
          .from(options)
          .where(optionWhere)
          .orderBy(asc(options.sortOrder)),
        this.findUnits(),
        this.findCategories(),
        this.images.listAll(),
      ]);

    return {
      productRows,
      tierRows,
      groupRows,
      optionRows,
      lookups: { units, categories, images },
    };
  }

  // Every unit of the tenant, inactive ones included: a product may keep a unit disabled later.
  // The unit new products take when the organization cannot choose one.
  findDefaultUnit() {
    return this.db
      .select({ id: unitsOfMeasure.id })
      .from(unitsOfMeasure)
      .where(
        and(eq(unitsOfMeasure.code, NEUTRAL_UNIT_CODE), tenantEq(unitsOfMeasure, this.tenantId)),
      )
      .limit(1)
      .then((rows) => rows[0]);
  }

  async findUnits(): Promise<UnitsById> {
    const rows = await this.db
      .select(unitRefColumns)
      .from(unitsOfMeasure)
      .where(tenantEq(unitsOfMeasure, this.tenantId));
    return new Map(rows.map((row) => [row.id, row]));
  }

  // Every category of the tenant, inactive ones included: a product keeps a category disabled later.
  async findCategories(): Promise<CategoriesById> {
    const rows = await this.db
      .select(categoryRefColumns)
      .from(productCategories)
      .where(tenantEq(productCategories, this.tenantId));
    return new Map(rows.map((row) => [row.id, row]));
  }

  findProductImages(productId: string) {
    return this.images.listByProduct(productId);
  }

  findCategory(id: string) {
    return this.db
      .select(categoryRefColumns)
      .from(productCategories)
      .where(and(eq(productCategories.id, id), tenantEq(productCategories, this.tenantId)))
      .limit(1)
      .then((r) => r[0]);
  }

  // Case-insensitive, like the unique index on (tenant_id, lower(sku)).
  findProductBySku(sku: string, excludeId?: string) {
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          sql`lower(${products.sku}) = lower(${sku})`,
          tenantEq(products, this.tenantId),
          liveProduct,
          excludeId ? ne(products.id, excludeId) : undefined,
        ),
      )
      .limit(1)
      .then((r) => r[0]);
  }

  findUnit(id: string) {
    return this.db
      .select({ ...unitRefColumns, isActive: unitsOfMeasure.isActive })
      .from(unitsOfMeasure)
      .where(and(eq(unitsOfMeasure.id, id), tenantEq(unitsOfMeasure, this.tenantId)))
      .limit(1)
      .then((r) => r[0]);
  }

  async findPricesTree(withCost = false) {
    const [productRows, tierRows, units, categories, images] = await Promise.all([
      this.db
        .select(productColumns(withCost))
        .from(products)
        .where(and(tenantEq(products, this.tenantId), liveProduct))
        .orderBy(asc(products.sortOrder)),
      this.db
        .select(publicTierColumns)
        .from(productPriceTiers)
        .where(tenantEq(productPriceTiers, this.tenantId))
        .orderBy(asc(productPriceTiers.sortOrder)),
      this.findUnits(),
      this.findCategories(),
      this.images.listAll(),
    ]);

    return { productRows, tierRows, lookups: { units, categories, images } };
  }

  findProductByName(name: string) {
    return this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.name, name), tenantEq(products, this.tenantId), liveProduct))
      .limit(1)
      .then((r) => r[0]);
  }

  findProductById(id: string) {
    return this.db
      .select({
        id: products.id,
        name: products.name,
        uomId: products.uomId,
        categoryId: products.categoryId,
      })
      .from(products)
      .where(and(eq(products.id, id), tenantEq(products, this.tenantId), liveProduct))
      .limit(1)
      .then((r) => r[0]);
  }

  private async replaceTiers(tx: Tx, productId: string, tiers: PriceTierInput[]) {
    await tx
      .delete(productPriceTiers)
      .where(
        and(eq(productPriceTiers.productId, productId), tenantEq(productPriceTiers, this.tenantId)),
      );
    if (tiers.length > 0) {
      await tx.insert(productPriceTiers).values(
        tiers.map((tier, index) => ({
          productId,
          quantity: tier.quantity,
          price: tier.price,
          sortOrder: index,
          tenantId: this.tenantId,
        })),
      );
    }
  }

  // The rate a product starts with when created without one; 0 before settings are saved once.
  async findDefaultTaxRate(): Promise<number> {
    const [row] = await this.db
      .select({ defaultTaxRate: appSettings.defaultTaxRate })
      .from(appSettings)
      .where(tenantEq(appSettings, this.tenantId))
      .limit(1);
    return row?.defaultTaxRate ?? 0;
  }

  createProduct(data: ProductWriteInput & { uomId: string; taxRate: number }, withCost = false) {
    return this.db.transaction(async (tx) => {
      const [product] = await tx
        .insert(products)
        .values({
          name: data.name,
          shortDescription: data.shortDescription ?? null,
          longDescription: data.longDescription ?? null,
          isPremium: data.isPremium,
          price: data.price ?? null,
          uomId: data.uomId,
          categoryId: data.categoryId ?? null,
          sku: data.sku ?? null,
          cost: data.cost ?? null,
          ...(data.minQuantity !== undefined && { minQuantity: data.minQuantity }),
          taxRate: data.taxRate,
          taxExempt: data.taxExempt ?? false,
          billingPeriod: data.billingPeriod ?? null,
          tenantId: this.tenantId,
        })
        .returning(productColumns(withCost));
      if (data.tiers) await this.replaceTiers(tx, product!.id, data.tiers);
      return product!;
    });
  }

  // The SKU identifies one product, so the copy starts without one.
  duplicateProduct(id: string, name: string, withCost = false) {
    return this.db.transaction(async (tx) => {
      const [source] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), tenantEq(products, this.tenantId), liveProduct));
      if (!source) return undefined;

      const [last] = await tx
        .select({ value: max(products.sortOrder) })
        .from(products)
        .where(tenantEq(products, this.tenantId));
      const [copy] = await tx
        .insert(products)
        .values({
          name,
          shortDescription: source.shortDescription,
          longDescription: source.longDescription,
          isPremium: source.isPremium,
          price: source.price,
          uomId: source.uomId,
          categoryId: source.categoryId,
          cost: source.cost,
          minQuantity: source.minQuantity,
          taxRate: source.taxRate,
          taxExempt: source.taxExempt,
          billingPeriod: source.billingPeriod,
          isActive: true,
          sortOrder: (last?.value ?? -1) + 1,
          tenantId: this.tenantId,
        })
        .returning(productColumns(withCost));

      const tiers = await tx
        .select()
        .from(productPriceTiers)
        .where(
          and(eq(productPriceTiers.productId, id), tenantEq(productPriceTiers, this.tenantId)),
        );
      if (tiers.length > 0) {
        await tx.insert(productPriceTiers).values(
          tiers.map((tier) => ({
            productId: copy!.id,
            quantity: tier.quantity,
            price: tier.price,
            sortOrder: tier.sortOrder,
            tenantId: this.tenantId,
          })),
        );
      }

      const groups = await tx
        .select()
        .from(optionGroups)
        .where(
          and(eq(optionGroups.productId, id), tenantEq(optionGroups, this.tenantId), liveGroup),
        );
      for (const group of groups) {
        const [groupCopy] = await tx
          .insert(optionGroups)
          .values({
            productId: copy!.id,
            label: group.label,
            selectionType: group.selectionType,
            maxSelect: group.maxSelect,
            isActive: group.isActive,
            sortOrder: group.sortOrder,
            tenantId: this.tenantId,
          })
          .returning({ id: optionGroups.id });
        const groupOptions = await tx
          .select()
          .from(options)
          .where(
            and(eq(options.optionGroupId, group.id), tenantEq(options, this.tenantId), liveOption),
          );
        if (groupOptions.length > 0) {
          await tx.insert(options).values(
            groupOptions.map((option) => ({
              optionGroupId: groupCopy!.id,
              name: option.name,
              description: option.description,
              isActive: option.isActive,
              sortOrder: option.sortOrder,
              tenantId: this.tenantId,
            })),
          );
        }
      }

      return copy!;
    });
  }

  updateProduct(id: string, data: ProductWriteInput, withCost = false) {
    return this.db.transaction(async (tx) => {
      const [product] = await tx
        .update(products)
        .set({
          name: data.name,
          shortDescription: data.shortDescription ?? null,
          longDescription: data.longDescription ?? null,
          isPremium: data.isPremium,
          uomId: data.uomId,
          // Omitted keeps the stored value; an explicit null clears it.
          ...(data.price !== undefined && { price: data.price }),
          ...(data.sku !== undefined && { sku: data.sku }),
          ...(data.cost !== undefined && { cost: data.cost }),
          ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
          ...(data.minQuantity !== undefined && { minQuantity: data.minQuantity }),
          ...(data.taxRate !== undefined && { taxRate: data.taxRate }),
          ...(data.taxExempt !== undefined && { taxExempt: data.taxExempt }),
          ...(data.billingPeriod !== undefined && { billingPeriod: data.billingPeriod }),
        })
        .where(and(eq(products.id, id), tenantEq(products, this.tenantId), liveProduct))
        .returning(productColumns(withCost));
      if (!product) return undefined;
      if (data.tiers) await this.replaceTiers(tx, id, data.tiers);
      return product;
    });
  }

  findTierQuantities(productId: string) {
    return this.db
      .select({ quantity: productPriceTiers.quantity })
      .from(productPriceTiers)
      .where(
        and(eq(productPriceTiers.productId, productId), tenantEq(productPriceTiers, this.tenantId)),
      );
  }

  updateTiers(id: string, tiers: PriceTierInput[], withCost = false) {
    return this.db.transaction(async (tx) => {
      const [product] = await tx
        .select(productColumns(withCost))
        .from(products)
        .where(and(eq(products.id, id), tenantEq(products, this.tenantId), liveProduct));
      if (!product) return undefined;
      await this.replaceTiers(tx, id, tiers);
      const tierRows = await tx
        .select(publicTierColumns)
        .from(productPriceTiers)
        .where(and(eq(productPriceTiers.productId, id), tenantEq(productPriceTiers, this.tenantId)))
        .orderBy(asc(productPriceTiers.sortOrder));
      return { product, tierRows };
    });
  }

  setProductActive(id: string, isActive: boolean, withCost = false) {
    return this.db
      .update(products)
      .set({ isActive })
      .where(and(eq(products.id, id), tenantEq(products, this.tenantId), liveProduct))
      .returning(productColumns(withCost))
      .then((r) => r[0]);
  }

  softDeleteProduct(id: string) {
    return this.db.transaction(async (tx) => {
      const [product] = await tx
        .update(products)
        .set(deletedNow)
        .where(and(eq(products.id, id), tenantEq(products, this.tenantId), liveProduct))
        .returning({ id: products.id });
      if (!product) return undefined;
      const groups = await tx
        .select({ id: optionGroups.id })
        .from(optionGroups)
        .where(and(eq(optionGroups.productId, id), tenantEq(optionGroups, this.tenantId)));
      if (groups.length === 0) return product;
      const groupIds = groups.map((group) => group.id);
      await tx
        .update(options)
        .set(deletedNow)
        .where(
          and(
            inArray(options.optionGroupId, groupIds),
            tenantEq(options, this.tenantId),
            liveOption,
          ),
        );
      await tx
        .update(optionGroups)
        .set(deletedNow)
        .where(
          and(inArray(optionGroups.id, groupIds), tenantEq(optionGroups, this.tenantId), liveGroup),
        );
      return product;
    });
  }

  async reorderProducts(ids: string[]) {
    await this.db.transaction(async (tx) => {
      await Promise.all(
        ids.map((id, index) =>
          tx
            .update(products)
            .set({ sortOrder: index })
            .where(and(eq(products.id, id), tenantEq(products, this.tenantId), liveProduct)),
        ),
      );
    });
  }

  // The DB does not validate the tenant on foreign keys, so the parent is resolved first.
  async createOptionGroup(data: CreateOptionGroupInput) {
    const [parent] = await this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, data.productId), tenantEq(products, this.tenantId), liveProduct));
    if (!parent) return undefined;
    const [group] = await this.db
      .insert(optionGroups)
      .values({
        productId: data.productId,
        label: data.label,
        selectionType: data.selectionType,
        maxSelect: data.maxSelect ?? null,
        tenantId: this.tenantId,
      })
      .returning(publicOptionGroupColumns);
    return group!;
  }

  updateOptionGroup(id: string, data: UpdateOptionGroupInput) {
    return this.db
      .update(optionGroups)
      .set({
        label: data.label,
        selectionType: data.selectionType,
        maxSelect: data.maxSelect ?? null,
      })
      .where(and(eq(optionGroups.id, id), tenantEq(optionGroups, this.tenantId), liveGroup))
      .returning(publicOptionGroupColumns)
      .then((r) => r[0]);
  }

  softDeleteOptionGroup(id: string) {
    return this.db.transaction(async (tx) => {
      const [group] = await tx
        .update(optionGroups)
        .set(deletedNow)
        .where(and(eq(optionGroups.id, id), tenantEq(optionGroups, this.tenantId), liveGroup))
        .returning({ id: optionGroups.id });
      if (!group) return undefined;
      await tx
        .update(options)
        .set(deletedNow)
        .where(and(eq(options.optionGroupId, id), tenantEq(options, this.tenantId), liveOption));
      return group;
    });
  }

  setOptionGroupActive(id: string, isActive: boolean) {
    return this.db
      .update(optionGroups)
      .set({ isActive })
      .where(and(eq(optionGroups.id, id), tenantEq(optionGroups, this.tenantId), liveGroup))
      .returning(publicOptionGroupColumns)
      .then((r) => r[0]);
  }

  async reorderOptionGroups(ids: string[]) {
    await this.db.transaction(async (tx) => {
      await Promise.all(
        ids.map((id, index) =>
          tx
            .update(optionGroups)
            .set({ sortOrder: index })
            .where(and(eq(optionGroups.id, id), tenantEq(optionGroups, this.tenantId), liveGroup)),
        ),
      );
    });
  }

  async createOption(data: CreateOptionInput) {
    const [parent] = await this.db
      .select({ id: optionGroups.id })
      .from(optionGroups)
      .where(
        and(
          eq(optionGroups.id, data.optionGroupId),
          tenantEq(optionGroups, this.tenantId),
          liveGroup,
        ),
      );
    if (!parent) return undefined;
    const [option] = await this.db
      .insert(options)
      .values({
        optionGroupId: data.optionGroupId,
        name: data.name,
        description: data.description ?? null,
        tenantId: this.tenantId,
      })
      .returning(publicOptionColumns);
    return option!;
  }

  updateOption(id: string, data: UpdateOptionInput) {
    return this.db
      .update(options)
      .set({ name: data.name, description: data.description ?? null })
      .where(and(eq(options.id, id), tenantEq(options, this.tenantId), liveOption))
      .returning(publicOptionColumns)
      .then((r) => r[0]);
  }

  softDeleteOption(id: string) {
    return this.db
      .update(options)
      .set(deletedNow)
      .where(and(eq(options.id, id), tenantEq(options, this.tenantId), liveOption))
      .returning({ id: options.id })
      .then((r) => r[0]);
  }

  setOptionActive(id: string, isActive: boolean) {
    return this.db
      .update(options)
      .set({ isActive })
      .where(and(eq(options.id, id), tenantEq(options, this.tenantId), liveOption))
      .returning(publicOptionColumns)
      .then((r) => r[0]);
  }

  async reorderOptions(ids: string[]) {
    await this.db.transaction(async (tx) => {
      await Promise.all(
        ids.map((id, index) =>
          tx
            .update(options)
            .set({ sortOrder: index })
            .where(and(eq(options.id, id), tenantEq(options, this.tenantId), liveOption)),
        ),
      );
    });
  }
}
