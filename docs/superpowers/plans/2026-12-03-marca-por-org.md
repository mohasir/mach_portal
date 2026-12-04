# Marca por organización en el PDF de cotización — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada organización configure su marca desde la consola de plataforma y que su cotización se genere con la plantilla `quote` de docgen.

**Architecture:** Tabla `tenant_branding` gestionada por plataforma (la app solo lee, como `tenant_profile`). La consola la edita por tRPC y sube el logo por una ruta Express con un guard de plataforma nuevo. El generador de PDF lee marca, nombre y moneda en su transacción de tenant y arma el payload `quote`.

**Tech Stack:** Express 5, tRPC v11, Drizzle, sharp, multer, Zod (`@repo/schemas`), Next.js 15, AntD v6, Tailwind v4, i18next, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-marca-por-org-design.md`. Contrato de docgen: `../docgen/docs/superpowers/specs/2026-12-03-fase2-marca-por-org-design.md`.

## Global Constraints

- Rama `feat/marca-por-org`; sin worktrees.
- **No hacer commit, push ni merge sin OK explícito del usuario.** En cada paso "Commit": parar, mostrar qué entra y esperar. Sin OK, seguir sin commitear. Commits sin líneas de atribución a Claude.
- No levantar servidores, no probar en vivo, no leer `.env*`, no correr `db:migrate` contra la base del usuario.
- Leer `docs/backend/architecture.md` (§8, §11, §12, §15) antes de tocar la API, y `docs/frontend/architecture.md` y `styling-guide.md` antes de tocar la web.
- Comentarios en inglés y solo para explicar un porqué.
- Web mobile-first; iconos `lucide-react`; sin `uppercase`, estilos inline ni hex hardcodeados; textos en `es` y `en`.
- Límites: título 60; `display_name` y contacto 120; hasta 2 líneas de pie de 80; colores `#RRGGBB`; logo PNG/JPEG/WebP de máx. 2 MB.
- `locale` `es` | `en`, por defecto `es`. Sin elección de tipografía.
- Timeout hacia docgen: 30 000 ms.
- `pnpm --filter api test:int` necesita el Postgres de pruebas; si no está disponible, avisar al usuario en vez de levantarlo.

## Review Focus

1. Un logo de menos de 2 MB (JPEG/WebP fotográfico) que al convertirse a PNG supere 2 MB: debe rechazarse al subirlo, no romper cada PDF después. (Tarea 3)
2. Campos del formulario vaciados: se guardan como `null` y no viajan a docgen; un `""` en un color daría 400. (Tareas 1 y 4)
3. Guardar la marca no borra el logo, y subir un logo en una org sin fila no inventa otros valores. (Tarea 3)
4. Nombre de organización de más de 120 caracteres: se recorta, no falla la generación. (Tarea 4)
5. Cotización creada de noche en UTC: `issue_date` es la fecha del negocio y no cambia al regenerar. (Tarea 4)

---

### Task 1: Esquemas y tabla `tenant_branding`

**Files:**
- Create: `packages/schemas/src/branding.ts`, `apps/api/src/db/schema/tenantBranding.ts`, `apps/api/src/lib/tenancy/branding.ts`
- Create: `apps/api/drizzle/0018_tenant_branding.sql` (generada), `apps/api/src/db/rls/test/tenantBranding.rls.int.test.ts`
- Modify: `packages/schemas/src/index.ts`, `apps/api/src/db/schema/index.ts`, `apps/api/src/db/schema/platformAuditLog.ts`, `apps/api/src/db/rls/policy.ts`, `apps/api/src/db/scripts/verifyMultitenant.ts`, `apps/api/src/db/rls/test/rlsMigration.int.test.ts`
- Test: `apps/api/src/lib/tenancy/test/branding.schema.test.ts`

