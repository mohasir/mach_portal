# PDF de la factura Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generar, guardar y descargar el PDF de una factura vigente con la plantilla `invoice` de docgen, más el ajuste «Notas de la factura».

**Architecture:** Un `InvoicePdfGenerator` calcado de `QuotePdfGenerator` (lecturas y escritura en transacciones cortas, sin conexión mientras docgen trabaja) arma el payload desde la copia fija de la factura con un constructor puro `buildInvoicePdfPayload`, que reutiliza los helpers de `quotes.pdf.ts`. El PDF se guarda en columnas nuevas de `invoices`; la web agrega «Descargar PDF» al detalle.

**Tech Stack:** Express 5 · tRPC v11 · Drizzle · Postgres RLS · Zod v4 · Vitest · Next 15 · AntD v6 · i18next.

**Spec:** `docs/superpowers/specs/2026-12-06-factura-pdf-design.md` (contrato de docgen cerrado en ese documento; docgen implementa su lado en otra sesión).

## Global Constraints

- Comentarios en inglés y solo para el porqué; ninguno que cite el chat o el pedido.
- Esquema: cambiar el schema TS → `pnpm db:generate` → revisar el SQL → migrar; nunca `db:push`. Tras la migración, `db:generate` debe decir «No schema changes».
- Todo query con `tenantEq`; ids de `input` resueltos por lecturas de la organización; sin revelar si existe en otra (no encontrado).
- Tests de integración solo contra `mach_test`: `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mach_test pnpm test:int` desde `apps/api`. Nunca `mach_db`. Nunca levantar servidores.
- Web: mobile-first, lucide, sin `uppercase`, sin estilos inline ni hex, textos en `es` y `en`.
- Límites de docgen (caracteres, no bytes): organización y cliente 120 por campo; footer 80 por línea; título 60; `payment_instructions.name` 60; `details` hasta 8 líneas de 320; `notes` 1000. Los valores en blanco no se envían.
- `status`, evento, depósito, términos y detalle por línea no se envían.
- Sin commit ni push sin OK explícito; no stagear `apps/web/next-env.d.ts`; sin líneas de atribución.

## Review Focus

- Factura anulada con PDF ya generado: ni `generatePdf` ni el detalle exponen la URL. Test en Task 4.
- Cliente o producto editados después de emitir: el payload sale de la copia. Test en Task 3.
- `payment_instructions` con `details` largo o con claves vacías: recorte por caracteres y sin líneas en blanco. Test en Task 3.
- Docgen caído: la factura no cambia y se puede reintentar. Test en Task 4.
- Notas ausentes o en blanco: no viajan. Test en Task 3.

---

### Task 1: Permiso, esquemas, errores y textos

**Files:**
- Modify: `packages/guards/src/core/scopedActions.ts`, `packages/guards/src/mappings/permissions.matrix.ts`, `packages/guards/src/mappings/rolesPermissions.matrix.ts`
- Modify: `packages/schemas/src/invoices.ts`
- Modify: `apps/api/src/lib/errors/constants.ts`
- Modify: `apps/web/src/locales/{es,en}/api.json`
- Test: `apps/api/src/lib/rbac/test/scopedActions.test.ts`, `packages/guards/src/mappings/test/roleTemplates.test.ts`, `packages/schemas` test de invoices si existe (`apps/api/src/modules/invoices/test/invoices.schema.test.ts`)

**Interfaces:**
- Produces: `ACTIONS.REGENERATE_PDF` sobre `RESOURCES.INVOICE` (ya existe la constante `REGENERATE_PDF = 'regenerate_pdf'`); `INVOICE_NOTES_MAX = 1000`; `updateInvoiceSettingsSchema` con `notes: string` (trim, máximo `INVOICE_NOTES_MAX`, vacío permitido); `ErrorCodes.invoice.PDF_NOT_ALLOWED = 'INVOICE_PDF_NOT_ALLOWED'` y `ErrorCodes.invoice.PDF_GENERATION_FAILED = 'INVOICE_PDF_GENERATION_FAILED'`.

