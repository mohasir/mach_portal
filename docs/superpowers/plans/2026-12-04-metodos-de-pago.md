# Métodos de pago por organización — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each organization manages its payment methods; quotes print the chosen ones and event payments are registered against them.

**Architecture:** A tenant catalog (`payment_methods`, typed details in JSON validated by Zod) replaces the fixed `payment_method` enum. Quotes keep a selection table; payments keep a reference plus a copy of name and type. The portal sends docgen ready-made text lines.

**Tech Stack:** Express 5, tRPC v11, Drizzle, Zod, Vitest; Next 15, AntD v6, Tailwind v4, i18next.

**Spec:** `docs/superpowers/specs/2026-12-04-metodos-de-pago-design.md`

## Global Constraints

- Read `docs/backend/architecture.md` and `docs/frontend/architecture.md` before the first task of each side. Mirror `modules/chargeTypes` (API) and `features/charge-types` (web).
- Types: `bank`, `wallet`, `cash`, `card`, `check`. Name ≤ 60, detail fields ≤ 120, notes ≤ 300, ≤ 6 methods per quote.
- Core feature for every organization: no `requireFeature`, no `RESOURCE_MODULE` entry.
- Every query carries `tenantEq`; every id from `input` is resolved inside the tenant. New tables get `tenantIsolationPolicy` and `FORCE ROW LEVEL SECURITY`.
- Schema changes: edit TS → `db:generate` → hand-edit and review the SQL → never `db:push`. Do not run migrations against the developer database.
- Web: mobile-first, lucide icons, no inline styles, no `uppercase`, strings in `es` and `en`.
- Comments in English, only for non-obvious reasons.
- Integration tests: from `apps/api`, `pnpm exec vitest run --config vitest.int.config.ts <file>` with `TEST_DATABASE_URL` pointing at the test database. Never read `.env`.
- Git: **every commit step waits for the user's explicit OK.** No attribution lines, no push, no PR. `apps/web/next-env.d.ts` is never staged.
- Never start servers or a browser.

## Review Focus

1. More than 6 methods marked "default": a new quote preselects the first 6 in configured order instead of failing on save (test in Task 4).
2. A method deactivated while the quote form is open: saving answers `PAYMENT_METHOD_INACTIVE` and nothing is written (Task 4).
3. Editing a quote that holds an inactive method, without touching the selection, still saves (Task 4).
4. Renaming a method leaves earlier payments showing the old name (Task 6).
5. A method with no filled fields and no notes (cash) reaches the PDF with its name only (Task 5).

---

### Task 1: Shared schemas and permissions