**Interfaces — Produces:**
- `@repo/schemas`: `BRAND_LOCALES = ['es','en']`, `BrandLocale`, `DEFAULT_BRAND_LOCALE = 'es'`, `BRAND_TITLE_MAX = 60`, `BRAND_TEXT_MAX = 120`, `BRAND_FOOTER_LINES_MAX = 2`, `BRAND_FOOTER_LINE_MAX = 80`, `BRAND_LOGO_MAX_SIZE_BYTES = 2 * 1024 * 1024`, `BRAND_LOGO_ALLOWED_MIME_TYPES` (png, jpeg, webp).
- `updateBrandingSchema`: `colorPrimary`, `colorOnPrimary`, `colorTableRowBand`, `colorMutedText` (`#RRGGBB` | null); `title`, `displayName`, `email`, `phone`, `address`, `website`, `social` (string | null, recortados, `''` → `null`); `footerLines: string[]` (vacías descartadas); `locale: BrandLocale`.
- `consoleUpdateBrandingInputSchema = consoleOrganizationIdSchema.extend(updateBrandingSchema.shape)`; tipo `ConsoleUpdateBrandingInput`.
- `lib/tenancy/branding.ts`: `type Branding = UpdateBrandingInput & { logoUrl: string | null; logoKey: string | null }`; `getBranding(executor: Executor, tenantId: string): Promise<Branding>` (sin fila: nulos, `footerLines: []`, `locale: 'es'`); `saveBranding(executor: Executor, tenantId: string, patch: Partial<Omit<typeof tenantBranding.$inferInsert, 'tenantId'>>): Promise<void>` (upsert).
- `PLATFORM_AUDIT_ACTIONS` suma `'branding.set'`, `'branding.logo.set'`, `'branding.logo.remove'`.

- [ ] **Step 1: Tests que fallan**

`branding.schema.test.ts`:

```ts
const base = { colorPrimary: null, colorOnPrimary: null, colorTableRowBand: null, colorMutedText: null,
  title: null, displayName: null, email: null, phone: null, address: null, website: null, social: null,
  footerLines: [], locale: 'es' };

it('turns blank texts into null and drops blank footer lines', () => {
  const parsed = updateBrandingSchema.parse({ ...base, title: '  ', phone: ' 555 ', footerLines: ['', ' Hola '] });
  expect(parsed).toMatchObject({ title: null, phone: '555', footerLines: ['Hola'] });
});
it.each(['', 'red', '#FFF', '#12345G'])('rejects the color %j', (colorPrimary) => {
  expect(updateBrandingSchema.safeParse({ ...base, colorPrimary }).success).toBe(false);
});
it('rejects texts over the limits', () => {
  for (const patch of [{ title: 'a'.repeat(61) }, { email: 'a'.repeat(121) },
    { footerLines: ['a', 'b', 'c'] }, { footerLines: ['a'.repeat(81)] }, { locale: 'fr' }]) {
    expect(updateBrandingSchema.safeParse({ ...base, ...patch }).success).toBe(false);
  }
});
```

`tenantBranding.rls.int.test.ts`: copiar la estructura de `tenantProfile.rls.int.test.ts` con los mismos casos: el rol app solo ve su fila; sin tenant no ve ninguna; `INSERT` falla y `UPDATE`/`DELETE` afectan 0 filas; el rol platform escribe ambas.

- [ ] **Step 2:** `pnpm --filter api test -- branding.schema` → FAIL (`updateBrandingSchema` no existe).

- [ ] **Step 3: Implementar** los esquemas (reusar `HEX_COLOR_RE` de `fields.ts`, exportándolo), la tabla y los helpers. Tabla: columnas de la spec §4 en snake_case, `footer_lines jsonb` no nulo por defecto `[]`, `locale text` no nulo por defecto `'es'`, checks `logo_url`/`logo_key` ambas o ninguna y `locale IN ('es','en')`, policy `tenantReadPolicy('tenant_branding')`, `.enableRLS()`.

- [ ] **Step 4: Migración.** `pnpm --filter api db:generate --name tenant_branding`. Revisar el SQL y añadir al final, como en `0008_tenant_profile.sql`, el comentario sobre `FORCE` y `ALTER TABLE "tenant_branding" FORCE ROW LEVEL SECURITY;`. Sin backfill.

- [ ] **Step 5: Registrar la tabla** en `PLATFORM_MANAGED_TABLES`, en `READABLE_PLATFORM_TABLES` y el texto de ayuda de `verifyMultitenant.ts`, y en la lista esperada de `rlsMigration.int.test.ts` (antes de `tenant_features`).

- [ ] **Step 6:** `pnpm --filter api test` y `pnpm --filter api test:int` → PASS. `pnpm check-types` → sin errores.

- [ ] **Step 7: Commit** (con OK): `feat(api): tenant_branding table and branding schemas`

---

### Task 2: Consola — leer y guardar la marca

