# Eliminar productos, grupos y opciones: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user choose between deactivating and (logically) deleting a product, option group or option, without breaking quotes, events or invoices that use it.

**Architecture:** A `deleted_at` column on `products`, `option_groups` and `options`. Every catalog write and listing ignores deleted rows; only the quote/event screens and the quote PDF ask for them. One shared rule (`isCatalogItemOffered`) decides what is still offered, in API and web.

**Tech Stack:** Drizzle + Postgres (RLS), tRPC v11, Next 15, AntD v6, Tailwind v4, i18next, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-eliminar-catalogo-design.md`

## Global Constraints

- Read `docs/backend/architecture.md` / `docs/frontend/architecture.md` before touching that app. Every query keeps `tenantEq`.
- No restore, no physical delete. Delete never changes `is_active`.
- Permissions: `product.delete` and `product_option.delete`, both already granted. No permission migration.
- Writes over deleted or foreign rows answer `PRODUCT_NOT_FOUND`, `OPTION_GROUP_NOT_FOUND`, `OPTION_NOT_FOUND`.
- Mobile-first; no inline styles or hex colors; lucide icons for new UI; no `uppercase`; copy in `es` and `en`.
- Code comments in English, only for the "why".
- **Never commit without explicit user OK**; no attribution lines. Each "Checkpoint" step leaves changes uncommitted unless the user says otherwise. The tree already holds other uncommitted work: never `git add -A`.
- Never read `.env`, never start servers, never migrate a real database.
- Per task run only its tests; full suites only in Task 5.
- Integration command (from `apps/api`), referred to below as `INT <pattern>`:
  `TEST_DATABASE_URL="postgres://$(docker exec postgres-local printenv POSTGRES_USER || echo postgres):$(docker exec postgres-local printenv POSTGRES_PASSWORD)@localhost:5432/mach_test" pnpm exec vitest run --config vitest.int.config.ts <pattern> 2>&1 | sed -E 's#postgres(ql)?://[^ ]+#<url>#g'`

## Review Focus

1. Re-saving a quote that holds a deleted product, without touching that line: it saves; changing the line is rejected (Task 3).
2. Saving event selections when a chosen option was deleted: the choice survives unless unchecked (Task 3).
3. Deleting a product whose group was deleted earlier: the group keeps its original date, or older PDFs change (Task 2).
4. Uploading an image or editing price tiers of a deleted product (stale tab): "not found", nothing written (Task 2).
5. Deleting a product with the options module off: its groups and options are deleted too (Task 2).

---

### Task 1: `deleted_at` and partial unique indexes

**Files:**
- Modify: `apps/api/src/db/schema/catalog.ts`
- Create: `apps/api/drizzle/0026_catalog_soft_delete.sql` (+ `drizzle/meta`, generated)
- Test: `apps/api/src/db/scripts/test/migration.0026.int.test.ts`

**Interfaces:**
- Produces: `products.deletedAt`, `optionGroups.deletedAt`, `options.deletedAt` = `timestamp('deleted_at')` (nullable, same type as `quotes.createdAt`).

- [ ] **Step 1: Write the failing test** (same style as `migration.0024.int.test.ts`)
  - `adds a nullable deleted_at to the three catalog tables`: `information_schema.columns` reports `is_nullable = 'YES'` for each.
  - `lets a deleted product free its name and SKU`: insert product `A` / SKU `x-1`, set `deleted_at`, inserting `A` / `X-1` again succeeds.
  - `still rejects duplicates among live products`: a third insert of `A` fails with constraint `products_tenant_name_unique`; same SKU with another name fails with `products_tenant_sku_uidx`.
- [ ] **Step 2:** `INT migration.0026` → FAIL (column missing).
- [ ] **Step 3: Change the schema.** `unique('products_tenant_name_unique')` becomes `uniqueIndex('products_tenant_name_unique').on(tenantId, name).where(deleted_at IS NULL)`; the SKU index predicate becomes `sku IS NOT NULL AND deleted_at IS NULL`. Keep both names (`rethrowUniqueViolation` matches on them).
- [ ] **Step 4:** `pnpm --filter api db:generate --name catalog_soft_delete`. Review the SQL: only three `ADD COLUMN`, one `DROP CONSTRAINT`, one `DROP INDEX`, two `CREATE UNIQUE INDEX`.
- [ ] **Step 5:** `INT migration.0026` and `pnpm --filter api exec vitest run migrationJournal` → PASS.
- [ ] **Step 6: Checkpoint** (`feat: catalog soft-delete columns`).

### Task 2: Delete in cascade and hide deleted rows

**Files:**
- Modify: `apps/api/src/modules/products/{products.repository,products.service,products.router,products.resource,products.images.repository}.ts`
- Modify: `apps/api/src/modules/console/summary/summary.repository.ts` (product count excludes deleted)
- Test: create `apps/api/src/modules/products/test/products.delete.int.test.ts`; update `products.service.test.ts`, `products.permissions.test.ts`

**Interfaces:**
- Consumes: Task 1 columns.
- Produces:
  - `ProductsRepository.findTree(includeInactive: boolean, withCost = false, includeDeleted = false)`
  - `softDeleteProduct(id)`, `softDeleteOptionGroup(id)`, `softDeleteOption(id)`: each returns `{ id } | undefined`
  - `ProductsService.deleteProduct(id)`, `deleteOptionGroup(id)`, `deleteOption(id)`: return `{ id }`
  - tRPC `products.delete({ id })`; `products.catalog({ includeInactive?, includeDeleted? })` (`includeDeleted` default `false`)
  - `deletedAt: Date | null` in the product, group and option resources

- [ ] **Step 1: Write the failing tests** in `products.delete.int.test.ts`
  - `deleting a product marks it, its groups and options with one timestamp and keeps isActive`
  - `deleting a group marks its options only`
  - `a cascade keeps the date of rows already deleted` (Review Focus 3)
  - `deleting twice answers NOT_FOUND and keeps the first date`
  - `another tenant cannot delete it`: `*_NOT_FOUND`, row untouched
  - `list, catalog and pricesList omit deleted rows; catalog with includeDeleted returns them`
  - `update, enable, disable, duplicate, updateTiers and image upload on a deleted product answer PRODUCT_NOT_FOUND` (Review Focus 4)
  - `createOptionGroup on a deleted product and createOption on a deleted group answer NOT_FOUND`
  - `update, enable and disable of a deleted group or option answer NOT_FOUND`
  - `duplicate skips deleted groups and options`
  - `a new product can reuse the name and SKU of a deleted one`
  - `deletes groups and options even without configurableOptions` (Review Focus 5)
  - `a used option can be deleted`: with a `quote_line_options` row, succeeds and the row remains
  - Permissions: `products.delete` is FORBIDDEN without `product.delete`.
- [ ] **Step 2:** `INT products.delete` → FAIL.
- [ ] **Step 3: Implement.** Cascade in one transaction, setting `deletedAt: sql\`now()\`` (database clock, comparable with `quotes.created_at`, identical across the transaction) only where `deleted_at is null`. Add `isNull(deletedAt)` to every lookup and write in both repositories (including `findProductByName`/`BySku`/`ById`, `findPricesTree`, `updateTiers`, parent resolution, `findProduct`/`lockProduct`, duplication). Remove `deleteOptionGroup`/`deleteOption` hard deletes, `isOptionUsed`, `isOptionGroupUsed` and their unit tests. Leave unit/category usage checks and quote-side reads untouched.
- [ ] **Step 4:** `INT products` and `pnpm --filter api exec vitest run modules/products` → PASS; `pnpm check-types` → clean.
- [ ] **Step 5: Checkpoint** (`feat: delete products, groups and options`).