**Files:**
- Create: `packages/schemas/src/paymentMethods.ts` (export from `index.ts`)
- Modify: `packages/guards/src/constants/resources.ts`, `mappings/permissions.matrix.ts`, `mappings/rolesPermissions.matrix.ts`
- Modify: `apps/web/src/locales/{es,en}/roles.json` (labels of the new resource)
- Test: `packages/schemas/src/test/paymentMethods.test.ts` (or the package's existing test location, else `apps/api/src/modules/paymentMethods/test/paymentMethods.schema.test.ts`), `packages/guards/src/mappings/test/roleTemplates.test.ts`

**Interfaces — Produces:**
- `PAYMENT_METHOD_TYPES`, `paymentMethodTypeSchema`, `type PaymentMethodType`
- `PAYMENT_METHOD_NAME_MAX = 60`, `PAYMENT_METHOD_FIELD_MAX = 120`, `PAYMENT_METHOD_NOTES_MAX = 300`, `QUOTE_PAYMENT_METHODS_MAX = 6`
- `PAYMENT_METHOD_FIELDS: Record<PaymentMethodType, readonly { key: PaymentMethodFieldKey; required: boolean }[]>` — bank: `bankName*`, `holder*`, `accountNumber*`, `accountType`, `currency`, `interbankCode`; wallet: `service*`, `holder*`, `contact*`; cash: none; card: `paymentLink`; check: `payableTo*`
- `type PaymentMethodDetails = Partial<Record<PaymentMethodFieldKey, string>>`
- `createPaymentMethodSchema`, `updatePaymentMethodSchema`: discriminated union on `type` of `{ type, name, details, notes?: optionalText(300), showByDefault: boolean (default false) }`; unknown detail keys are stripped; types `CreatePaymentMethodInput`, `UpdatePaymentMethodInput`
- `reorderPaymentMethodsSchema = { ids: uuid[] (1..100) }`
- Validation keys: `paymentMethods.validation.nameRequired`, `paymentMethods.validation.fieldRequired`
- `RESOURCES.PAYMENT_METHOD = 'payment_method'`

- [ ] **Step 1: Failing tests**
  - `rejects a bank method without account number`; `accepts cash with empty details`; `strips fields of another type` (`{type:'cash', details:{bankName:'x'}}` → `details` `{}`); `rejects a name over 60 and a field over 120`.
  - Guards: `payment_method` actions are `create, read, update, disable, enable`; Admin has `create, disable, read, update`; Operator `read`.
- [ ] **Step 2:** Run `pnpm test` → the new tests FAIL (missing exports).
- [ ] **Step 3:** Implement. The old `paymentMethodSchema` in `enums.ts` stays until Task 6.
- [ ] **Step 4:** `pnpm test && pnpm check-types` → PASS. `rolesBackfill.int.test.ts`: add `'payment_method'` to `GRANTED_BY_LATER_MIGRATIONS`.
- [ ] **Step 5:** Commit (`feat: payment method schemas and permissions`).

### Task 2: Catalog table and API module

**Files:**
- Create: `apps/api/src/db/schema/paymentMethods.ts` (export from `schema/index.ts`), `drizzle/0019_payment_methods.sql`
- Create: `apps/api/src/modules/paymentMethods/paymentMethods.{resource,repository,service,router,module}.ts`
- Modify: `core/trpc/router.ts`, `lib/errors/constants.ts`, `apps/web/src/locales/{es,en}/api.json`
- Test: `modules/paymentMethods/test/paymentMethods.{service,isolation}.int.test.ts`, `db/scripts/test/migration.0019.int.test.ts` (pattern of the 0015 one), `lib/tenancy/test/createTenant.int.test.ts` (add `payment_methods` to the empty tables), `db/scripts/test/migration.0001.int.test.ts` (add the new tables to `rlsProblem`)

**Interfaces — Consumes:** Task 1.
**Produces:**
- Table `payment_methods` (`type` pg enum `payment_method_type`, `details jsonb`, unique index `payment_methods_tenant_name_uidx` on `(tenant_id, lower(name))`) and `quote_payment_methods` (`tenant_id`, `quote_id` FK cascade, `payment_method_id` FK restrict, PK `(quote_id, payment_method_id)`)
- `PaymentMethodResource = { id, type, name, details, notes: string | null, showByDefault, isActive, sortOrder }`
- `PaymentMethodsRepository(db, tenantId)`: `findAll()`, `findActive()`, `findById(id)`, `findByIds(ids)`, `findByName(name, excludeId?)`, `create(input)`, `updateById(id, input)`, `setActive(id, isActive)`, `setOrder(ids)`
- Router `paymentMethods`: `list` (read; all, by `sortOrder, name`), `options({ includeInactive? })` (any of `payment_method.read`, `quote.create`, `quote.update`, `payment.create`, `payment.read`), `create`, `update({ id, data })`, `disable`, `enable`, `reorder` (update)
- `ErrorCodes.paymentMethod`: `PAYMENT_METHOD_NOT_FOUND`, `_NAME_TAKEN`, `_TYPE_IMMUTABLE`, `_INACTIVE`, `_INVALID_ORDER`

- [ ] **Step 1: Failing tests**
  - Service: creates at the end of the order; `NAME_TAKEN` case-insensitive; update with another `type` → `TYPE_IMMUTABLE`; `reorder` with a missing, repeated or foreign id → `INVALID_ORDER` and order unchanged; `options` omits inactive unless asked.
  - Isolation: tenant B cannot list, update, disable or reorder A's methods (`NOT_FOUND` / `INVALID_ORDER`); same name allowed in both.
  - Router permissions: Admin gets `FORBIDDEN` on `enable`; Operator can `list` and not `create`.
  - Migration 0019: a role with `tax_rates.update` gains `create, read, update, disable`; one with only `quote.create` or `payment.create` gains `read`; no role gains `enable`; version bumps only on roles that changed.
- [ ] **Step 2:** Run those files → FAIL.
- [ ] **Step 3:** Implement. Migration: `db:generate`, then append the permission grant (statement shape of `0015`) and the two `FORCE ROW LEVEL SECURITY` lines.
- [ ] **Step 4:** Run the new files, then `pnpm --filter api test:int` and `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat(api): payment methods catalog`).

### Task 3: Catalog screen

**Files:**
- Create: `apps/web/src/features/payment-methods/{index.ts,types.ts,helpers.ts}`, `hooks/usePaymentMethods.ts`, `components/{PaymentMethodsPage,PaymentMethodsTable,PaymentMethodCard,columns,PaymentMethodForm,CreatePaymentMethodModal,EditPaymentMethodModal}.tsx`, `app/admin/payment-methods/page.tsx`, `locales/{es,en}/paymentMethods.json`
- Modify: `lib/navigation/constants/{items,icons}.tsx|ts`, `lib/navigation/config.ts` (next to `CHARGE_TYPES`), `lib/i18n/config.ts`
- Test: `features/payment-methods/test/helpers.test.ts`, `lib/auth/test/route-access.test.ts`

