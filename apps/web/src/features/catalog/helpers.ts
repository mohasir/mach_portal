import {
  isCatalogItemOffered,
  type BillingPeriod,
  type PriceTierInput,
  type UpdateProductInput,
} from '@repo/schemas';
import { fromPercent, toDisplayPercent } from '@/lib/utils/percent';
import type { Product } from './types';

export const ONE_OFF = 'oneOff';

export interface ProductFormValues {
  name: string;
  shortDescription?: string;
  longDescription?: string;
  isPremium: boolean;
  price?: number | null;
  uomId?: string;
  sku?: string | null;
  categoryId?: string | null;
  cost?: number | null;
  minQuantity: number;
  taxRatePercent?: number | null;
  taxExempt?: boolean;
  /** `ONE_OFF` is the form's stand-in for a product with no billing period. */
  billingPeriod?: BillingPeriod | typeof ONE_OFF;
}

/**
 * How the product form treats the internal cost. Editing needs read too: without it the stored
 * cost is unknown and saving the form would overwrite it blindly.
 */
export type CostFieldMode = 'edit' | 'read' | 'hidden';

export function costFieldMode({
  canRead,
  canUpdate,
}: {
  canRead: boolean;
  canUpdate: boolean;
}): CostFieldMode {
  if (!canRead) return 'hidden';
  return canUpdate ? 'edit' : 'read';
}

export interface CatalogFeatures {
  priceTiers: boolean;
  configurableOptions: boolean;
}

/** Product mutation input; `tiers` may be omitted to leave stored tiers untouched. */
export type ProductPayload = Omit<UpdateProductInput, 'tiers'> & { tiers?: PriceTierInput[] };

// The rate is stored with 5 decimals; dividing by 100 can leave float noise past them.
function taxPayload(values: ProductFormValues): Pick<ProductPayload, 'taxRate' | 'taxExempt'> {
  const taxExempt = values.taxExempt ?? false;
  if (taxExempt) return { taxRate: 0, taxExempt };
  if (values.taxRatePercent == null) return { taxExempt };
  return { taxRate: Math.round(fromPercent(values.taxRatePercent) * 100000) / 100000, taxExempt };
}

/**
 * Tax fields of the product form: the product's own, or the organization default on create. With
 * neither known the rate stays empty, and an empty rate is not sent, so the API applies the default.
 */
export function taxFormValues(
  product: { taxRate: number; taxExempt: boolean } | undefined,
  defaultTaxRate: number | undefined,
): Pick<ProductFormValues, 'taxRatePercent' | 'taxExempt'> {
  const rate = product?.taxRate ?? defaultTaxRate;
  return {
    taxRatePercent: rate === undefined ? undefined : toDisplayPercent(rate),
    taxExempt: product?.taxExempt ?? false,
  };
}

const blankToUndefined = (value: string | undefined) => (value?.trim() ? value : undefined);

export type DetailTab = 'details' | 'prices';

export function buildProductPayload(
  values: ProductFormValues,
  {
    tiers,
    priceTiersEnabled,
    unitsEnabled = true,
    costMode = 'hidden',
    recurringEnabled = false,
  }: {
    tiers: PriceTierInput[];
    priceTiersEnabled: boolean;
    unitsEnabled?: boolean;
    costMode?: CostFieldMode;
    recurringEnabled?: boolean;
  },
): ProductPayload {
  return {
    name: values.name,
    shortDescription: blankToUndefined(values.shortDescription),
    longDescription: blankToUndefined(values.longDescription),
    isPremium: values.isPremium ?? false,
    price: values.price ?? null,
    // Without the units add-on the API keeps the stored unit (or the default one on create).
    ...(unitsEnabled ? { uomId: values.uomId } : {}),
    // Without the recurringServices add-on the API keeps the stored period.
    ...(recurringEnabled
      ? {
          billingPeriod:
            !values.billingPeriod || values.billingPeriod === ONE_OFF ? null : values.billingPeriod,
        }
      : {}),
    sku: values.sku ?? null,
    categoryId: values.categoryId ?? null,
    minQuantity: values.minQuantity,
    ...taxPayload(values),
    // Stored tiers are kept untouched while the add-on is off; the API rejects any tiers then.
    ...(priceTiersEnabled ? { tiers } : {}),
    // The API rejects a cost from a caller who may not edit it; omitted keeps the stored one.
    ...(costMode === 'edit' ? { cost: values.cost ?? null } : {}),
  };
}