**Files:**
- Create: `apps/api/src/modules/console/branding/branding.service.ts`, `branding.router.ts`, `branding.resource.ts`
- Modify: `apps/api/src/modules/console/console.module.ts`, `console.router.ts`
- Test: `apps/api/src/modules/console/test/branding.int.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `ConsoleBrandingService(organizations: OrganizationsRepository, db: Database)` con `get({ organizationId }): Promise<BrandingResource>` y `update(input: ConsoleUpdateBrandingInput, actor: { userId: string }): Promise<BrandingResource>`; `BrandingResource = Omit<Branding, 'logoKey'>`; tRPC `console.branding.get` (input `consoleOrganizationIdSchema`) y `console.branding.update`.

- [ ] **Step 1: Test que falla** (usar `consoleCallerFor` y los helpers de `features.int.test.ts`):
  - `get` sin fila → `{ logoUrl: null, locale: 'es', footerLines: [], title: null, ... }` y sin `logoKey`.
  - `update` guarda, `get` lo devuelve, y queda una fila en `platform_audit_log` con `action: 'branding.set'`, el `tenantId` y los campos como `payload`.
  - `update` sobre una fila con `logoUrl`/`logoKey` los conserva.
  - Organización inexistente → `NOT_FOUND` con `TENANT_NOT_FOUND`.
  - Usuario sin flag de plataforma → `FORBIDDEN` en `get` y `update`.
- [ ] **Step 2:** `pnpm --filter api test:int -- console/test/branding` → FAIL.
- [ ] **Step 3: Implementar** siguiendo `catalog.service.ts`: guardado y `recordPlatformAudit` en la misma transacción.
- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5: Commit** (con OK): `feat(api): console endpoints for organization branding`

---

### Task 3: Logo — conversión, guard de plataforma y ruta

**Files:**
- Create: `apps/api/src/lib/images/processLogo.ts`, `apps/api/src/core/express/middleware/guardPlatformSession.ts`, `apps/api/src/modules/console/branding/branding.express.ts`
- Modify: `branding.service.ts`, `apps/api/src/server.ts`, `apps/api/src/lib/errors/constants.ts`, `apps/web/src/locales/{es,en}/api.json`
- Test: `apps/api/src/lib/images/test/processLogo.test.ts`, `apps/api/src/modules/console/test/brandingLogo.int.test.ts`

**Interfaces:**
- Produces: `BRAND_LOGO_MAX_SIDE = 800`; `processLogo(input: Buffer): Promise<Buffer>` (PNG; lanza `InvalidImageError` o `LogoTooLargeError`).
- `ConsoleBrandingService.setLogo(organizationId: string, input: Buffer, actor): Promise<BrandingResource>` y `removeLogo(organizationId: string, actor): Promise<BrandingResource>`.
- `guardPlatformSession(database?: Database): RequestHandler`; deja `res.locals.platformUserId` y `res.locals.platformDb`.
- `createBrandingLogoRouter(database?: Database)`: `POST /:organizationId/logo` (campo `file`) y `DELETE /:organizationId/logo`; montado en `/api/uploads/branding`.
- `ErrorCodes.branding`: `INVALID_LOGO: 'BRANDING_INVALID_LOGO'`, `LOGO_TOO_LARGE: 'BRANDING_LOGO_TOO_LARGE'`, `UPLOAD_FAILED: 'BRANDING_LOGO_UPLOAD_FAILED'`.

- [ ] **Step 1: Tests que fallan.**
  - `processLogo`: un PNG con canal alfa sale PNG, conserva alfa y su lado mayor es ≤ 800; un JPEG sale PNG; un SVG y bytes basura lanzan `InvalidImageError`; una imagen de ruido aleatorio de 800×800 con alfa (PNG resultante > 2 MB) lanza `LogoTooLargeError`.
  - Servicio (storage simulado como en `products.images.int.test.ts`): `setLogo` en una org sin fila sube a `t/{orgId}/brand/<uuid>.png` con `image/png`, guarda url y key y deja el resto por defecto; un segundo `setLogo` usa otra key y borra la anterior; `removeLogo` deja `logoUrl: null` y borra el archivo; si la transacción falla, se borra lo recién subido; cada operación audita (`branding.logo.set` / `branding.logo.remove`, payload `{ logoKey }`) y no toca los colores ya guardados.
  - Guard: sin sesión 401; usuario sin flag 403; con `mustChangePassword` 403 `MUST_CHANGE_PASSWORD`; administrador pasa. Seguir el patrón de `core/express/middleware/test`.
- [ ] **Step 2:** `pnpm --filter api test -- processLogo` y `pnpm --filter api test:int -- brandingLogo` → FAIL.
- [ ] **Step 3: Implementar.** `processLogo` reusa `IMAGE_ALLOWED_FORMATS` e `IMAGE_MAX_INPUT_PIXELS`, con import dinámico de sharp y `autoOrient`. El guard aplica los mismos chequeos que `platformProcedure`, leyendo el flag de la base y la sesión con `disableCookieCache`. La ruta usa `createUploadMiddleware` y `createUploadErrorHandler`; `organizationId` inexistente → 404 `TENANT_NOT_FOUND`. La subida a R2 ocurre fuera de la transacción; el borrado del anterior, después del commit con `runInBackground`.
- [ ] **Step 4:** Confirmar que `corsMiddleware` admite `DELETE` y añadir los tres códigos a `api.json`: es "El logo no es una imagen PNG, JPEG o WebP válida" / "El logo es demasiado pesado (máximo 2 MB una vez convertido)" / "No se pudo subir el logo"; equivalentes en `en`.
- [ ] **Step 5:** Los comandos del Step 2 → PASS; `pnpm check-types` limpio.
- [ ] **Step 6: Commit** (con OK): `feat(api): organization logo upload from the platform console`

---

### Task 4: PDF con la plantilla `quote`

**Files:**
- Create: `apps/api/src/modules/quotes/quotes.pdfContext.ts`, `quotes.pdfLabels.ts`
- Modify: `apps/api/src/lib/pdfService/types.ts`, `client.ts`, `apps/api/src/lib/utils/date.ts`, `apps/api/src/modules/quotes/quotes.pdf.ts`, `quotes.service.ts` (`QuotePdfRepositories`, `QuotePdfGenerator`), `quotes.module.ts`
- Test: `apps/api/src/modules/quotes/test/quotes.pdf.test.ts`, `quotes.pdfTx.int.test.ts`, `apps/api/src/lib/pdfService/test/client.test.ts`

**Interfaces:**
- Consumes: `getBranding`, `Branding`, `BrandLocale`.
- Produces: `type QuotePdfContext = { tenantId: string; organizationName: string; currency: string; branding: Branding }`; `class QuotePdfContextRepository(db: Executor, tenantId: string) { load(): Promise<QuotePdfContext> }` (moneda de `app_settings`, `'USD'` sin fila).
- `buildQuotePdfPayload(quoteRow, lines, charges, catalog, template, context: QuotePdfContext): QuotePdfRequest`.
- `dateInBusinessTimezone(date: Date): string` (`YYYY-MM-DD`); `todayInBusinessTimezone` pasa a usarla.
- `PDF_SERVICE_TIMEOUT_MS = 30_000`.
- `QuotePdfRequest`: `template: 'quote'`, `tenant_id`, `brand?: { logo_url?; colors?: { primary?; on_primary?; table_row_band?; muted_text? }; title?; footer_lines? }`, `organization: { name; email?; phone?; address?; website?; social? }`, `locale: BrandLocale`, `currency`, `issue_date`, `totals: { total: number }`, más los campos actuales.

- [ ] **Step 1: Tests que fallan.** En `quotes.pdf.test.ts`, un `context` de prueba con `locale: 'en'` mantiene los textos actuales; `quoteRow` suma `createdAt` y `total`. Casos nuevos:
  - Sin marca: `template: 'quote'`, `tenant_id`, `organization` igual a `{ name }`, sin clave `brand`, `currency`, `totals: { total: quoteRow.total / 100 }`.
  - Marca completa: mapeo exacto a `brand` y `organization`; `displayName` reemplaza al nombre.
  - Marca parcial (solo `colorPrimary`): `brand` es `{ colors: { primary } }`; ningún valor `null` ni `''` en el payload.
  - Nombre de 150 caracteres → `organization.name` de 120.
  - `createdAt: new Date('2026-03-02T02:00:00Z')` → `issue_date: '2026-03-01'`.
  - `locale: 'es'`: `Descuento`, `Impuesto`, `Impuesto (7%)`, `(Incluido)`, `(Elige hasta 2)`.

  `client.test.ts`: con `fetch` simulado, la llamada lleva un `signal`; un aborto se reporta como `pdf service request failed: ...`.

  `quotes.pdfTx.int.test.ts`: el payload recibido por el mock lleva el `tenant_id`, el nombre y la marca **del tenant del llamador** (sembrar marca distinta en `a` y `b`), y sigue sin transacción abierta durante la llamada.
- [ ] **Step 2:** `pnpm --filter api test -- quotes.pdf client` y `pnpm --filter api test:int -- quotes.pdfTx` → FAIL.
- [ ] **Step 3: Implementar.** Etiquetas en un catálogo `Record<BrandLocale, ...>`. El generador carga el contexto dentro de la misma transacción que las líneas. `client.ts` usa `AbortSignal.timeout`. Eliminar `mach_quote`.
- [ ] **Step 4:** Comandos del Step 2 → PASS; `pnpm test` y `pnpm check-types` limpios.
- [ ] **Step 5: Commit** (con OK): `feat(api): generate quote PDFs with the organization's branding`