- [ ] **Step 1: Write the failing tests**
  - `invoices.schema.test.ts`: `updateInvoiceSettingsSchema` acepta `notes` vacío y de 1000 caracteres; rechaza 1001 con `invoices:validation.notesTooLong`; recorta espacios.
  - `scopedActions.test.ts`: `SCOPED_ACTIONS[RESOURCES.INVOICE]` incluye `regenerate_pdf`.
  - `roleTemplates.test.ts`: Superadmin y Admin tienen `invoice.regenerate_pdf`; Operator no.

- [ ] **Step 2: Run to verify they fail** — `pnpm --filter @repo/guards test` y `pnpm --filter api exec vitest run invoices.schema scopedActions`. Expected: FAIL.

- [ ] **Step 3: Implement**
  - `RESOURCES.INVOICE` en `scopedActions.ts`: `[READ, CREATE, ACTIONS.VOID, ACTIONS.REGENERATE_PDF]`.
  - `permissions.matrix.ts`: acciones de `INVOICE` pasan a `[CREATE, READ, VOID, REGENERATE_PDF]`.
  - `rolesPermissions.matrix.ts`: `INVOICE_FULL = [CREATE, READ, VOID, REGENERATE_PDF]` (Operator sigue con `[CREATE, READ]`).
  - `updateInvoiceSettingsSchema`: agregar `notes` con mensaje `invoices:validation.notesTooLong`; exportar `INVOICE_NOTES_MAX`.
  - `constants.ts`: los dos códigos nuevos bajo `invoice`.
  - `api.json` es/en: `INVOICE_PDF_NOT_ALLOWED` («No se puede generar el PDF de una factura anulada») y `INVOICE_PDF_GENERATION_FAILED` («No se pudo generar el PDF de la factura. Intenta de nuevo en unos minutos»), y su equivalente en inglés.

- [ ] **Step 4: Run to verify they pass** — mismos comandos. Expected: PASS. Corre también `pnpm check-types` (la matriz de roles de la web y sus tests pueden pedir la fila nueva; ajústalos).

---

### Task 2: Datos y ajuste de notas

**Files:**
- Modify: `apps/api/src/db/schema/invoices.ts`, `apps/api/src/db/schema/config.ts`
- Create: migración generada `apps/api/drizzle/0024_*.sql` (+ snapshot)
- Modify: `apps/api/src/modules/invoices/invoices.repository.ts`, `invoices.service.ts`, `invoices.resource.ts`
- Test: `apps/api/src/modules/invoices/test/invoices.settings.int.test.ts`, `invoices.read.int.test.ts`, `apps/api/src/db/scripts/test/migration.0024.int.test.ts`

**Interfaces:**
- Consumes: `updateInvoiceSettingsSchema` con `notes` (Task 1).
- Produces: columnas `invoices.pdfUrl`, `pdfKey`, `pdfGeneratedAt` (nulas); `appSettings.invoiceNotes` (`text('invoice_notes')`, nulo). `InvoicesRepository.findSettings()` devuelve `{ prefix, settlement, notes: string }` (`''` si no hay) y `updateSettings(prefix, settlement, notes)`. `invoiceDetailResource` expone `pdfUrl` y `pdfGeneratedAt`, ambos `null` cuando la factura está anulada.