/** Filter value for the products that have no category. */
export const NO_CATEGORY = 'none';

export function filterByCategory<T extends { categoryId: string | null }>(
  products: readonly T[],
  filter: string | undefined,
): T[] {
  if (!filter) return [...products];
  if (filter === NO_CATEGORY) return products.filter((p) => p.categoryId === null);
  return products.filter((p) => p.categoryId === filter);
}

/** Categories to filter the catalog by: the active ones and those its products still have. */
export function categoryFilterOptions(
  products: readonly { category: { id: string; name: string } | null }[],
  active: readonly { id: string; name: string }[],
): { value: string; label: string }[] {
  const byId = new Map<string, string>();
  for (const category of active) byId.set(category.id, category.name);
  for (const { category } of products) if (category) byId.set(category.id, category.name);
  return [...byId]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Full order after dragging inside a filtered list: the visible products take, in their new
 * order, the positions they already held, and the hidden ones stay where they were.
 */
export function mergeReorder(allIds: readonly string[], visibleIds: readonly string[]): string[] {
  const visible = new Set(visibleIds);
  const next = [...visibleIds];
  return allIds.map((id) => (visible.has(id) ? next.shift()! : id));
}

export function getDetailTabs({ priceTiers, configurableOptions }: CatalogFeatures): DetailTab[] {
  return [
    ...(configurableOptions ? (['details'] as const) : []),
    ...(priceTiers ? (['prices'] as const) : []),
  ];
}

export const isNotQuotable = (product: { quotable: boolean }) => !product.quotable;

export const getNotQuotableHintKey = (priceTiersEnabled: boolean) =>
  priceTiersEnabled ? 'product.notQuotable.hintPriceOrTiers' : 'product.notQuotable.hintFixedPrice';

const ADVANCED_FIELDS: readonly string[] = [
  'longDescription',
  'sku',
  'minQuantity',
  'cost',
  'taxRatePercent',
  'taxExempt',
  'isPremium',
] satisfies (keyof ProductFormValues)[];

/** Whether a failed submit has an error the closed "advanced options" would hide. */
export const hasAdvancedFieldError = (errorFields: { name: (string | number)[] }[]) =>
  errorFields.some(({ name }) => ADVANCED_FIELDS.includes(String(name[0])));

/**
 * The product as one quote line reads it: the groups and options on offer, plus whatever the line
 * already holds. `existingAt` also keeps what was deleted after the quote was created.
 */
export function productForLine(
  product: Product,
  selectedIds: readonly string[],
  existingAt?: Date | string,
): Product {
  const selected = new Set(selectedIds);
  return {
    ...product,
    optionGroups: product.optionGroups.flatMap((group) => {
      const groupOffered = isCatalogItemOffered(group, existingAt);
      const options = group.options.filter(
        (option) =>
          selected.has(option.id) || (groupOffered && isCatalogItemOffered(option, existingAt)),
      );
      return groupOffered || options.length > 0 ? [{ ...group, options }] : [];
    }),
  };
}

export type RetireChoice = 'disable' | 'delete';

/** What removing a catalog item can mean for this user: deactivating it, deleting it or both. */
export function retireChoices({
  isActive,
  canDisable,
  canDelete,
}: {
  isActive: boolean;
  canDisable: boolean;
  canDelete: boolean;
}): RetireChoice[] {
  const choices: RetireChoice[] = [];
  if (isActive && canDisable) choices.push('disable');
  if (canDelete) choices.push('delete');
  return choices;
}

export const retireLabelKey = (choices: RetireChoice[]) =>
  choices.length > 1
    ? 'retire.title'
    : choices[0] === 'delete'
      ? 'actions.delete'
      : 'actions.deactivate';

/** The groups of a product that still ask for a choice. Mirrors the API's pending-selection rule. */
export const groupsToSelect = (product: Product) =>
  product.optionGroups.filter(
    (group) =>
      group.selectionType === 'select' &&
      isCatalogItemOffered(group) &&
      (group.options.length === 0 || group.options.some((option) => !option.deletedAt)),
  );