### Task 3: Quotes, events and PDF

**Files:**
- Create: `packages/schemas/src/catalogAvailability.ts` (export from the package index)
- Modify: `apps/api/src/modules/quotes/{quotes.repository,quotes.validation,quotes.service,quotes.pdf}.ts`
- Modify: `apps/api/src/modules/events/{events.repository,events.service,events.resource}.ts`
- Test: create `apps/api/src/modules/quotes/test/quotes.deletedCatalog.int.test.ts`; update `quotes.pdf.test.ts`

**Interfaces:**
- Consumes: `findTree(true, false, true)`, `deletedAt`.
- Produces:
  - `isCatalogItemOffered(item: { isActive: boolean; deletedAt: Date | string | null }, existingAt?: Date | string): boolean`: active, and either not deleted or deleted after `existingAt`
  - `validateLineSelections(productId, selections, ctx, keptOptionIds?: ReadonlySet<string>): boolean`: an unavailable option passes if its id is in `keptOptionIds` (its group must still be offered)
  - `quoteCreatedAt: Date` in the event detail

- [ ] **Step 1: Write the failing tests**
  - Unit (`quotes.pdf.test.ts`): `prints a group and option deleted after the quote was created`, `omits one deleted before`, `omits an inactive one even if deleted later`, `prints the line of a deleted product`.
  - Int: `rejects a new line with a deleted product / group / option` (`INVALID_LINES`).
  - Int: `re-saves a quote whose unchanged line has a deleted product; rejects it once modified` (Review Focus 1).
  - Int: `a deleted select group does not count as a pending selection`.
  - Int: `saving event selections keeps a deleted option that stays checked, drops it when unchecked, and rejects adding a deleted one` (Review Focus 2).
  - Int: `saving event selections leaves the rows of a deleted group untouched`.