- [ ] **Step 1: Write the failing tests**
  - `invoices.settings.int.test.ts`: guardar y leer `notes`; vaciarlas deja `''`.
  - `invoices.read.int.test.ts`: el detalle trae `pdfUrl: null` sin PDF; con PDF guardado trae url y fecha; tras anular, ambos `null` aunque la fila los conserve.
  - `migration.0024.int.test.ts` (patrón de `migration.0023`): las tres columnas y `invoice_notes` existen y son nulas por defecto.

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run --config vitest.int.config.ts invoices.settings invoices.read migration.0024` desde `apps/api` con `TEST_DATABASE_URL`. Expected: FAIL.

- [ ] **Step 3: Implement**
  - Agregar columnas en los schemas TS; `pnpm db:generate`; revisar que el SQL solo tenga cuatro `ADD COLUMN`; `pnpm db:migrate` sobre `mach_test`.
  - Repository: seleccionar las tres columnas en `findById`; `findSettings`/`updateSettings` con `notes` (`trim() || null` al guardar, `?? ''` al leer, en la misma transacción que ya existe).
  - Service: pasar `input.notes` a `updateSettings`.
  - Resource: `InvoiceDetailRow` suma `pdfUrl`, `pdfKey`, `pdfGeneratedAt`; `invoiceDetailResource` los expone como `pdfUrl`/`pdfGeneratedAt` solo si `storedStatus !== 'voided'`; `pdfKey` no sale.

- [ ] **Step 4: Run to verify they pass** — mismo comando, más `pnpm db:generate` (Expected: «No schema changes») y `pnpm check-types`.

---

### Task 3: Tipos, cliente y constructor del payload

**Files:**
- Modify: `apps/api/src/lib/pdfService/types.ts`, `apps/api/src/lib/pdfService/client.ts`
- Modify: `apps/api/src/modules/quotes/quotes.pdf.ts` (exportar `configured`, `fit`, `buildBrand`, `buildOrganization`, `buildFooter`, `buildFees`; sus parámetros pasan a `Pick<QuotePdfContext, ...>` donde solo usen marca y nombre; el comportamiento de la cotización no cambia)
- Create: `apps/api/src/modules/invoices/invoices.pdf.ts`
- Test: `apps/api/src/modules/invoices/test/invoices.pdf.test.ts`, `apps/api/src/lib/pdfService/test/client.test.ts`, `apps/api/src/modules/quotes/test/quotes.pdf.test.ts` (debe seguir verde sin cambios)

**Interfaces:**
- Produces:
  - `InvoicePdfRequest` con `template: 'invoice'`, `tenant_id`, `brand?`, `organization`, `footer?`, `locale`, `currency`, `issue_date`, `totals: { total: number }`, `document_number`, `client: QuotePdfClient`, `items: { description: string; quantity: number; total: number }[]`, `fees?: QuotePdfFee[]`, `payment_instructions?: { name: string; details?: string[] }`, `notes?: string`.
  - `generateInvoicePdf(payload: InvoicePdfRequest): Promise<QuotePdfResponse>` en `client.ts`; `generateQuotePdf` conserva su firma y ambos comparten una función interna que hace el `fetch` (mismo timeout, cabeceras y errores).
  - `InvoicePdfContext = { tenantId: string; organizationName: string; currency: string; branding: Branding; notes: string | null }`.
  - `buildInvoicePdfPayload(row: InvoiceDetailRow, lines: InvoiceLineRow[], context: InvoicePdfContext): InvoicePdfRequest` en `invoices.pdf.ts`.

- [ ] **Step 1: Write the failing tests** (`invoices.pdf.test.ts`, todo con filas en memoria)
  - `maps the frozen copy`: cliente, `document_number`, `issue_date` en zona del negocio, `items` solo de líneas `line`, `totals.total` = total de la factura.
  - `fees`: descuento negativo, un cargo por tasa de impuesto con su porcentaje y los cargos `charge`; items brutos + fees = total.
  - `omits what docgen ignores`: no hay claves `status`, `event`, `deposit`, `terms_and_conditions`, `sku`, `details`.
  - `payment instructions`: `{ name, details }` con las claves aplanadas a `Clave: valor`, sin líneas en blanco; recorte a 60 caracteres en `name`, 8 líneas y 320 caracteres por línea; sin método, la clave no existe; `type` no viaja.
  - `notes`: se envían recortadas a 1000 caracteres por code point; `null` o solo espacios no viajan.
  - `client fields`: valores en blanco no viajan y cada uno se recorta a 120.
  - `uses the copy, not live data`: el builder no recibe nada de la cotización ni del cliente vivo (solo `row`, `lines` y `context`).
  - `client.test.ts`: `generateInvoicePdf` usa el mismo timeout de 30 s y reporta un aborto como `pdf service request failed: timed out`.

- [ ] **Step 2: Run to verify they fail** — `pnpm --filter api exec vitest run invoices.pdf client.test quotes.pdf`. Expected: FAIL (módulo no existe).

- [ ] **Step 3: Implement** según las firmas. Notas de enfoque: `summarizeLineTaxes` (de `@repo/schemas`) ya agrupa por tasa y recibe el total de impuestos como respaldo; las filas `line` de la factura tienen `taxRate`/`taxAmount` con la misma forma. Los importes viajan en unidades (`/ 100`) igual que la cotización. Etiquetas de descuento e impuesto: las de `QUOTE_PDF_LABELS[locale]`.

- [ ] **Step 4: Run to verify they pass** — mismo comando. Expected: PASS, incluidas las pruebas existentes de cotización.

---

### Task 4: Generador, módulo y router

**Files:**
- Create: `apps/api/src/modules/invoices/invoices.pdfContext.ts`, `apps/api/src/modules/invoices/invoices.pdfGenerator.ts`
- Modify: `apps/api/src/modules/invoices/invoices.repository.ts` (`setPdfInfo`, `findPdfSource`), `invoices.module.ts`, `invoices.router.ts`
- Test: `apps/api/src/modules/invoices/test/invoices.pdf.int.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `InvoicePdfContextRepository(db, tenantId).load(): Promise<InvoicePdfContext>` (organización, moneda de `app_settings`, `getBranding`, `notes` de `app_settings.invoice_notes`).
  - `InvoicesRepository.setPdfInfo(id, { url, key }): Promise<boolean>` (fija `pdfGeneratedAt = now`); `InvoicesRepository.findPdfSource(id, ownerId?)` devuelve `{ row: InvoiceDetailRow, lines: InvoiceLineRow[] } | undefined` con los datos de PDF incluidos (puede reutilizar `findById`).
  - `InvoicePdfGenerator(runInTenant, repositoriesFor: (tx) => { invoices: InvoicesRepository; context: InvoicePdfContextRepository })` con `generate(id: string, ownerId?: string, options?: { force?: boolean })` que devuelve el detalle de la factura (`invoiceDetailResource`).
  - `invoicesPdfModule(ctx: ShortTxCtx)` y router: `invoices.generatePdf` (`guardedShortTxProcedure({ invoice: [READ] })`, alcance `invoiceScope(ctx, READ)`) e `invoices.regeneratePdf` (`guardedShortTxProcedure({ invoice: [REGENERATE_PDF] })`, alcance `invoiceScope(ctx, REGENERATE_PDF)`, `force: true`), ambos con `input: { id: uuid }`.

