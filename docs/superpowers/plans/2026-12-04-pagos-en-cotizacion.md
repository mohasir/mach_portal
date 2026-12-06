# Pagos en la cotización Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A payment belongs to a quote, so any organization with quotes can collect money, with or without events.

**Architecture:** `event_payments` and its attachments are renamed to quote tables and keyed by `quote_id`. The `payments` module owns every payment write; quote and event detail read the same rows. The `payment` resource moves to the `quotes` module.

**Tech Stack:** Drizzle + Postgres RLS, tRPC v11, Express upload route, Next 15 / AntD v6 / Tailwind v4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-pagos-en-cotizacion-design.md`

## Global Constraints

- Multi-tenant: every query carries `tenantEq`; every id from input is resolved by a tenant read (`docs/backend/architecture.md` §11).
- Schema changes go through `pnpm db:generate --name quote_payments`, SQL review, `drizzle-kit check`. Tables are renamed, never dropped and recreated.
- Integration tests only against `TEST_DATABASE_URL=…/mach_test`.
- Web: mobile-first, `docs/frontend/styling-guide.md` and `architecture.md`; strings in `es` and `en`; lucide icons; no `uppercase`.
- Code comments in English, only for a non-obvious why.
- No commits without the user's explicit OK; the commit steps below wait for it.

## Review Focus

1. Two payments registered at the same time on one quote never exceed its total (Task 2).
2. Cancel, return to sent, lower the total below what was paid: rejected, nothing written (Task 2).
3. An organization without the events module registers, lists and removes payments, and its dashboard income counts them (Tasks 2 and 3).
4. A user limited to their own quotes cannot register, remove or attach on someone else's quote by id (Task 2).
5. Payments of a quote with an event show up identically on both screens after registering from either (Task 4).

---

### Task 1: Schema, migration and readers

**Files:**
- Create: `apps/api/src/db/schema/payments.ts`, `apps/api/drizzle/0022_quote_payments.sql`, `apps/api/src/db/scripts/test/migration.0022.int.test.ts`
- Modify: `db/schema/{events,quotes,index}.ts`, `modules/{events,payments,quotes,dashboard}/*.repository.ts`, `db/seeds/{eventPayments,activity,demo}.ts`, `db/scripts/verifyMultitenant.ts`

**Interfaces — Produces:**
- `quotePayments` (`quote_payments`): the current `event_payments` columns with `quoteId uuid not null → quotes.id` in place of `eventId`; index on `(tenant_id)` and `(quote_id)`; RLS policy as today.
- `quotePaymentAttachments` (`quote_payment_attachments`): unchanged columns.
- `quotes.depositPaid`, `quotes.balancePaid` (`boolean not null default false`); removed from `events`.

- [ ] **Step 1: Failing test** `migration.0022.int.test.ts` (same harness as `migration.0021`): seed a pre-0022 quote with event, a payment with an attachment and `deposit_paid=true`; after migrating, the payment has the event's `quote_id`, keeps id, amount and method snapshot, the attachment survives, and the quote has `deposit_paid=true`, `balance_paid=false`.
- [ ] **Step 2:** Run it → FAIL (no migration).
- [ ] **Step 3:** Change the schema, generate, and edit the SQL so it renames tables, constraints, indexes and policies, adds `quote_id`, backfills from `events`, sets not null, copies the flags and only then drops the old columns. `pnpm db:generate` → "No schema changes".
- [ ] **Step 4:** Point every reader at the new tables without changing behaviour (event procedures still resolve the event, then use its `quoteId`).
- [ ] **Step 5:** `pnpm --filter api test:int` and `pnpm check-types` → PASS.
- [ ] **Step 6:** Commit (`refactor: payments are stored on the quote`).

### Task 2: Payment writes in the payments module

**Files:**
- Create: `modules/payments/{payments.attachments.service,payments.controller,payments.express,payments.scope}.ts`, `modules/payments/test/payments.write.int.test.ts`
- Modify: `modules/payments/*`, `modules/events/*` (remove writes, controller and express router), `modules/quotes/{quotes.service,quotes.router,quotes.resource,quotes.repository,quotes.module}.ts`, the Express app that mounts the upload router, `lib/errors/constants.ts`, `locales/{es,en}/api.json`, `packages/schemas/src/{events,payments,quotes}.ts`
- Move tests: `events.paymentMethods`, `events.paymentRemoval`, `events.upload` → `modules/payments/test/`

**Interfaces — Consumes:** Task 1 tables.
**Produces:**
- Schemas: `registerPaymentSchema` (today's `registerEventPaymentSchema`), `removePaymentSchema {quoteId, paymentId}`, `removePaymentAttachmentSchema {quoteId, attachmentId}`.
- tRPC: `payments.register({quoteId, data})`, `payments.remove`, `payments.removeAttachment`, `payments.forQuote({quoteId})` → `{ payments, totalPaid, total, paymentStatus }`.
- Upload: `POST /api/uploads/payments/:paymentId/attachments`.
- `quotePaymentOwnerId(access, userId, action)`: scope of `payment.<action>`, combined with `quote.read` when held; the stricter wins.
- Errors: group `payment` replaces `eventPayment` (`PAYMENT_EXCEEDS_BALANCE`, `PAYMENT_NOT_FOUND`, `PAYMENT_ATTACHMENT_*`), `PAYMENT_QUOTE_NOT_APPROVED`, `QUOTE_TOTAL_BELOW_PAID`.
- `quotes.getById` and `events.getById` return `payments`, `totalPaid`, `paymentStatus`, `null` without `payment.read`.

- [ ] **Step 1: Failing tests** in `payments.write.int.test.ts`:
  - registers on a confirmed quote without an event (tenant without the `events` feature);
  - rejects pending, quoted, cancelled and archived quotes with `PAYMENT_QUOTE_NOT_APPROVED`;
  - rejects an amount over `total − paid`; two concurrent registrations of 60% each leave exactly one;
  - sets `depositPaid`/`balancePaid` on the quote, and recomputes them on removal and on quote update;
  - with an event, writes `payment_registered` / `payment_removed` to its history;
  - a cancelled quote lists, removes and attaches, but does not register;
  - editing a re-sent quote below the paid amount → `QUOTE_TOTAL_BELOW_PAID`, quote unchanged;
  - own-scope user and another tenant get not found on register, remove, removeAttachment and upload.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Registration locks the quote row (`for update`) before summing. Balance and status derive from `quotes.total`.
- [ ] **Step 4:** `pnpm --filter api test:int` → PASS.
- [ ] **Step 5:** Commit (`feat: register payments on approved quotes`).

### Task 3: Module, list, income and dashboard without events

**Files:**
- Modify: `packages/guards/src/features/resourceModules.ts` and its test, `modules/payments/{payments.repository,payments.resource}.ts`, `modules/dashboard/dashboard.repository.ts`
- Test: `modules/payments/test/payments.withoutEvents.int.test.ts`

**Produces:** `RESOURCE_MODULE.payment = 'quotes'`; list rows add `quoteId`, `quoteNumber`; `eventId`, `eventDate`, `eventTypeName` are `null` without an event; `clientIds` filters by the quote's client.

- [ ] **Step 1: Failing tests:** `moduleOfResource('payment') === 'quotes'`; in a tenant without events, `payments.list` and `payments.income` return the payment with quote number and null event fields; the dashboard month income includes it; the event type filter still narrows payments that have an event.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: join quotes first, events and event types as left joins.
- [ ] **Step 4:** `pnpm test`, `pnpm --filter api test:int` → PASS.
- [ ] **Step 5:** Commit (`feat: payments no longer require the events module`).

### Task 4: Payments section on quote and event

**Files:**
- Create: `apps/web/src/features/payments/components/QuotePayments/` (section, register dialog, history), `features/payments/hooks/usePaymentMutations.ts`
- Delete: `features/events/components/detail/EventPayments.tsx`, `features/events/hooks/useEventPayments.ts` (keep `useMarkEventCompleted` in `useEvents.ts`)
- Modify: `features/events/components/detail/{EventDetailPage,EventAttachments,NoPaymentMethodsAlert}.tsx`, `features/quotes/components/detail/QuoteDetailPage.tsx`, locales `payments.json`, `events.json`
- Test: `features/payments/test/helpers.test.ts`

**Interfaces — Consumes:** Task 2 procedures and upload URL.
**Produces:** `<QuotePayments quoteId />`, exported by `features/payments`; `showsQuotePayments({stageId, paymentCount})` → true when confirmed or `paymentCount > 0`; `canRegisterPayment({stageId, isArchived, balance})`.

- [ ] **Step 1: Failing tests** for both helpers across the four stages, archived and zero balance.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Move the current event UI into `QuotePayments`, fed by `payments.forQuote`; mutations invalidate the `payments`, `quotes` and `events` queries. Attachment pieces `EventAttachments` needs move with it.
- [ ] **Step 4:** `pnpm --filter web test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: payments section on quotes and events`).

### Task 5: Payments page without events

**Files:** Modify `features/payments/components/{PaymentsPage,PaymentsFilterChips,PaymentRowCard,columns}.tsx`, `features/payments/helpers.ts`, `lib/navigation/constants/items.ts`, locales; test `lib/navigation/test/filterMenu.test.ts`, `lib/auth/test/route-access.test.ts`.

- [ ] **Step 1: Failing tests:** without the `events` feature the menu keeps `/admin/payments` and `resolveRouteFeature('/admin/payments') === 'quotes'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** `PAYMENTS_ITEM.feature = 'quotes'`. Each row links to its quote by number; event date, event type and the type filter render only with `useFeature('events')`.
- [ ] **Step 4:** `pnpm --filter web test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: payments page for any organization with quotes`).

### Task 6: Demo data, docs and final verification

**Files:** Modify `db/seeds/*`, `db/seeds/test/seed.demo.int.test.ts`, `docs/backend/architecture.md`, `docs/frontend/architecture.md` (feature map, if it names event payments).

- [ ] **Step 1: Failing test:** every seeded payment belongs to a confirmed quote and `deposit_paid`/`balance_paid` match its sum.
- [ ] **Step 2:** Run → FAIL or, if the seed already satisfies it, record that.
- [ ] **Step 3:** Adjust seeds; write the docs section.
- [ ] **Step 4:** `pnpm test`, `pnpm --filter api test:int`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`docs: payments on the quote`). Report what to try in the running app.
