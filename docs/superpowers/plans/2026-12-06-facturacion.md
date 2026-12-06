# Facturación Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An organization with the `invoicing` module issues, lists and voids invoices for approved quotes, with a per-organization setting for charging at invoicing time.

**Architecture:** `invoices`, `invoice_lines` and `document_sequences` are new tenant tables; `quotes` and payments do not change. A new `invoices` module owns emission, voiding, numbering and the "create and invoice" orchestration, composing the existing quotes and payments modules inside the request transaction. Payment status is derived from the quote's paid amount, never stored.

**Tech Stack:** Drizzle + Postgres RLS, tRPC v11, Next 15 / AntD v6 / Tailwind v4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-facturacion-design.md`

## Global Constraints

- Multi-tenant: every query carries `tenantEq`; every id from input is resolved by a tenant read (`docs/backend/architecture.md` §11); new tenant tables get `tenantIsolationPolicy`, join the RLS guard tests and `mt:verify`.
- Schema changes go through `pnpm db:generate --name invoicing`, SQL review, `drizzle-kit check` → "No schema changes" afterwards. No `db:push`.
- New module follows `docs/backend/architecture.md` §9 and a feature follows §13.8; web follows `docs/frontend/architecture.md`, `docs/frontend/styling-guide.md`, mobile-first, `es` and `en`, lucide icons, no `uppercase`, dates through `useDateFormatter`.
- Integration tests only against `TEST_DATABASE_URL=…/mach_test`.
- Code comments in English, only for a non-obvious why.
- No commits without the user's explicit OK; the commit steps below wait for it.

## Review Focus

1. Two emissions for one quote at the same time leave exactly one active invoice; two numbers requested at the same time are never repeated, and a rolled-back emission does not consume a number (Tasks 3, 5).
2. Cancelling a quote while its invoice is being emitted ends with either a cancelled quote and no active invoice, or an active invoice and a non-cancelled quote — never both (Task 3).
3. `createAndInvoice` is atomic: if charging fails (no active method, inactive method), no quote, event, invoice or payment remains (Task 5).
4. The setting is enforced by the server, not the client: `never` ignores `collect: true`, `always` charges even when `collect: false` (Task 5).
5. A user limited to their own quotes cannot read, emit or void on someone else's quote by id, and editing the client or products afterwards never changes an issued invoice (Tasks 3, 4).

---

### Task 1: Feature, permissions and contracts

**Files:**
- Modify: `packages/guards/src/features/{registry,resourceModules}.ts`, `constants/{actions,resources}.ts`, `mappings/{permissions,rolesPermissions}.matrix.ts` and their tests; `packages/schemas/src/index.ts`; `apps/api/src/lib/errors/constants.ts`; `apps/web/src/locales/{es,en}/{common,api}.json`
- Create: `packages/schemas/src/invoices.ts`

**Interfaces — Produces:**
- Feature `invoicing` (`kind: 'module'`, `requires: ['quotes']`).
- `ACTIONS.VOID = 'void'`; `RESOURCES.INVOICE = 'invoice'` (`create`, `read`, `void`); `RESOURCES.INVOICE_SETTINGS = 'invoice_settings'` (`view`, `update`). Both map to `invoicing` in `RESOURCE_MODULE`. Superadmin and Admin hold all; Operator holds `invoice` `create` and `read` with scope `own`.
- Schemas (`@repo/schemas`): `invoiceSettlementSchema = z.enum(['never','ask','always'])`; `invoicesListQuerySchema` (list query + `status` of `issued|partial|paid|voided`, `dateFrom`, `dateTo`, `clientIds`, `sortBy` of `issuedAt|total|number`); `createInvoiceSchema {quoteId, paymentMethodId?}`; `voidInvoiceSchema {id, reason: 1–500 chars}`; `createAndInvoiceSchema {data: createQuoteSchema, paymentMethodId: uuid, collect: boolean}`; `updateInvoiceSettingsSchema {prefix: /^[A-Za-z0-9]{1,10}$/, settlement}`.
- Errors group `invoice`: `NOT_FOUND`, `QUOTE_NOT_APPROVED`, `ALREADY_INVOICED`, `ALREADY_VOIDED`; plus `quote.HAS_ACTIVE_INVOICE`.

- [ ] **Step 1: Failing tests:** catalog test (`invoicing` requires `quotes`, not `events`); `moduleOfResource('invoice') === 'invoicing'` and `'invoice_settings'`; role template test (Operator has `invoice` `create`+`read` scope `own` and no `void`; Admin has `void`); schema tests (empty reason, prefix `"IN V"`, `collect` missing rejected).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the registry entry, constants, matrices, schemas, error codes, `features.invoicing` name in `common.json`, and the error messages in `api.json` (es/en).
- [ ] **Step 4:** `pnpm test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: invoicing feature, permissions and contracts`).

### Task 2: Schema and migration

**Files:**
- Create: `apps/api/src/db/schema/invoices.ts`, `apps/api/drizzle/0023_invoicing.sql`, `apps/api/src/db/scripts/test/migration.0023.int.test.ts`
- Modify: `db/schema/{config,index}.ts`, `db/rls` tenant table guard test, `db/scripts/verifyMultitenant.ts`

**Interfaces — Produces:**
- `invoices`: `id`, `tenantId`, `quoteId` (→ quotes, not null), `type` (text, check `'invoice'`), `seq` int, `number` text, `status` (text, check `issued|voided`), `issuedAt` timestamp, `subtotal`, `discountAmount`, `taxAmount`, `total` ints, client copy (`clientName`, `clientType`, `documentType`, `documentNumber`, `email`, `phone`, `address`, all nullable but `clientName`), payment copy (`paymentMethodName`, `paymentMethodType`, `paymentMethodDetails` jsonb, all nullable), `voidedAt`, `voidedById`, `voidReason`, `createdById`, timestamps. Unique `(tenant_id, number)`, unique `(tenant_id, type, seq)`, partial unique index on `(quote_id)` where `status <> 'voided'`.
- `invoiceLines`: `invoiceId` (cascade), `kind` (`line|charge`), `name`, `unitName` (nullable), `quantity` (nullable), `subtotal` (line) or `amount` (charge) as `amount int`, `taxRate` numeric nullable, `taxAmount` int default 0, `sortOrder`.
- `documentSequences`: `tenantId`, `documentType`, `prefix`, `nextValue`; primary key `(tenant_id, document_type)`.
- `app_settings.invoice_settlement` text not null default `'ask'`, check `never|ask|always`.
- Migration data step: grant `invoice` (`create`, `read`) and `invoice_settings` (`view`, `update`) to existing roles the way `0019` did for payment methods — roles with `quote.create` get `invoice.create`/`read`, roles with `tax_rates.update` get `invoice.void` and the settings.

- [ ] **Step 1: Failing test** `migration.0023.int.test.ts` (same harness as `migration.0022`): after migrating, the three tables exist with RLS enabled and forced, `app_settings.invoice_settlement` is `'ask'` for existing rows, a role holding `quote.create` gained `invoice.create`, and a second `invoice` for one quote with `status = 'issued'` is rejected while one after `voided` is accepted.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Write the schema, run `pnpm db:generate --name invoicing`, review and complete the SQL (role grants), add the tables to the tenant-table guard and `mt:verify`. `pnpm db:generate` → "No schema changes"; `drizzle-kit check`.
- [ ] **Step 4:** `pnpm --filter api test:int` and `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: invoice tables`).

### Task 3: Emission, numbering and voiding

**Files:**
- Create: `modules/invoices/{invoices.repository,invoices.service,invoices.resource,invoices.module,invoices.router,invoices.scope}.ts`, `modules/invoices/test/{invoices.emit,invoices.void,invoices.concurrency,invoices.scope}.int.test.ts`
- Modify: `modules/quotes/{quotes.repository,quotes.service}.ts`, `core/trpc/router.ts`

**Interfaces — Consumes:** Task 1 schemas, Task 2 tables.
**Produces:**
- `InvoicesRepository.nextNumber(tx)`: `insert … on conflict (tenant_id, document_type) do update set next_value = next_value + 1 returning` — a row-locked upsert, so the number is taken in the emitting transaction and a rollback gives it back. Returns `{ seq, number: \`${prefix}-${String(seq).padStart(6,'0')}\` }`; the first call creates the row with prefix `INV`.
- `InvoicesRepository.emit(quoteId, { paymentMethodId?, userId, ownerId? })`: locks the quote `for update`, requires stage `CONFIRMED` and not archived (`invoice.QUOTE_NOT_APPROVED`), copies quote, lines, charges, client and payment method, inserts; a unique violation of the partial index → `invoice.ALREADY_INVOICED`.
- `InvoicesRepository.void(id, reason, userId, ownerId?)` → `invoice.ALREADY_VOIDED` if voided; sets `status`, `voidedAt`, `voidedById`, `voidReason`.
- `invoicePaymentStatus` derives from `derivePaymentStatus(totalPaid, total)`; voided wins.
- tRPC: `invoices.create({quoteId, paymentMethodId?})` (`guardedProcedure({invoice:[CREATE]})`), `invoices.void` (`invoice:[VOID]`). `invoiceOwnerId(access, userId, action)` in `invoices.scope.ts`: the scope of `invoice.<action>` combined with `quote.read`, the stricter wins (same shape as `quotePaymentOwnerId`).
- `QuotesRepository.updateStage` into `CANCELLED` locks the quote `for update` and returns `{ hasActiveInvoice: true }` when a non-voided invoice exists; the service turns it into `quote.HAS_ACTIVE_INVOICE`.

- [ ] **Step 1: Failing tests:**
  - emits on a confirmed quote; the invoice copies client, lines, charges, totals and method; editing the client name and a product afterwards leaves it unchanged;
  - rejects pending, sent, cancelled and archived quotes (`QUOTE_NOT_APPROVED`) and a second active invoice (`ALREADY_INVOICED`);
  - voiding needs a reason, frees the quote for a new invoice that gets the next number, and the voided number is never reused;
  - concurrency: two simultaneous emissions on one quote → one fulfilled, one rejected; five simultaneous emissions on five quotes → numbers 1–5 exactly; an emission that fails after taking a number leaves the next emission with that same number;
  - cancelling a quote with an active invoice → `HAS_ACTIVE_INVOICE`, quote unchanged; cancelling and emitting concurrently never end with both;
  - own-scope user and another tenant get not found on emit and void by id.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; register the router. Quote cancellation goes through `updateStage` in both the pipeline and `quotes.cancel`, so both are covered.
- [ ] **Step 4:** `pnpm --filter api test:int` → PASS.
- [ ] **Step 5:** Commit (`feat: issue and void invoices`).

### Task 4: Reads, settings and quote detail

**Files:**
- Modify: `modules/invoices/*`, `modules/quotes/{quotes.router,quotes.resource}.ts`
- Test: `modules/invoices/test/{invoices.read,invoices.settings,invoices.isolation}.int.test.ts`

**Interfaces — Produces:**
- `invoices.list(invoicesListQuery)` → `Paginated` rows `{ id, number, quoteId, quoteNumber, clientName, issuedAt, total, status, paymentStatus }`; `status` filter on the derived value; `clientIds` filters the copied client's quote client.
- `invoices.getById({id})` → the full copy (lines, charges, totals, client, payment instructions, void data) plus `totalPaid`, `paymentStatus`, `quoteId`, `quoteNumber`.
- `invoices.settings` → `{ prefix, settlement }`; `invoices.updateSettings(updateInvoiceSettingsSchema)` upserts the sequence prefix and `app_settings.invoice_settlement` in one transaction; existing invoices keep their number. Guarded by `invoice_settings`.
- `quotes.getById` adds `activeInvoice: { id, number } | null` (null when the caller lacks `invoice.read`).

- [ ] **Step 1: Failing tests:** derived status for no payments, partial, paid and voided; list filters (status, dates, client) and pagination; `getById` of another tenant's or out-of-scope invoice → not found; settings default (`INV`, `ask`), update and invalid prefix; changing the prefix leaves issued invoices' numbers and numbers the next one with the new prefix; `quotes.getById` shows `activeInvoice` and hides it without `invoice.read`; with `invoicing` off the list and detail stay readable (stored data is kept) while `create`, `void` and `createAndInvoice` answer `FEATURE_NOT_ENABLED`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement repository reads (join quotes with the owner filter, sum payments per quote), resources, router procedures.
- [ ] **Step 4:** `pnpm --filter api test:int` → PASS.
- [ ] **Step 5:** Commit (`feat: invoice list, detail and settings`).

### Task 5: Create and invoice

**Files:**
- Modify: `modules/invoices/{invoices.service,invoices.router,invoices.module}.ts`
- Test: `modules/invoices/test/invoices.createAndInvoice.int.test.ts`

**Interfaces — Consumes:** Tasks 3–4, `quotesModule(ctx)` (`create`, `updateStage`, `approve`), `paymentsModule(ctx).register`.
**Produces:** `invoices.createAndInvoice(createAndInvoiceSchema)` → `{ quoteId, invoiceId, number }`. Guarded by `quote.create`, `quote.update` and `invoice.create`, and by `payment.create` when the effective collect is true. Effective collect: `never` → false, `always` → true, `ask` → input `collect`; with a zero total no payment is registered. Steps in the request transaction: create the quote (not a draft) → move it to sent → approve it (event if `events` is on) → emit with the method as instructions → register a payment for the total dated today when collecting.

- [ ] **Step 1: Failing tests:**
  - `ask` with `collect: false` creates an approved quote, its event (events on) and an invoice, and no payment; `collect: true` also registers one payment equal to the total and the invoice reads as `paid`;
  - `never` ignores `collect: true`; `always` charges with `collect: false`;
  - with `events` off no event is created;
  - an inactive or foreign payment method rolls everything back: no quote, event, invoice or payment rows;
  - a failure while registering the payment rolls everything back, including the consumed invoice number;
  - missing `payment.create` while collecting → forbidden and nothing written; own-scope user creates only on their own new quote.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the orchestration in `InvoicesService`, composed in `invoicesModule(ctx)`; the method is resolved by a tenant read before anything is written.
- [ ] **Step 4:** `pnpm --filter api test:int` → PASS.
- [ ] **Step 5:** Commit (`feat: create a quote and invoice it in one step`).

### Task 6: Invoices screens on the web

**Files:**
- Create: `apps/web/src/features/invoices/{index.ts,types.ts,helpers.ts,hooks/{useInvoices,useInvoiceMutations}.ts,components/{InvoicesPage,InvoicesTable,InvoiceRowCard,InvoiceStatusTag,InvoiceDetailPage,VoidInvoiceDialog,columns}.tsx,test/helpers.test.ts}`, `apps/web/src/app/admin/invoices/{page.tsx,[id]/page.tsx}`
- Modify: `lib/navigation/constants/{items,icons}.ts*`, the menu/route tables the payments page uses, `lib/auth/test/route-access.test.ts`, `lib/navigation/test/filterMenu.test.ts`, locales `invoices.json` (new) and `common.json` (`nav.invoices`)

**Interfaces — Consumes:** Task 4 procedures. **Produces:** `INVOICES_ITEM` (`feature: 'invoicing'`, guard `invoice.read`), `invoiceStatusColor(status)` and `canVoidInvoice({status, can})` helpers.

- [ ] **Step 1: Failing tests:** `resolveRouteFeature('/admin/invoices') === 'invoicing'`; the menu keeps `/admin/invoices` only with the feature and `invoice.read`; helpers for status colors and `canVoidInvoice` (hidden when voided or without `void`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Build the list (cards on mobile, `DataTable` on desktop, filters by status, dates and client) and the detail page (number and status, client copy, lines and charges, totals, payment instructions, the existing `<QuotePayments quoteId>` section, link to the quote, void action with required reason). Follow `docs/frontend/architecture.md` for feature slicing, hooks and `<Can>`.
- [ ] **Step 4:** `pnpm --filter web test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: invoices list and detail`).

### Task 7: Invoicing from quotes, builder sheet and settings

**Files:**
- Create: `features/invoices/components/{CreateInvoiceSheet,InvoiceTag,InvoicingSettingsCard}.tsx`, `features/invoices/hooks/useInvoiceSettings.ts`
- Modify: `features/quotes/components/detail/{QuoteDetailPage,QuoteDetailCard}.tsx`, `features/quotes/components/builder/QuoteBuilderContent.tsx`, `features/settings/components/GeneralSettingsForm.tsx`, locales `quotes.json`, `invoices.json`, `settings.json`
- Test: `features/invoices/test/createInvoiceFlow.test.ts`

**Interfaces — Produces:** `<CreateInvoiceSheet open settlement onSubmit>` (bottom sheet below `md`, modal above): active payment methods as selectable cards, the "Registrar el cobro total ahora" switch only when `settlement === 'ask'`, and the existing no-methods alert linking to the catalog; `showsCollectSwitch(settlement)` and `effectiveCollect(settlement, switchValue)` helpers.

- [ ] **Step 1: Failing tests:** `showsCollectSwitch` is true only for `ask`; `effectiveCollect` for the three modes; the quote detail shows "Generar factura" only when approved, not archived, without an active invoice and with `invoice.create`, and the invoice tag instead when one exists.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: "Generar factura" on the quote detail (calls `invoices.create`, no method asked); `InvoiceTag` linking to `/admin/invoices/{id}`; "Crear y facturar" next to save in the builder (both mobile bar and desktop footer, only for a new quote, with `invoice.create` and the feature) opening the sheet and calling `invoices.createAndInvoice`; on success go to the new invoice. Settings card "Facturación" (prefix, settlement radio) with `invoice_settings` view/update. Quote mutations that change stage also invalidate `invoices`.
- [ ] **Step 4:** `pnpm --filter web test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: create and invoice from quotes`).

### Task 8: Demo data, docs and final verification

**Files:** Modify `apps/api/src/db/seeds/{demo,invoices}.ts` (new `invoices.ts`), `db/seeds/test/seed.demo.int.test.ts`, `docs/backend/architecture.md` (new §14.12 and the feature lists in §13.1), `docs/frontend/architecture.md` (feature map).

- [ ] **Step 1: Failing test:** in the demo seed every invoice belongs to a confirmed quote, there is at most one non-voided invoice per quote, numbers are consecutive from 1, totals equal the quote total, and the four states (issued, partial, paid, voided) all appear.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Seed invoices through the real emission path after payments; write the docs sections.
- [ ] **Step 4:** `pnpm test`, `pnpm --filter api test:int`, `pnpm check-types`, `pnpm --filter api db:generate` → PASS / "No schema changes". Report what to try in the running app.
- [ ] **Step 5:** Commit (`docs: invoicing`).