- [ ] **Step 2:** `INT quotes.deletedCatalog` and `pnpm --filter api exec vitest run quotes.pdf` → FAIL.
- [ ] **Step 3: Implement.**
  - `loadCatalogContext`: report `isActive` as `is_active and deleted_at is null` for products, groups and options; existing validation then rejects deleted rows.
  - PDF: read the tree with deleted rows; `buildItemDetails(product, locale, quoteCreatedAt)` filters with `isCatalogItemOffered(x, quoteCreatedAt)`.
  - `selectionsIncomplete`: add `deleted_at is null`.
  - `events.updateSelections`: pass each line's stored option ids (`findLinesWithOptions`) as `keptOptionIds`.
- [ ] **Step 4:** `INT 'quotes|events'`, `pnpm --filter api exec vitest run modules/quotes modules/events`, `pnpm check-types` → PASS.
- [ ] **Step 5: Checkpoint** (`feat: quotes and events keep deleted catalog items`).

### Task 4: Quote and event screens read the full catalog

**Files:**
- Modify: `apps/web/src/features/catalog/{helpers.ts,hooks/useCatalog.ts,index.ts}`
- Modify: `features/quotes/components/detail/{QuoteDetailPage,QuoteIncludedServicesCard}.tsx`
- Modify: `features/quotes/components/builder/{QuoteBuilderPage,QuotePreview/index,LineBuilder/ProductPicker,LineBuilder/LineCard,LineBuilder/index,LineBuilder/OptionGroupChips,LineBuilder/OptionGroupSelectList,QuickLineBuilder/index,QuickLineBuilder/QuickLineCard}.tsx`
- Modify: `features/events/components/detail/{EventDetailPage,EventComposition,ProductSelectionsSheet,ProductSelectionDetailSheet}.tsx`
- Modify: `apps/web/src/locales/{es,en}/quotes.json`
- Test: create `apps/web/src/features/catalog/test/productForLine.test.ts`

**Interfaces:**
- Consumes: `isCatalogItemOffered`, `catalog({ includeDeleted: true })`, `quoteCreatedAt`.
- Produces:
  - `useFullCatalog()` (replaces `useProductCatalog`, which is removed)
  - `productForLine(product: Product, selectedIds: readonly string[], existingAt?: Date | string): Product`: keeps offered groups and options plus anything selected; a group that is not offered keeps only its selected options

