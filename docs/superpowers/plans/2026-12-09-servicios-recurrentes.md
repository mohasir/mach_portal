# Servicios recurrentes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Los productos pueden ser recurrentes y cada línea de cotización lleva el período al que corresponde, visible en el builder, el PDF de la cotización y la factura.

**Architecture:** Un add-on `recurringServices` habilita un campo `billingPeriod` en el producto. La línea de cotización congela `periodType` (copia del producto) y guarda `periodStart`; la factura copia ambos. Las reglas de período y la etiqueta viven en una sola función pura de `@repo/schemas`, usada por la API (validación, PDFs) y por la web (selector, etiquetas).

**Tech Stack:** Express 5, tRPC v11, Drizzle (Postgres, RLS), Zod, Next 15, AntD v6, Tailwind v4, i18next, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-servicios-recurrentes-design.md`

## Global Constraints

- Periodicidades: `week`, `biweekly`, `month`, `quarter`, `year`. Sin valor = producto puntual.
- Inicio válido por periodicidad: semana → lunes; quincena → día 1 o 16; mes → día 1; trimestre → 1 de enero, abril, julio u octubre; año → 1 de enero.
- Etiquetas (es / en): `Marzo 2027` / `March 2027`; `1.ª quincena de marzo 2027` / `1st half of March 2027`; `T1 2027` / `Q1 2027`; `2027`; `Semana del 1 de marzo de 2027` / `Week of March 1, 2027`.
- La API nunca recibe el tipo de período del cliente: lo toma del producto. El cliente envía solo `periodStart`.
- La fecha de "hoy" para el valor por defecto la calcula el cliente; la API no asume zona horaria.
- El contrato con el servicio de PDF no cambia: el período va dentro del texto de `description`.
- Comentarios en inglés y solo si explican un porqué. Web: mobile-first, AntD v6 + Tailwind, `lucide-react`, sin inline styles ni hex, sin `uppercase`, fechas con `dayjs` vía `src/lib/date`, botones de AntD (no `<button>` nativos).
- Leer `docs/backend/architecture.md` antes de las tareas 3–5 y `docs/frontend/architecture.md` antes de las tareas 6–8.
- Esquema: cambiar el schema TS → `pnpm --filter api db:generate` → revisar el SQL → el usuario corre `db:migrate`. No `db:push`.
- Los tests de integración necesitan `TEST_DATABASE_URL` (en `.env`, que nunca se lee): el usuario los corre; los pasos lo marcan como **(usuario)**.
- Sin commits ni push sin OK explícito del usuario. Cada tarea termina en verificación, no en commit.
- Tests dirigidos por tarea; suite completa solo al final (Tarea 9).

## Review Focus

- Un producto deja de ser recurrente o el add-on se apaga, y se reenvía una línea ya cotizada con su período: debe conservarse sin error (Tarea 4).
- Se cambia solo el período de una línea guardada: cuenta como línea modificada y se valida (Tarea 4).
- `periodStart` fuera de la regla (`2027-03-02` para mensual), con formato inválido (`2027-02-30`) o en bisiesto (`2028-02-29`) (Tareas 1 y 4).
- Crear y facturar un borrador o una cotización nueva con línea recurrente: el período llega a la factura (Tarea 5).
- Se restaura del caché una línea cuyo producto cambió de periodicidad o dejó de ser recurrente: no debe quedar con un período que ya no aplica (Tarea 6).

---

### Task 1: Reglas y etiquetas de período en `@repo/schemas`

**Files:**
- Create: `packages/schemas/src/billingPeriods.ts`
- Modify: `packages/schemas/src/index.ts` (export)
- Test: `packages/schemas/src/test/billingPeriods.test.ts`

**Interfaces:**
- Produces (todo exportado desde `@repo/schemas`):
  - `BILLING_PERIODS` (`readonly ['week','biweekly','month','quarter','year']`), `billingPeriodSchema` (`z.enum`), `type BillingPeriod`.
  - `type PeriodLocale = 'es' | 'en'`.
  - `periodStartContaining(period: BillingPeriod, date: string): string` — `date` y retorno en `YYYY-MM-DD`.
  - `biweeklyStart(month: string, half: 1 | 2): string` — `month` en `YYYY-MM`.
  - `isPeriodStart(period: BillingPeriod, date: string): boolean` — `false` para formato o fecha inválidos.
  - `formatBillingPeriod(period: BillingPeriod, start: string, locale: PeriodLocale): string`.
  - `describeWithPeriod(name: string, period: { type: BillingPeriod; start: string } | null, locale: PeriodLocale): string` — `"{name} — {etiqueta}"` o `name`.

- [ ] **Step 1: Escribir los tests que fallan** — aserciones exactas:
  - `periodStartContaining('week','2027-03-03')` → `'2027-03-01'`; `('week','2026-12-31')` → `'2026-12-28'`; `('biweekly','2027-03-20')` → `'2027-03-16'`; `('biweekly','2027-03-15')` → `'2027-03-01'`; `('month','2027-03-20')` → `'2027-03-01'`; `('quarter','2027-05-20')` → `'2027-04-01'`; `('year','2027-05-20')` → `'2027-01-01'`.
  - `biweeklyStart('2027-03', 2)` → `'2027-03-16'`.
  - `isPeriodStart`: `('month','2027-03-01')` true; `('month','2027-03-02')` false; `('week','2027-03-01')` true; `('week','2027-03-02')` false; `('biweekly','2027-03-16')` true; `('quarter','2027-02-01')` false; `('month','2027-02-30')` false; `('month','no-es-fecha')` false; `('biweekly','2028-02-16')` true.
  - `formatBillingPeriod`: las diez etiquetas de Global Constraints (cinco periodicidades × es/en) con `start` `2027-03-01` (mes, quincena 1.ª, semana), `2027-01-01` (trimestre, año).
  - `describeWithPeriod('Redes sociales', {type:'month',start:'2027-03-01'}, 'es')` → `'Redes sociales — Marzo 2027'`; con `null` → `'Redes sociales'`.
  - `BILLING_PERIODS` es igual a la lista que usa el esquema de Drizzle (se completa en Tarea 2).
- [ ] **Step 2: Correr** `pnpm --filter @repo/schemas exec vitest run src/test/billingPeriods.test.ts` — Expected: FAIL (módulo inexistente).
- [ ] **Step 3: Implementar** las funciones con aritmética en UTC (`Date.UTC`), sin `dayjs` ni `Intl`; nombres de mes y de trimestre en tablas es/en dentro del archivo. La semana empieza en lunes.
- [ ] **Step 4: Correr** el mismo comando — Expected: PASS.

### Task 2: Esquema de datos, add-on y migración

**Files:**
- Modify: `apps/api/src/db/schema/catalog.ts` (`products.billingPeriod`), `apps/api/src/db/schema/quotes.ts` (`quoteLines.periodType`, `quoteLines.periodStart`), `apps/api/src/db/schema/invoices.ts` (`invoiceLines.periodType`, `invoiceLines.periodStart`), `packages/guards/src/features/registry.ts`, `apps/web/src/locales/{es,en}/common.json` (nombre del add-on)
- Create: migración `apps/api/drizzle/0029_*.sql` (generada)
- Test: `packages/guards/src/features/test/registry.test.ts`, test de listas iguales en `apps/api/src/db/schema/test/`

**Interfaces:**
- Consumes: `BILLING_PERIODS` (Tarea 1).
- Produces: columnas `products.billing_period text null`, `quote_lines.period_type text null`, `quote_lines.period_start date null`, `invoice_lines.period_type`, `invoice_lines.period_start` (igual). `CHECK` en `products` con la lista; en `quote_lines` e `invoice_lines`, `period_type` y `period_start` ambos nulos o ambos con valor. Clave de feature `recurringServices` (`kind: 'addon'`, `requires: []`).

- [ ] **Step 1: Test que falla** en `registry.test.ts` para que `recurringServices` exista como add-on sin dependencias; y un test que compare la lista literal del esquema Drizzle con `BILLING_PERIODS` (mismo patrón que el de `uomDimensionEnum`; la lista se duplica en el esquema porque drizzle-kit no compila los paquetes del workspace).
- [ ] **Step 2: Correr** los dos tests — Expected: FAIL.
- [ ] **Step 3: Implementar** las columnas y la clave de feature; agregar `"recurringServices": "Servicios recurrentes"` / `"Recurring services"` junto a `extraCharges` en `common.json`.
- [ ] **Step 4: Generar la migración** con `pnpm --filter api db:generate`, revisar el SQL (solo `ALTER TABLE ... ADD COLUMN` y los `CHECK`) y avisar al usuario para que corra `db:migrate`. **(usuario)**
- [ ] **Step 5: Correr** los tests de Step 1 — Expected: PASS.

### Task 3: Producto — escritura y lectura de `billingPeriod`

**Files:**
- Modify: `packages/schemas/src/catalog.ts` (`productMutationFields`), `apps/api/src/modules/products/products.service.ts`, `products.repository.ts` (create, update y duplicate), `products.resource.ts`, `products.module.ts`
- Test: `apps/api/src/modules/products/test/products.billingPeriod.int.test.ts`

**Interfaces:**
- Consumes: `billingPeriodSchema` (Tarea 1), columna (Tarea 2).
- Produces: `billingPeriod: BillingPeriod | null` en el recurso de producto; `productMutationFields.billingPeriod: billingPeriodSchema.nullable().optional()` (omitido conserva al actualizar, `null` borra). `ProductsService` recibe `recurringActive: boolean` (módulo: `ctx.features.has('recurringServices')`).

- [ ] **Step 1: Escribir los tests de integración** **(usuario corre)**: crear con `billingPeriod: 'month'` y add-on activo lo guarda y lo devuelve; sin el add-on falla con `featureNotEnabled('recurringServices')`; actualizar con `null` lo borra y omitido lo conserva; duplicar conserva la periodicidad; con el add-on apagado un producto que ya la tenía la sigue devolviendo; aislamiento entre organizaciones (un producto de otra org no se ve ni se edita).
- [ ] **Step 2: Implementar** el campo en el schema Zod y en las tres operaciones del repositorio; en el servicio, escribir `billingPeriod` (valor no vacío) exige `recurringActive`, igual que `uomId` exige `unitsActive`.
- [ ] **Step 3: Verificar** `pnpm check-types` sin errores; el usuario corre el archivo de tests. **(usuario)**

### Task 4: Cotización — período por línea

**Files:**
- Modify: `packages/schemas/src/quotes.ts` (`quoteLineInputSchema.periodStart`), `apps/api/src/modules/quotes/quotes.service.ts`, `quotes.validation.ts`, `quotes.repository.ts`, `quotes.resource.ts`, `quotes.module.ts`; códigos de error junto a `quote.NOT_EDITABLE` (buscar con grep dónde se define y traduce, y replicar)
- Test: `apps/api/src/modules/quotes/test/quotes.periods.int.test.ts`; `apps/api/src/modules/quotes/test/quotes.validation.test.ts` (si no existe, crear) para `matchStoredLines`

**Interfaces:**
- Consumes: `isPeriodStart`, `BillingPeriod` (Tarea 1); columnas (Tarea 2); `billingPeriod` del producto (Tarea 3).
- Produces: `quoteLineInputSchema.periodStart: z.iso.date().optional()`; recurso de línea con `periodType: BillingPeriod | null` y `periodStart: string | null`; `QuotesRepository.findProductBillingPeriods(productIds: string[]): Promise<Map<string, BillingPeriod | null>>`; `QuotesService` recibe `recurringActive: boolean`; errores `quote.PERIOD_REQUIRED` y `quote.PERIOD_INVALID`.

- [ ] **Step 1: Test unitario de `matchStoredLines`** (nombre: `a stored line only matches a resend with the same period`): dos líneas iguales salvo `periodStart` no se emparejan; con el mismo `periodStart` sí; una línea almacenada sin período y un reenvío sin período sí.
- [ ] **Step 2: Correr** `pnpm --filter api exec vitest run src/modules/quotes/test/quotes.validation.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar** `periodStart` en `LineShape` y en `lineKey` (`line.periodStart ?? null`); `storedLinesWithSelections` incluye `periodStart` de la fila; el select de líneas de `findLinesWithOptions` y el recurso incluyen `periodType` y `periodStart`. Volver a correr — Expected: PASS.
- [ ] **Step 4: Tests de integración** **(usuario corre)**, uno por regla:
  - Línea nueva de producto recurrente con add-on activo y `periodStart` válido: se guarda con `periodType` igual a la periodicidad del producto.
  - Sin `periodStart` → `PERIOD_REQUIRED`; `2027-03-02` en producto mensual → `PERIOD_INVALID`; `2027-02-30` → `PERIOD_INVALID`; `2028-02-16` en quincenal → válido.
  - Línea de producto puntual con `periodStart` → `PERIOD_INVALID`.
  - Con el add-on apagado, una línea nueva con `periodStart` → `PERIOD_INVALID`; una línea ya guardada, reenviada tal cual, se conserva con su período.
  - Producto que dejó de ser recurrente: la línea guardada reenviada conserva `periodType` y `periodStart`.
  - Cambiar solo el `periodStart` de una línea guardada la valida como modificada y actualiza el período.
  - Aislamiento: un producto de otra organización no resuelve su periodicidad.
