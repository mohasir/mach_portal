type CatalogItemState = { isActive: boolean; deletedAt: Date | string | null };

// Whether a product, group or option is still on offer. With `existingAt` (the creation date of a
// quote) an item deleted after that date counts too, so that quote keeps reading the same.
export function isCatalogItemOffered(item: CatalogItemState, existingAt?: Date | string): boolean {
  if (!item.isActive) return false;
  if (!item.deletedAt) return true;
  return existingAt !== undefined && new Date(item.deletedAt) > new Date(existingAt);
}