**Interfaces — Consumes:** Task 2 router.
**Produces:**
- Hooks `usePaymentMethodsList()`, `usePaymentMethodOptions({ includeInactive?, enabled? })`, `useCreatePaymentMethod()`, `useUpdatePaymentMethod()`, `useTogglePaymentMethodActive()`, `useReorderPaymentMethods()`
- Helpers `mainDetail(method): string` (bank → account number; wallet → contact; card → link; check → payee; cash → `''`), `moveId(ids, id, -1 | 1): string[]`
- Exported from the feature: hooks, `type PaymentMethodItem`, `PAYMENT_METHOD_ICONS: Record<PaymentMethodType, LucideIcon>`

- [ ] **Step 1: Failing tests** for `mainDetail` per type, `moveId` (middle, first up and last down unchanged) and route access: `/admin/payment-methods` needs `payment_method.read`, with no feature.
- [ ] **Step 2:** `pnpm --filter web test` → FAIL.
- [ ] **Step 3:** Implement. List is not paginated; search filters on the client (like `features/roles`). Up/down buttons only with `payment_method.update` and no active search. The form shows the type selector (disabled when editing) and renders the fields from `PAYMENT_METHOD_FIELDS`. Empty state with a create button.
- [ ] **Step 4:** `pnpm --filter web test && pnpm check-types` → PASS (the locale parity tests included).
- [ ] **Step 5:** Commit (`feat(web): payment methods screen`).

### Task 4: Selection on quotes

**Files:**
- Modify: `packages/schemas/src/quotes.ts`; `apps/api/src/modules/quotes/quotes.{repository,service,resource,module}.ts`
- Create: `apps/web/src/features/quotes/paymentMethodHelpers.ts`, `components/builder/PaymentMethodsSection.tsx`, `components/detail/QuotePaymentMethodsCard.tsx`
- Modify: `features/quotes/quotes.store.ts`, `hooks/useQuoteBuilder.tsx`, `components/builder/QuoteBuilderContent.tsx`, `components/detail/QuoteDetailPage.tsx`, `locales/{es,en}/quotes.json`
- Test: `modules/quotes/test/quotes.paymentMethods.int.test.ts`, `features/quotes/test/paymentMethodHelpers.test.ts`

**Interfaces — Consumes:** Tasks 2, 3.
**Produces:**
- Quote input `paymentMethodIds?: uuid[]` (distinct, max 6, key `quotes.validation.paymentMethodsMax`). Omitted: create stores none, update keeps the stored ones.
- Quote detail `paymentMethods: { id, name, type, isActive }[]` in configured order
- `initialPaymentMethodIds(options): string[]`, `offerablePaymentMethods(options, quoteMethods): { id, name, type, inactive: boolean }[]`
- Store field `paymentMethodIds: string[] | null` (`null` = untouched, resolves to the defaults for a new quote)

- [ ] **Step 1: Failing tests**
  - API: create and update store the selection; update without the field keeps it; 7 ids rejected; unknown or other-tenant id → `PAYMENT_METHOD_NOT_FOUND`; newly added inactive → `PAYMENT_METHOD_INACTIVE` with nothing written; saving with an already-held inactive id succeeds; it can be removed.
  - Web: 8 defaults → first 6; inactive methods are never preselected; a held inactive one is offered flagged `inactive`; an unheld inactive one is not offered.
- [ ] **Step 2:** Run both → FAIL.
- [ ] **Step 3:** Implement. Ids are resolved with `PaymentMethodsRepository.findByIds` inside the quote write transaction, following how charge types are resolved. The section disables unchecked boxes once 6 are selected, and unchecking an inactive method removes it.
- [ ] **Step 4:** Run both, `pnpm test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: choose payment methods on a quote`).

### Task 5: Payment methods in the PDF

**Files:**
- Create: `apps/api/src/modules/quotes/quotes.pdfPaymentMethods.ts`
- Modify: `lib/pdfService/types.ts`, `modules/quotes/{quotes.pdf,quotes.pdfContext,quotes.pdfLabels,quotes.service}.ts`
- Test: `modules/quotes/test/quotes.pdf.test.ts`, `quotes.pdfDelivery.int.test.ts` (or the existing PDF context int test)