- [ ] **Step 5: Implementar** en el servicio: tras `matchStoredLines`, para las líneas no emparejadas, calcular el tipo con `findProductBillingPeriods` y validar `periodStart` con las reglas anteriores (`recurringActive` apagado o producto puntual ⇒ `periodStart` no permitido; recurrente y activo ⇒ obligatorio y `isPeriodStart`); las emparejadas conservan `periodType` y `periodStart` almacenados. Aplicar lo mismo en `create` (todas las líneas son nuevas). `PricedQuoteLine` y `buildLineRows` llevan `periodType` y `periodStart`.
- [ ] **Step 6: Verificar** `pnpm check-types`; el usuario corre los tests de integración. **(usuario)**

### Task 5: Factura y PDFs

**Files:**
- Modify: `apps/api/src/modules/invoices/invoices.repository.ts` (select de líneas de la cotización y filas de `invoiceLines`), `invoices.resource.ts`, `invoices.pdf.ts`, `apps/api/src/modules/quotes/quotes.pdf.ts`
- Test: `apps/api/src/modules/invoices/test/invoices.periods.int.test.ts`; test unitario de `buildItems` en `apps/api/src/modules/quotes/test/` (seguir el archivo de tests de PDF existente)

**Interfaces:**
- Consumes: `describeWithPeriod` (Tarea 1); columnas y recurso de línea (Tareas 2 y 4).
- Produces: recurso de línea de factura con `periodType` y `periodStart`; `description` del PDF = `describeWithPeriod(name, period, locale)`.