- [ ] **Step 1: Write the failing tests** (`productForLine.test.ts`): `drops deleted and inactive groups and options`, `keeps a selected deleted option`, `keeps a deleted group only with its selected options`, `with existingAt keeps what was deleted afterwards`, `does not mutate the product`.
- [ ] **Step 2:** `pnpm --filter web exec vitest run productForLine` → FAIL.
- [ ] **Step 3: Implement the helper and the hook**, then wire:

| Screen | Behaviour |
|---|---|
| Product picker | Lists only offered products |
| Builder line, product not offered | Tag `builder.lines.unavailable` ("No disponible" / "Unavailable"), read-only, remove button stays |
| Builder line options | `productForLine(product, selected)`; an unavailable selected option shows the same label and can be unchecked |
| Quote detail and preview (read-only) | Lines always shown; `productForLine(product, selected, quote createdAt)` |
| Event detail | Lines always shown; detail sheet uses `quoteCreatedAt` |
| Event selection sheet | Only offered select groups are shown and sent; inside them, offered options plus selected ones |
| Selection counter (`QuickLineCard`) | Total counts only offered select groups, matching the API |

- [ ] **Step 4:** `pnpm --filter web exec vitest run features/catalog features/quotes features/events` → PASS; `pnpm check-types` → clean.
- [ ] **Step 5: Checkpoint** (`feat: quote and event screens show retired catalog items`).

### Task 5: Deactivate-or-delete UI

**Files:**
- Create: `apps/web/src/features/catalog/components/RetireDialog.tsx`
- Modify: `features/catalog/components/{ProductDetailPage,OptionGroupPanel,OptionRow,OptionFormModal,OptionGroupFormModal}.tsx`, `features/catalog/{helpers.ts,types.ts}`, `features/catalog/hooks/useProductMutations.ts`
- Modify: `apps/web/src/locales/{es,en}/catalog.json`
- Modify (drop the now unused `isUsed` and `*_IN_USE`): `apps/api/src/modules/products/{products.service,products.repository,products.resource}.ts`, `apps/api/src/lib/errors/constants.ts` and their web error copy
- Test: `apps/web/src/features/catalog/test/retireChoices.test.ts`

**Interfaces:**
- Consumes: `products.delete`, existing `deleteOptionGroup`/`deleteOption` mutations.
- Produces:
  - `retireChoices(p: { isActive: boolean; canDisable: boolean; canDelete: boolean }): ('disable' | 'delete')[]`
  - `deleteProduct(id)` in `useProductMutations`
  - `RetireDialog({ open, onClose, title, onDisable, onDelete })` built on `WrapperDialog`

- [ ] **Step 1: Write the failing tests**: active with both permissions → `['disable','delete']`; inactive → `['delete']`; only disable → `['disable']`; neither, or inactive without delete → `[]`.
- [ ] **Step 2:** `pnpm --filter web exec vitest run retireChoices` → FAIL.
- [ ] **Step 3: Implement.** Trash shows when there is at least one choice; two choices open `RetireDialog`, one goes straight to its confirmation. Inactive items show Reactivate (with permission) next to the trash. Delete confirmations are `danger` and say it cannot be recovered; product and group copy mentions what goes with them. After deleting a product, navigate to `/admin/products`. Remove the delete buttons from both form modals.
- [ ] **Step 4:** Copy: reuse `optionGroup.deleteConfirm` and `option.deleteConfirm`; add `product.deleteConfirm` and the dialog keys in `es` and `en`.
- [ ] **Step 5: Full verification:** `pnpm check-types`, `pnpm test`, and `INT ''` for the whole integration suite → all PASS.
- [ ] **Step 6: Checkpoint** (`feat: choose between deactivate and delete`). Tell the user to run `pnpm --filter api db:migrate` and what to try on a phone: delete an option used in a quote, open that quote and its PDF, then delete a product and create another with the same name.