**Interfaces — Consumes:** Task 4 table rows.
**Produces:**
- `QuotePdfRequest.payment_methods?: { name: string; details?: string[] }[]`
- `QuotePdfContextRepository.load(clientId, quoteId)`; context gains `paymentMethods` (active, selected, ordered)
- `buildPaymentMethods(context): QuotePdfRequest['payment_methods']`
- `QUOTE_PDF_LABELS[locale].paymentFields: Record<PaymentMethodFieldKey, string>` — es: Banco, Titular, Cuenta, Tipo de cuenta, Moneda, Código interbancario, Servicio, Contacto, Enlace de pago, A nombre de; en: Bank, Account holder, Account number, Account type, Currency, Routing / interbank code, Service, Contact, Payment link, Payable to

- [ ] **Step 1: Failing tests:** lines are `Label: value` in `PAYMENT_METHOD_FIELDS` order, empty fields omitted, notes last and unlabeled; `es` and `en`; cash without notes → `{ name }` with no `details`; no methods → no `payment_methods` key; integration: an inactive or unselected method is absent and a renamed account number shows on the next generation.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat(api): print payment methods on the quote PDF`).

### Task 6: Event payments over the catalog

**Files:**
- Modify: `db/schema/{events,enums}.ts`; create `drizzle/0020_event_payments_methods.sql`
- Modify: `packages/schemas/src/{events,payments,enums}.ts`
- Modify: `modules/events/events.{repository,resource,service}.ts`, `modules/payments/payments.{repository,resource}.ts`
- Create: `db/seeds/paymentMethods.ts`; modify `db/seeds/{demo,eventPayments,activity}.ts`, `test/fixtures/events.ts`
- Modify: web `features/events/{helpers.ts,components/detail/EventPayments.tsx}`, `features/payments/components/{columns,PaymentRowCard,PaymentsFilterChips}.tsx`, `locales/{es,en}/{events,payments}.json`
- Test: `db/scripts/test/migration.0020.int.test.ts`, existing events and payments int tests, `db/seeds/test/seed.demo.int.test.ts`

**Interfaces — Consumes:** Tasks 2, 3.
**Produces:**
- `event_payments`: `payment_method_id` (nullable, FK restrict), `method_name` text not null, `method_type` `payment_method_type` not null
- `registerEventPaymentSchema`: `paymentMethodId: uuid` replaces `method`
- Payment resources: `methodId: string | null`, `methodName`, `methodType`
- `paymentsListQuerySchema`: `methodIds?: uuid[]`, `methodTypes?: PaymentMethodType[]` replace `methods`; both given → either matches
- History data: `{ paymentId, amount, methodId, methodName }`
- `seedPaymentMethods(tenantId, methods, x)`: idempotent by name; `DemoProfile.paymentMethods`
- Removed: `paymentMethodSchema`, `PaymentMethod`, enum `payment_method`, column `events.payment_method`

- [ ] **Step 1: Failing tests**
  - Migration 0020: the five legacy values become `Zelle/wallet`, `Efectivo/cash`, `Tarjeta/card`, `Cheque/check`, `Transferencia/bank`, with null `payment_method_id`; row count and amounts unchanged; no `payment_methods` rows created.
  - Register: copies name and type; inactive → `PAYMENT_METHOD_INACTIVE`; other-tenant id → `PAYMENT_METHOD_NOT_FOUND`; renaming afterwards keeps the old `methodName`.
  - List: filter by id, by type (matching rows without id), and both together.
  - Seeds: each demo tenant has methods and every seeded payment references one.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Migration order: add columns nullable → `UPDATE` from the old column → `SET NOT NULL` → drop columns and enum. Web: the register dialog lists active options; with none, an alert linking to `/admin/payment-methods` when the user has `payment_method.create`, otherwise asking for an administrator, and submit disabled. Filter chips offer methods (inactive included) and types. Icons come from `PAYMENT_METHOD_ICONS` by `methodType`.
- [ ] **Step 4:** `pnpm test`, `pnpm --filter api test:int`, `pnpm check-types` → PASS; `grep -rn "paymentMethodSchema\b\|paymentMethodEnum" apps packages --include=*.ts*` returns nothing.
- [ ] **Step 5:** Commit (`feat: register event payments against the payment methods catalog`).

### Task 7: Documentation and final verification

**Files:** Modify `docs/backend/architecture.md` (new module section: tables, rules, permissions, PDF field).

- [ ] **Step 1:** Write the section.
- [ ] **Step 2:** `pnpm test`, `pnpm --filter api test:int`, `pnpm check-types`, `pnpm --filter web build` with `NEXT_DIST_DIR=.next-prepush` (only with no dev server running; it runs the ESLint pass the pre-push hook needs) → PASS.
- [ ] **Step 3:** Commit (`docs: payment methods`). Report what the user should try in the running app.