- [ ] **Step 1: Test unitario** de `buildItems` (quotes.pdf.ts): una línea con período mensual produce `description: 'Redes sociales — Marzo 2027'` en es y `'Redes sociales — March 2027'` en en; una sin período produce el nombre solo.
- [ ] **Step 2: Correr** ese test — Expected: FAIL.
- [ ] **Step 3: Implementar** el cambio en `quotes.pdf.ts` e `invoices.pdf.ts` (usan el `locale` que ya tienen en contexto). Correr — Expected: PASS.
- [ ] **Step 4: Tests de integración** **(usuario corre)**: emitir factura de una cotización con una línea recurrente copia `periodType` y `periodStart` a `invoice_lines`; `createAndInvoice` con `quoteId` de un borrador y con cotización nueva hace lo mismo; el recurso de la factura los devuelve.
- [ ] **Step 5: Implementar** la copia en el select y en las filas de `invoiceLines`, y exponer los campos en `invoices.resource.ts`. Verificar `pnpm check-types`.

### Task 6: Web — tipos, helpers y borrador en caché

**Files:**
- Modify: `apps/web/src/features/quotes/quotes.store.ts` (`LineDraft`), `helpers.ts` (`toQuoteLineInputs`, `toBuilderState`), `lineHelpers.ts`, `draftCache.ts`, `components/builder/QuickLineBuilder/index.tsx` y `components/builder/LineBuilder/index.tsx` (donde se llama `addLine`)
- Test: `apps/web/src/features/quotes/test/linePeriods.test.ts`, `apps/web/src/features/quotes/test/draftCache.test.ts`