- [ ] **Step 1: Write the failing tests** (patrón de `quotes.pdfTx.int.test.ts`: `vi.mock('../../../lib/pdfService/client')` con `generateInvoicePdf` simulado)
  - `generates, stores and returns the pdf`: guarda `pdfUrl`, `pdfKey` y `pdfGeneratedAt`; el payload enviado tiene `template: 'invoice'` y el número de la factura.
  - `reuses the stored pdf`: segunda llamada a `generatePdf` no llama a docgen; `regeneratePdf` sí y reemplaza el guardado.
  - `voided invoice`: `generatePdf` y `regeneratePdf` fallan con `INVOICE_PDF_NOT_ALLOWED`, docgen no se llama y la URL ya guardada no sale del detalle.
  - `docgen failure leaves the invoice untouched`: error del cliente → `INVOICE_PDF_GENERATION_FAILED`, sin cambios en columnas, y un reintento posterior funciona.
  - `no connection held while docgen works`: sin conexiones `idle in transaction` del rol de la app durante la llamada simulada lenta.
  - `scope and isolation`: factura de otra organización → no encontrado; con alcance «propio», factura de otro usuario → no encontrado; Operator no puede `regeneratePdf` (FORBIDDEN); con el módulo apagado, `FEATURE_NOT_ENABLED`.

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run --config vitest.int.config.ts invoices.pdf` con `TEST_DATABASE_URL`. Expected: FAIL.

- [ ] **Step 3: Implement.** Mismo esqueleto que `QuotePdfGenerator.generate`: una transacción corta lee la fuente y arma el payload (si la factura no existe o está fuera de alcance → `NOT_FOUND`; si está anulada → `PDF_NOT_ALLOWED`; si ya tiene PDF y no hay `force`, sale devolviendo el detalle sin llamar a docgen); fuera de la transacción se llama a `generateInvoicePdf` (cualquier error → log y `PDF_GENERATION_FAILED`, igual que la cotización); otra transacción corta guarda con `setPdfInfo` y devuelve el detalle. El tenant sale siempre de `ctx`.

- [ ] **Step 4: Run to verify they pass** — mismo comando, más la suite de `invoices` completa y `pnpm check-types`. Expected: PASS.

---

### Task 5: Web

**Files:**
- Modify: `apps/web/src/features/invoices/{types.ts,helpers.ts}`, `hooks/useInvoiceMutations.ts`, `hooks/useInvoiceSettings.ts` si hace falta, `components/InvoiceDetailPage.tsx`, `components/InvoicingSettingsCard.tsx`
- Modify: `apps/web/src/lib/auth/useCan.ts` (hook `useCanRegenerateInvoicePdf` o uso directo de `useCan`), `apps/web/src/locales/{es,en}/invoices.json`
- Modify: `apps/web/src/features/roles/lib/permissionMatrix.ts` y su test si la matriz de roles lista las acciones por recurso
- Test: `apps/web/src/features/invoices/test/helpers.test.ts`

**Interfaces:**
- Consumes: `invoices.generatePdf`/`regeneratePdf`, `pdfUrl`/`pdfGeneratedAt` del detalle, `notes` de los ajustes.
- Produces: `canDownloadInvoicePdf({ status })` (falso si `voided`) y `canRegenerateInvoicePdf({ status, canRegenerate, hasPdf })` en `helpers.ts`; hooks `useGenerateInvoicePdf()` y `useRegenerateInvoicePdf()` que invalidan `invoices` y abren el archivo con el cache-buster (reutilizar `withPdfCacheBuster` de `features/quotes/helpers.ts`; si `features` no puede importarse entre sí, moverlo a `apps/web/src/lib/pdf.ts` y que cotizaciones lo importe de ahí).

- [ ] **Step 1: Write the failing tests** (`helpers.test.ts`): `canDownloadInvoicePdf` es falso solo con `voided`; `canRegenerateInvoicePdf` exige permiso, factura no anulada y PDF existente.

- [ ] **Step 2: Run to verify they fail** — `pnpm --filter web exec vitest run invoices`. Expected: FAIL.

- [ ] **Step 3: Implement**
  - Detalle: acción «Descargar PDF» (abre el guardado si hay `pdfUrl`; si no, llama a `generatePdf` con estado de carga) y, con permiso y PDF existente, «Regenerar PDF» con confirmación (patrón de la cotización). Oculto si está anulada. Primero móvil: botones a ancho completo en pantalla chica.
  - Ajustes → Facturación: campo «Notas de la factura» (`Input.TextArea`, `maxLength` = `INVOICE_NOTES_MAX`, contador, ayuda que explique que se imprime al pie de la factura), dentro de la misma `Form`/`FieldRow`.
  - Textos es/en en `invoices.json` (`detail.downloadPdf`, `detail.regeneratePdf`, `detail.regenerateConfirmTitle`, `detail.regenerateConfirmContent`, `settings.notes`, `settings.notesCaption`, `validation.notesTooLong`); etiqueta de la acción en `roles.json` ya existe (`regenerate_pdf`).

- [ ] **Step 4: Run to verify they pass** — `pnpm --filter web exec vitest run` y `pnpm check-types`. Expected: PASS. Describir al usuario qué probar; no levantar el servidor.

---

### Task 6: Docs y verificación final

**Files:**
- Modify: `docs/backend/architecture.md` (§14.12 Facturación: PDF, contrato con docgen, regla de anuladas, `invoice_notes`)
- Modify: `docs/frontend/architecture.md` (nota breve del PDF en la feature de facturación)

- [ ] **Step 1:** Actualizar ambos documentos con lo mínimo que cambia el patrón (generador de transacciones cortas, orden de despliegue docgen → portal).
- [ ] **Step 2:** `pnpm check-types && pnpm test`; luego, desde `apps/api`, `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mach_test pnpm test:int` y `pnpm db:generate`. Expected: todo en verde y «No schema changes».
- [ ] **Step 3:** Dejar los cambios sin commit y reportar al usuario: qué probar en la web (descargar, regenerar, anulada sin botón, notas en ajustes) y que el portal no puede salir hasta que docgen tenga `invoice` en QA.
