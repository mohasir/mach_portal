# Datos del cliente — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Personal data on every client, and client type plus document behind the `clientTaxData` add-on.

**Architecture:** New nullable columns on `clients` plus a generated `full_name` that every other module reads as the client's name. The type and field rules are pure functions in `@repo/schemas`; one API function applies them and the add-on check, used both by the clients service and by client creation inside a quote.

**Tech Stack:** Zod (`@repo/schemas`), Drizzle + Postgres, tRPC, Next.js 15 + AntD v6 + Tailwind v4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-datos-cliente-design.md`

## Global Constraints

- Client types `natural`, `legal`; default `natural`; never changes after creation; existing rows become `natural`.
- Document types: natural → `national_id`, `passport`; legal → `tax_id`.
- Genders `female`, `male`, `other`. Phone types `mobile`, `home`, `work`.
- `lastName` ≤ 120, `documentNumber` ≤ 40, free text. `birthDate` is an ISO date, not in the future.
- A legal client has no `lastName`, `birthDate` or `gender`.
- Add-on key `clientTaxData` (kind `addon`, no requirements): "Datos fiscales de clientes" / "Client tax data". Gates client type `legal`, `documentType` and `documentNumber`, never reads.
- Mobile-first; every string in `es` and `en`; comments in English and only for a non-obvious why; lucide icons; no `uppercase`.
- Commits: only with the user's explicit OK. Steps that say "Commit" mean "leave ready to commit".
- Integration tests run against `mach_test` only (`TEST_DATABASE_URL`), never `mach_db`.

## Review Focus

1. Editing a client with a stored document while the add-on is off keeps the document untouched (Task 3).
2. A legal client can still be edited with the add-on off (Tasks 3 and 5).
3. A quote created with a new legal client while the add-on is off is rejected and writes neither quote nor client (Task 3).
4. Clearing a field when editing saves it empty (Task 3).
5. Searching "nombre apellido" finds the client, in the clients list and in quotes (Task 2).

---

### Task 1: Contract and add-on

**Files:**
- Modify: `packages/schemas/src/{clients,quotes,fields,events}.ts`, `packages/guards/src/features/registry.ts`, `apps/web/src/locales/{es,en}/common.json`, `docs/backend/architecture.md` (§13.1 key list)
- Test: `apps/api/src/modules/clients/test/clients.schema.test.ts`, existing `packages/guards/src/features/test/`

**Interfaces — Produces:**
- `CLIENT_TYPES`, `CLIENT_DOCUMENT_TYPES`, `CLIENT_GENDERS`, `PHONE_TYPES`, their `*Schema` enums and types `ClientType`, `ClientDocumentType`, `ClientGender`, `PhoneType`
- `CLIENT_DOCUMENT_TYPES_BY_TYPE: Record<ClientType, readonly ClientDocumentType[]>`
- `isAllowedForClientType(type: ClientType, data: ClientWriteFields): boolean` — false for a legal client with non-null `lastName`/`birthDate`/`gender`, or a `documentType` outside its list
- `writesTaxData(data: ClientWriteFields): boolean` — true when `clientType === 'legal'` on create data, or `documentType`/`documentNumber` is not `undefined`
- `createClientSchema`: adds optional `clientType`, `lastName`, `documentType`, `documentNumber`, `birthDate`, `gender`, `phoneType`; blank → `undefined`
- `updateClientSchema`: optional `clientType`; every optional field (old ones included) is `omitted → keep`, `'' | null → null (clear)`
- `quoteNewClientSchema`: picks `name`, `phone`, `email`, `clientType`, `lastName`
- `fields.ts`: `pastOrTodayDate(message)` (moves `latestTodayIso` out of `events.ts`)

- [ ] **Step 1: Failing tests** — enum values as in Global Constraints; `birthDate` tomorrow+1 fails with `clients:validation.birthDateFuture`; create: `lastName: '  '` → `undefined`; update: `{name:'A', email:''}` → `email: null`, `{name:'A'}` → no `email` key; `isAllowedForClientType('legal', {lastName:'x'})` false, `('legal', {documentType:'passport'})` false, `('natural', {documentType:'tax_id'})` false, `('legal', {lastName:null})` true; `writesTaxData({name:'A'})` false, `({documentNumber:null})` true.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; register `clientTaxData` and its `features.clientTaxData` label.
- [ ] **Step 4:** Run the schema and guards tests → PASS.
- [ ] **Step 5:** Commit (`feat: client data schemas and tax data add-on`).

### Task 2: Columns, migration and full name

**Files:**
- Modify: `apps/api/src/db/schema/clients.ts`, `modules/clients/clients.{repository,resource}.ts`, `modules/quotes/quotes.repository.ts`, `modules/events/events.repository.ts`, `modules/payments/payments.repository.ts`, `modules/quotes/quotes.pdfContext.ts`, `db/seeds/activity.ts`
- Create: `drizzle/0021_client_data.sql` (generated, reviewed)
- Test: `db/scripts/test/migration.0021.int.test.ts`, `modules/clients/test/clients.search.int.test.ts`

**Interfaces — Consumes:** Task 1 enums.
**Produces:**
- Columns `client_type` (not null, default `natural`), `last_name`, `document_type`, `document_number`, `birth_date` (date, string mode), `gender`, `phone_type`; Postgres enums `client_type`, `client_document_type`, `client_gender`, `phone_type`
- `full_name text` generated stored: `"name" || coalesce(' ' || "last_name", '')`
- Checks `clients_legal_fields_check` (legal → the three personal fields null) and `clients_document_type_check` (document type null or matching the client type)
- Client resource: adds `clientType, lastName, fullName, documentType, documentNumber, birthDate, gender, phoneType`; `name` stays the stored one
- `ClientsRepository.findPaginated(query, { searchDocument: boolean })`
- Every `clientName` in other modules selects `clients.fullName`

- [ ] **Step 1: Failing tests** — migration: a client inserted before 0021 ends `natural`, `full_name = name`; the checks reject a legal row with `last_name`. Search: a client `Ana` + `Pérez` is found by `ana pér` (also with `nameOnly`) and sorts by full name; `clientName` in quotes list and search uses the full name; document number matches only with `searchDocument`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; `pnpm db:generate --name client_data`, review SQL.
- [ ] **Step 4:** `pnpm db:generate` → "No schema changes"; `pnpm exec drizzle-kit check` → OK; integration tests → PASS (adjust legacy fingerprint tests only if they fail).
- [ ] **Step 5:** Commit (`feat: client data columns and full name`).

### Task 3: API rules, add-on and PDF

**Files:**
- Create: `modules/clients/clients.rules.ts`
- Modify: `modules/clients/clients.{service,module}.ts`, `modules/quotes/quotes.{service,module,pdfContext,pdf}.ts`, `lib/errors/constants.ts`, `apps/web/src/locales/{es,en}/api.json`
- Test: `modules/clients/test/clients.data.int.test.ts`, `modules/quotes/test/quotes.pdf.test.ts`, `quotes.pdfTx.int.test.ts`

**Interfaces — Consumes:** Tasks 1, 2.
**Produces:**
- `assertClientWrite(data: ClientWriteFields, options: { storedType?: ClientType; taxData: boolean }): void` — order: `CLIENT_TYPE_IMMUTABLE` (stored type given and `data.clientType` differs), `FEATURE_NOT_ENABLED` (`!taxData && writesTaxData`; `clientType` is not counted on update), `CLIENT_FIELD_NOT_ALLOWED` (`!isAllowedForClientType`)
- Error codes `ErrorCodes.client.TYPE_IMMUTABLE`, `FIELD_NOT_ALLOWED` (`BAD_REQUEST`)
- `ClientsService(repo, taxData)`; `QuotesService` takes `clientTaxData` and calls `assertClientWrite` on `newClient` in create and update
- `QuotePdfContextRepository(db, tenantId, includeDocument)`; `client.documentNumber: string | null`; payload `client.document_number`, omitted when empty

- [ ] **Step 1: Failing tests**
  - With add-on: create natural and legal; legal with `lastName` → `CLIENT_FIELD_NOT_ALLOWED`; update changing type → `CLIENT_TYPE_IMMUTABLE`; same type accepted.
  - Without (tenant seeded with `features: []`): create legal or with `documentNumber` → `FEATURE_NOT_ENABLED`; create natural with `lastName`, `birthDate`, `gender`, `phoneType` works; editing a client that has a stored document keeps it; a legal client edits name and phone.
  - Clearing: update with `email: ''`, `phone: null`, `lastName: ''` stores null; omitted keeps.
  - Quote with `newClient` legal and add-on off → `FEATURE_NOT_ENABLED`, no quote and no client rows; with add-on, creates legal client with razón social.
  - Tenant isolation: updating another tenant's client → `CLIENT_NOT_FOUND`.
  - PDF: `client.name` is the full name; `document_number` present with add-on, absent without it or without number.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `pnpm --filter api test:int` → PASS.
- [ ] **Step 5:** Commit (`feat: client type rules and tax data add-on in the API`).

### Task 4: Client form, detail and lists

**Files:**
- Modify: `features/clients/components/{ClientForm,CreateClientModal,EditClientModal,ClientCard,columns}.tsx`, `components/detail/{ClientInfoCard,ClientDetailPage,ClientQuotesTab}.tsx`, `features/clients/{helpers.ts,hooks/useClientRowActions.ts}`, `features/payments/components/PaymentsFilterChips.tsx`, `features/quotes/components/builder/ClientSection.tsx` (option labels), `locales/{es,en}/clients.json`
- Create: `features/clients/components/{ClientTaxFields,ClientPersonalFields}.tsx`
- Test: `features/clients/test/helpers.test.ts`

**Interfaces — Consumes:** Tasks 1–3.
**Produces:**
- `toClientFormValues(client)` and `toClientPayload(values, { mode: 'create' | 'edit', clientType, taxData })`: drops fields the type or the add-on does not allow (never sends them as `null`); on edit sends `null` for allowed fields left blank; `birthDate` as `YYYY-MM-DD`

- [ ] **Step 1: Failing tests** — payload: without add-on no `clientType`/`documentType`/`documentNumber` keys, also on edit; legal has no `lastName`/`birthDate`/`gender`; edit with blank email → `email: null`; create with blank → no key; every enum value has a label in both locales.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Form order: type (add-on only; `Segmented`, disabled on edit), name (label "Razón social" when legal), last name, document type and number, email, phone type and phone, birth date (`WrapperDatePicker`, future disabled), gender, address, notes. Fields in pairs from `sm:`. Detail card shows loaded data, document rows only with the add-on. Display names use `fullName`.
- [ ] **Step 4:** `pnpm --filter web test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: client data in the client screens`).

### Task 5: Quick client in the quote builder

**Files:**
- Modify: `features/quotes/{quotes.store.ts,helpers.ts}`, `components/builder/{ClientSection,QuotePreview/index}.tsx`, `locales/{es,en}/quotes.json`
- Create: `features/quotes/components/builder/NewClientFields.tsx` (both forms in `ClientSection` use it)
- Test: `features/quotes/test/newClient.test.ts`

**Interfaces — Consumes:** Task 1.
**Produces:** `NewClientDraft` adds `clientType: ClientType` and `lastName: string`; `toNewClientPayload(draft)` omits `lastName` for legal and omits `clientType` when `natural`.

- [ ] **Step 1: Failing tests** — the two rules above; `lastName` blank omitted; preview name joins name and last name for natural only.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: type selector only with `useFeature('clientTaxData')`; legal shows "Razón social" and hides last name; switching to legal clears `lastName`.
- [ ] **Step 4:** `pnpm --filter web test`, `pnpm check-types` → PASS.
- [ ] **Step 5:** Commit (`feat: client type in the quote's new client form`).

### Task 6: Demo data, docs and final verification

**Files:** Modify `db/seeds/clients.ts` (`SeedClient` gains the new optional fields; some demo clients get last name, document, and two are legal), `docs/backend/architecture.md` (client data and add-on rules). Test: `db/seeds/test/seed.demo.int.test.ts`.

- [ ] **Step 1: Failing test** — each demo tenant has at least one legal client and one natural client with a document.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement and write the doc section.
- [ ] **Step 4:** `pnpm test`, `pnpm --filter api test:int`, `pnpm check-types`, `NEXT_DIST_DIR=.next-prepush pnpm --filter web build` (only with no dev server running) → PASS.
- [ ] **Step 5:** Commit (`docs: client data`). Report what the user should try in the running app.