**Interfaces:**
- Consumes: `BillingPeriod`, `periodStartContaining` (Tarea 1); `billingPeriod` en el producto y `periodType`/`periodStart` en el detalle (Tareas 3 y 4).
- Produces:
  - `LineDraft` gana `periodType?: BillingPeriod; periodStart?: string`; `updateLine` acepta `periodStart` en su payload.
  - `newLinePeriod(product: { billingPeriod: BillingPeriod | null }, enabled: boolean, today: string): { periodType?: BillingPeriod; periodStart?: string }` en `lineHelpers.ts`.
  - `syncLinePeriods(state: QuoteBuilderState, products: ReadonlyMap<string, BillingPeriod | null>): QuoteBuilderState` en `draftCache.ts`.

- [ ] **Step 1: Tests que fallan** (nombres y aserciones):
  - `newLinePeriod({billingPeriod:'month'}, true, '2027-03-20')` → `{periodType:'month', periodStart:'2027-03-01'}`; con `enabled: false` o `billingPeriod: null` → `{}`.
  - `toQuoteLineInputs` incluye `periodStart` solo cuando la línea lo trae y nunca envía `periodType`.
  - `toBuilderState` copia `periodType` y `periodStart` de las líneas del detalle.
  - `syncLinePeriods`: una línea cuyo producto ahora es puntual pierde `periodType` y `periodStart`; una cuyo producto cambió de `month` a `year` recalcula `periodStart` con `periodStartContaining('year', línea.periodStart)` y toma el nuevo tipo; una sin cambios queda igual.