---

### Task 5: Pestaña Marca en la consola

**Files:**
- Create: `apps/web/src/features/console/components/BrandingTab.tsx`, `BrandingForm.tsx`, `BrandingLogoField.tsx`; `hooks/useOrganizationBranding.ts`, `useSaveBranding.ts`, `useBrandingLogo.ts`
- Modify: `components/OrganizationDetailPage.tsx`, `hooks/useInvalidateConsole.ts`, `helpers.ts`, `types.ts`, `apps/web/src/locales/{es,en}/console.json`
- Test: `apps/web/src/features/console/test/branding.test.ts`

**Interfaces:**
- Consumes: `console.branding.get/update`, `POST|DELETE /api/uploads/branding/:organizationId/logo`, los límites de `@repo/schemas`.
- Produces: `type ConsoleBranding = RouterOutputs['console']['branding']['get']`; en `helpers.ts`, `toBrandingFormValues(branding: ConsoleBranding): BrandingFormValues` y `toBrandingInput(organizationId: string, values: BrandingFormValues): ConsoleUpdateBrandingInput`; `BrandingFormValues` usa `undefined` para lo vacío y `footerLine1` / `footerLine2`.

- [ ] **Step 1: Test que falla:** `toBrandingInput` convierte campos ausentes en `null` y arma `footerLines` solo con las líneas con texto; `toBrandingFormValues` reparte las líneas y convierte `null` en `undefined`; ambos hacen ida y vuelta.
- [ ] **Step 2:** `pnpm --filter web test -- branding` → FAIL.
- [ ] **Step 3: Implementar** helpers y hooks (patrón `useSetCatalogKind`; `useInvalidateConsole` suma `trpc.console.branding.pathFilter()`; la subida del logo sigue `useProductImages.ts`).
- [ ] **Step 4: UI.** Pestaña `branding` tras `catalog`. Bloques: logo (vista previa, subir/reemplazar, quitar con confirmación), colores (`ColorPicker` sin alfa, con limpiar para volver al defecto), idioma, datos de la organización y pie. Una columna en móvil, dos desde `sm`. Guardar deshabilitado sin cambios (`useIsFormUnchanged`). Estados de carga y error como `HistoryTab`. La subida del logo es independiente del botón Guardar y no debe pisar cambios sin guardar del formulario.
- [ ] **Step 5: Textos.** `detail.tabs.branding` ("Marca" / "Branding"), la sección `branding.*` y `history.audit.branding.set` ("Marca actualizada"), `history.audit.branding.logo.set` ("Logo actualizado"), `history.audit.branding.logo.remove` ("Logo eliminado"), con sus equivalentes en `en`.
- [ ] **Step 6:** `pnpm --filter web test`, `pnpm --filter web check-types` y `pnpm --filter web lint` → limpios.
- [ ] **Step 7: Commit** (con OK): `feat(web): branding tab in the platform console`

---

### Task 6: Documentación y verificación final

**Files:** Modify: `docs/backend/architecture.md` (§15, con subsección de marca: tabla platform-managed, ruta de logo, plantilla `quote`, orden de despliegue y `ASSET_HOSTS`).

- [ ] **Step 1:** Escribir la subsección.
- [ ] **Step 2:** `pnpm test`, `pnpm --filter api test:int`, `pnpm check-types` → todo PASS.
- [ ] **Step 3:** Entregar al usuario la lista de prueba manual: migrar; configurar marca y logo en móvil y escritorio; regenerar una cotización en `es` y `en`; revisar una org sin marca; confirmar en docgen QA que `ASSET_HOSTS` incluye el host público de R2.
- [ ] **Step 4: Commit** (con OK): `docs: organization branding architecture notes`