- [ ] **Step 2: Correr** `pnpm --filter web exec vitest run src/features/quotes/test/linePeriods.test.ts src/features/quotes/test/draftCache.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar** los helpers y los campos; en ambos builders, `addLine` incluye `...newLinePeriod(product, useFeature('recurringServices'), dayjs().format('YYYY-MM-DD'))`. En `QuoteBuilderPage`, al restaurar el borrador, aplicar `syncLinePeriods` tras `dropMissingProducts`.
- [ ] **Step 4: Correr** el mismo comando — Expected: PASS; luego `pnpm --filter web check-types`.

### Task 7: Web — periodicidad en el formulario y detalle del producto

**Files:**
- Modify: `apps/web/src/features/catalog/components/ProductForm.tsx` (y `buildProductPayload` donde se define), `ProductDetailPage.tsx`, `apps/web/src/locales/{es,en}/catalog.json`
- Test: `apps/web/src/features/catalog/test/` (el archivo de tests de `buildProductPayload`, o uno nuevo `productBillingPeriod.test.ts`)

**Interfaces:**
- Consumes: `BILLING_PERIODS` (Tarea 1); `useFeature('recurringServices')`.
- Produces: el payload incluye `billingPeriod` (valor o `null`) solo con el add-on activo.

- [ ] **Step 1: Test que falla**: con el add-on activo, un valor `'month'` produce `billingPeriod: 'month'` y "Puntual" produce `billingPeriod: null`; con el add-on apagado el payload no trae la clave.
- [ ] **Step 2: Correr** el test — Expected: FAIL.
- [ ] **Step 3: Implementar** un `Select` "Periodicidad" (Puntual, Semanal, Quincenal, Mensual, Trimestral, Anual) después de la unidad, visible solo con el add-on, con `Form.Item` + `FieldLabel`; mostrar la periodicidad en el detalle del producto. Textos en es y en.
- [ ] **Step 4: Correr** el test — Expected: PASS; `pnpm --filter web check-types`.

### Task 8: Web — selector y visualización del período

**Files:**
- Create: `apps/web/src/features/quotes/components/builder/LinePeriod.tsx`
- Modify: `QuickLineCard.tsx` y `LineBuilder/LineCard.tsx`, `apps/web/src/features/quotes/components/QuoteLineItem.tsx`, `QuotePreview/index.tsx`, `detail/QuoteIncludedServicesCard.tsx`, `apps/web/src/features/invoices/components/InvoiceDetailPage.tsx`, `apps/web/src/locales/{es,en}/{quotes,invoices}.json`
- Test: `apps/web/src/features/quotes/test/linePeriodLabel.test.ts`

**Interfaces:**
- Consumes: `formatBillingPeriod`, `periodStartContaining`, `biweeklyStart` (Tarea 1); `LineDraft.periodType/periodStart` y `updateLine` (Tarea 6).
- Produces: `LinePeriod({ periodType: BillingPeriod; periodStart: string; readOnly?: boolean; onChange: (periodStart: string) => void })`; `QuoteLineItem` gana la prop opcional `period?: string` que se muestra bajo el nombre.

- [ ] **Step 1: Test que falla** de la función pura que traduce lo elegido en el selector a un inicio válido: para `week`, `month`, `quarter` y `year` equivale a `periodStartContaining(tipo, fechaElegida)`; para `biweekly`, a `biweeklyStart(mes, mitad)`. Asertar que cada resultado cumple `isPeriodStart`.
- [ ] **Step 2: Correr** el test — Expected: FAIL.
- [ ] **Step 3: Implementar** `LinePeriod`: un botón de AntD con la etiqueta (`formatBillingPeriod`, idioma tomado del store de locale existente) que abre `WrapperDialog` con el selector del tipo, hecho con `WrapperDatePicker` (`picker` semana, mes, trimestre o año); para quincena, selector de mes más `Segmented` 1.ª / 2.ª. Con `readOnly` solo muestra la etiqueta. Mobile-first.
- [ ] **Step 4: Conectar**: `QuickLineCard` y `LineCard` muestran `LinePeriod` cuando la línea tiene `periodType` y llaman `updateLine(key, { periodStart })`; el preview, `QuoteIncludedServicesCard` y el detalle de la factura pasan `period` con la etiqueta formateada.
- [ ] **Step 5: Correr** el test y `pnpm --filter web check-types` — Expected: PASS y sin errores.

### Task 9: Verificación final

- [ ] **Step 1:** `pnpm check-types` en el monorepo — Expected: sin errores (si falla por `.next/types` viejos, pedir al usuario que detenga el dev server y borre `apps/web/.next`).
- [ ] **Step 2:** `pnpm test` — Expected: todo en verde; los tests de integración los corre el usuario con `TEST_DATABASE_URL`. **(usuario)**
- [ ] **Step 3:** Entregar al usuario la lista de pruebas manuales: activar el add-on desde la consola; marcar un producto como mensual; armar una cotización y ver el mes actual por defecto; cambiar el mes; ver el período en el preview, el PDF de la cotización, la factura y su PDF; crear y facturar un borrador; apagar el add-on y comprobar que lo ya emitido conserva el período.
- [ ] **Step 4:** Preguntar al usuario si quiere commit y push.
