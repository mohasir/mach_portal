# Perfil de la organización Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El superadmin de una organización configura su marca y su documento desde Configuración.

**Architecture:** `tenant_branding` pasa a ser una tabla aislada por organización, escribible por el rol `app`. Un módulo `organizationProfile` y una ruta de logo reutilizan la lógica de marca de `lib/tenancy`, compartida con la consola. En la web, los formularios de la consola pasan a `features/branding` y reciben un adaptador de datos.

**Tech Stack:** Express 5, tRPC v11, Drizzle (RLS), Next 15, AntD v6, Tailwind v4, i18next, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-perfil-organizacion-design.md`

## Global Constraints

- Leer `docs/backend/architecture.md` y `docs/frontend/architecture.md` antes de tocar cada lado.
- Recurso: `organization_profile`, acciones `view` y `update`. No va en las plantillas de Admin ni Operator y no se mapea a ningún módulo.
- El `tenant_id` sale siempre de la sesión, nunca del input.
- Logo: `BRAND_LOGO_ALLOWED_MIME_TYPES`, `BRAND_LOGO_MAX_SIZE_BYTES`, clave `tenant/{tenantId}/brand/{uuid}.png`, errores `ErrorCodes.branding.*`.
- Web mobile-first; sin botones con estilo outlined en lo nuevo; sin `uppercase`; iconos lucide; textos en `es` y `en`.
- Comentarios en inglés y solo para explicar el porqué.
- Sin commits: CLAUDE.md exige OK explícito. En el árbol hay además cambios sin commitear del seed `--demo=prod`; no mezclarlos ni revertirlos.
- Pruebas de integración solo contra `mach_test` con `TEST_DATABASE_URL` inline, sin imprimir la contraseña. Por tarea, solo sus pruebas; la suite completa al final.

Comando de integración (desde `apps/api`), abreviado abajo como `INT <patrón>`:

```bash
TEST_DATABASE_URL="postgres://$(docker exec postgres-local printenv POSTGRES_USER || echo postgres):$(docker exec postgres-local printenv POSTGRES_PASSWORD)@localhost:5432/mach_test" pnpm exec vitest run --config vitest.int.config.ts <patrón> 2>&1 | sed -E 's#postgres(ql)?://[^ ]+#<url>#g'
```

## Review Focus

- Cuenta sin fila de marca que sube el logo antes de guardar nada: la fila se crea y el resto queda por defecto (Task 3).
- Guardar Marca no borra Documento ni el logo, y al revés (Task 2 y Task 4).
- Usuario con ver y sin editar: la API rechaza guardar y subir; los formularios salen deshabilitados y sin botones de logo (Task 3 y Task 4).
- Cambiar de organización con la sección abierta no muestra la marca anterior (Task 5).
- Reemplazar el logo desde la organización borra el archivo anterior, también si lo subió la consola (Task 3).

---

### Task 1: Permiso y política de la tabla

**Files:**
- Modify: `packages/guards/src/constants/resources.ts`, `packages/guards/src/mappings/permissions.matrix.ts`, `packages/guards/src/mappings/rolesPermissions.matrix.ts` (solo la entrada `SUPERADMIN`)
- Modify: `apps/api/src/db/schema/tenantBranding.ts`, `apps/api/src/db/rls/policy.ts`, `apps/api/src/db/scripts/verifyMultitenant.ts`
- Create: `apps/api/drizzle/0027_tenant_branding_isolation.sql` (generada)
- Test: `apps/api/src/db/rls/test/tenantBranding.rls.int.test.ts`, `rlsMigration.int.test.ts`, `apps/api/src/db/schema/test/tenantTables.test.ts`, `apps/api/src/db/seeds/test/seed.demo.int.test.ts`, `packages/guards/src/mappings/test/roleTemplates.test.ts`

**Interfaces:**
- Produces: `RESOURCES.ORGANIZATION_PROFILE = 'organization_profile'`; `tenant_branding` con `tenantIsolationPolicy` y dentro de `TENANT_TABLES`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tenantBranding.rls.int.test.ts`, reemplazar los casos que exigen que `app` no escriba (con sus mismos helpers `asApp`/`platform`):

```ts
it('lets the app role write the row of its own organization', async () => {
  await asApp(tenantA, (tx) => tx`UPDATE tenant_branding SET title = 'Own' WHERE tenant_id = ${tenantA}`);
  expect(await titleOf(tenantA)).toBe('Own');
});

it('keeps the app role from writing the row of another organization', async () => {
  await asApp(tenantA, async (tx) => {
    const updated = await tx`UPDATE tenant_branding SET title = 'X' WHERE tenant_id = ${tenantB}`;
    const deleted = await tx`DELETE FROM tenant_branding WHERE tenant_id = ${tenantB}`;
    expect([updated.count, deleted.count]).toEqual([0, 0]);
  });
  await expect(
    asApp(tenantA, (tx) => tx`INSERT INTO tenant_branding (tenant_id) VALUES (${tenantB})`),
  ).rejects.toThrow(/row-level security/);
});
```

En `rlsMigration.int.test.ts`, quitar el objeto de `tenant_branding` de la lista esperada de políticas de solo lectura. En `seed.demo.int.test.ts`, agregar `'tenant_branding'` a `UNSEEDED_TABLES` (el seed no la llena) y ajustar su comentario. En `roleTemplates.test.ts`:

```ts
it('gives the organization profile to no template but the owner', () => {
  for (const template of ROLE_TEMPLATES) {
    expect(template.permissions.map((p) => p.resource)).not.toContain('organization_profile');
  }
  expect(isCatalogPermission('organization_profile', 'view')).toBe(true);
  expect(isCatalogPermission('organization_profile', 'update')).toBe(true);
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `INT db/rls/test` y `pnpm --filter @repo/guards exec vitest run roleTemplates`
Expected: FAIL en escritura propia (RLS) y en `isCatalogPermission`.

- [ ] **Step 3: Implementar**

Agregar el recurso (`VIEW_UPDATE` en la matriz de permisos y en `SUPERADMIN`). En el schema, cambiar `tenantReadPolicy` por `tenantIsolationPolicy('tenant_branding')` y actualizar su comentario. Sacar `tenant_branding` de `PLATFORM_MANAGED_TABLES` y de `READABLE_PLATFORM_TABLES`, agregarlo a `TENANT_TABLES` (orden alfabético con los `tenant_*`) y actualizar los comentarios que lo nombran. Actualizar el comentario de `saveBranding` en `lib/tenancy/branding.ts`.

- [ ] **Step 4: Generar y revisar la migración**

Run: `pnpm --filter api exec drizzle-kit generate --name tenant_branding_isolation`
Expected: SQL con `DROP POLICY "tenant_branding_tenant_read"` y `CREATE POLICY "tenant_branding_tenant_isolation" ... FOR ALL ... USING ... WITH CHECK`. `FORCE ROW LEVEL SECURITY` ya viene de `0018`. No correr `db:migrate` contra la base de desarrollo.

- [ ] **Step 5: Verificar**

Run: `INT db/` , `pnpm --filter api exec vitest run db/` y `pnpm --filter @repo/guards exec vitest run`
Expected: PASS. Si `rls.int.test.ts` falla al sembrar `tenant_branding` por sus checks, agregar el override en `VALUE_OVERRIDES`.

---

### Task 2: Leer y guardar desde la organización

**Files:**
- Create: `apps/api/src/modules/organizationProfile/organizationProfile.{repository,service,module,router}.ts`
- Modify: `apps/api/src/core/trpc/router.ts`, `apps/api/src/lib/tenancy/branding.ts`, `apps/api/src/modules/console/branding/branding.service.ts`
- Delete: `apps/api/src/modules/console/branding/branding.resource.ts` (su contenido pasa a `lib/tenancy/branding.ts`)
- Test: `apps/api/src/modules/organizationProfile/test/organizationProfile.int.test.ts`

**Interfaces:**
- Consumes: `RESOURCES.ORGANIZATION_PROFILE`; `getBranding`, `saveBranding`.
- Produces: `brandingResource(branding: Branding): BrandingResource` en `lib/tenancy/branding.ts`; `trpc.organizationProfile.get(): { branding: BrandingResource; operatingCountry: string | null }`; `trpc.organizationProfile.update(input: UpdateBrandingInput): BrandingResource`; `organizationProfileModule(ctx: TenantCtx)`.

- [ ] **Step 1: Pruebas que fallan**

Con `createTestTenant`, `createTestUser`, `addMember`, `addMemberWithGrants` y `callerFor` (con el cliente `app` para que actúe RLS, como en las otras suites de aislamiento). `input` es un `UpdateBrandingInput` completo:

```ts
it('lets the owner save and read back the branding', async () => {
  await owner.organizationProfile.update(input);
  const { branding, operatingCountry } = await owner.organizationProfile.get();
  expect(branding).toMatchObject(input);
  expect(branding).not.toHaveProperty('logoKey');
  expect(operatingCountry).toBeNull();
});

it('keeps the stored logo when saving the rest', /* fila con logoUrl previa → update conserva logoUrl */);
it('writes only its own organization', /* update en A no crea ni cambia la fila de B */);
it('refuses an admin without the permission', async () => {
  await expect(admin.organizationProfile.get()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(admin.organizationProfile.update(input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
});
it('lets a view-only role read but not save', /* addMemberWithGrants con organization_profile.view */);
```

- [ ] **Step 2:** Run `INT organizationProfile` — Expected: FAIL (`organizationProfile` no existe).

- [ ] **Step 3: Implementar**

Patrón `repository(db, tenantId) → service → module → router` con `guardedProcedure({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.VIEW | ACTIONS.UPDATE] })` e `updateBrandingSchema` como input. El repository usa `getBranding`, `saveBranding` y lee `tenantLocation.country` con `tenantEq`. Registrar `organizationProfile` en el `appRouter`. La consola importa `brandingResource` desde `lib`.

- [ ] **Step 4:** Run `INT "organizationProfile console/test"` — Expected: PASS.

---

### Task 3: Logo desde la organización

**Files:**
- Create: `apps/api/src/lib/tenancy/brandingLogo.ts`, `apps/api/src/modules/organizationProfile/organizationProfile.express.ts`
- Modify: `organizationProfile.module.ts`, `console/branding/branding.service.ts`, `apps/api/src/server.ts`
- Test: `apps/api/src/modules/organizationProfile/test/organizationLogo.int.test.ts`

**Interfaces:**
- Consumes: `brandingResource`, `getBranding`, `saveBranding`.
- Produces:

```ts
export type BrandLogo = { logoUrl: string; logoKey: string } | { logoUrl: null; logoKey: null };
// `image: null` removes the logo. `commit` stores the keys in the caller's own transaction and
// reports the key it replaced; the old file is deleted only after it commits.
export function swapBrandLogo<T>(
  tenantId: string,
  image: Buffer | null,
  commit: (logo: BrandLogo) => Promise<{ previousKey: string | null; result: T }>,
): Promise<T>;
```
`organizationLogoModule(runInTenant: TenantRunner, tenantId: string)` con `set(image: Buffer)` y `remove()`, ambos `Promise<BrandingResource>`; `createOrganizationLogoRouter(database?)` montado en `/api/uploads/organization` con `POST /logo` y `DELETE /logo`.

- [ ] **Step 1: Pruebas que fallan**

Copiar el arnés de `invoices.signature.int.test.ts` (storage mockeado, router real, `send(method, cookie, file)`):

```ts
it('stores the logo of an organization that has no branding row yet', async () => {
  const reply = await send('POST', ownerCookie);
  expect(reply.status).toBe(201);
  const [row] = await brandingRows(tenant.id);
  expect(row.logoKey).toMatch(new RegExp(`^tenant/${tenant.id}/brand/.+\\.png$`));
  expect(row.locale).toBe('es');
});
it('deletes the previous file when replacing or removing', /* fila previa con logoKey 'old.png' → POST → storage.delete('old.png') tras settleBackgroundTasks(); DELETE → columnas null */);
it('rejects a file that is not an image', /* 400 BRANDING_INVALID_LOGO, sin upload */);
it('refuses anonymous, admin without permission and view-only', /* 401 / 403 / 403, sin upload */);
```

- [ ] **Step 2:** Run `INT organizationLogo` — Expected: FAIL (no existe el router).

- [ ] **Step 3: Implementar**

Mover de `ConsoleBrandingService` a `swapBrandLogo` el procesado (`processLogo` y su mapeo a `ErrorCodes.branding`), la subida, el borrado si `commit` falla y el borrado del anterior. La consola usa `swapBrandLogo` y su `commit` conserva la auditoría `branding.logo.set` / `branding.logo.remove`. La ruta sigue `invoices.express.ts`: `guardTenantSession({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.UPDATE] })`, `createUploadMiddleware`, `createUploadErrorHandler` con `BRAND_LOGO_*` y `ErrorCodes.branding.{INVALID_LOGO,LOGO_TOO_LARGE,UPLOAD_FAILED}`.

- [ ] **Step 4:** Run `INT "organizationLogo brandingLogo"` — Expected: PASS, incluidas las de consola sin cambios.

---

### Task 4: Formularios compartidos en la web

**Files:**
- Create: `apps/web/src/features/branding/{index.ts,types.ts,helpers.ts}` y `components/{BrandingPanel,DocumentPanel,BrandingForm,DocumentForm,BrandingLogoField,BrandingColorInput,BrandingContactList}.tsx`, `hooks/useBrandingForm.ts`
- Move: esos componentes desde `features/console/components/`, y los helpers de marca desde `features/console/helpers.ts`; `test/branding.test.ts` y `test/brandingColorInput.test.ts` a `features/branding/test/`
- Move: las claves `branding.*` de `locales/{es,en}/console.json` a un namespace nuevo `locales/{es,en}/branding.json` (registrarlo en la configuración de i18n)
- Modify: `features/console/components/{BrandingTab,DocumentTab}.tsx`, `packages/schemas/src/branding.ts` (clave de `colorInvalid` al namespace nuevo)

**Interfaces:**
- Produces:

```ts
export type BrandingData = RouterOutputs['console']['branding']['get'];
export interface BrandingAdapter {
  save: (input: UpdateBrandingInput) => Promise<BrandingData>;
  isSaving: boolean;
  logo: {
    uploadUrl: string;
    onUploaded: () => void;
    onUploadError: (code: string | undefined) => void;
    remove: () => Promise<unknown>;
    isRemoving: boolean;
  };
}
export function toBrandingInput(values: BrandingFormValues): UpdateBrandingInput;
export function mergeBrandingInput(stored: BrandingData, edited: Partial<BrandingFormValues>): UpdateBrandingInput;
export function BrandingPanel(p: { branding: BrandingData; adapter: BrandingAdapter; namePlaceholder: string; defaultCountry: string | null; readOnly?: boolean }): JSX.Element;
export function DocumentPanel(p: { branding: BrandingData; adapter: BrandingAdapter; readOnly?: boolean }): JSX.Element;
```
La consola arma su adaptador con `useSaveBranding` y `useBrandingLogo` (agregando `organizationId` al guardar); `BrandingQuery` se queda en la consola.

- [ ] **Step 1: Pruebas que fallan**

Mover `branding.test.ts` y quitar `organizationId` de entradas y esperados. Agregar `features/branding/test/readOnly.test.ts` (patrón `renderToString` de `brandingColorInput.test.ts`):

```ts
it('shows no save or logo buttons when read only', () => {
  const html = renderPanel({ readOnly: true });
  expect(html).not.toContain('type="submit"');
  expect(html).not.toContain('branding:logo.upload');
});
it('shows them when editable', () => {
  expect(renderPanel({ readOnly: false })).toContain('type="submit"');
});
```

- [ ] **Step 2:** Run `pnpm --filter web exec vitest run features/branding` — Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

Con `readOnly`: `Form disabled`, sin botón de guardar y el logo solo como imagen (si `ImageUploadField` no tiene `disabled`, agregarle esa prop y probarla en el mismo test). Los textos de la descripción de cada pestaña siguen siendo de quien la monta.

- [ ] **Step 4:** Run `pnpm --filter web exec vitest run features/branding features/console` y `pnpm check-types` — Expected: PASS.

---

### Task 5: Secciones en Configuración

**Files:**
- Create: `apps/web/src/features/settings/components/{OrganizationBrandingSection,OrganizationDocumentSection}.tsx`, `features/settings/hooks/{useOrganizationProfile,useOrganizationBrandingAdapter}.ts`
- Modify: `SettingsPage.tsx`, `SettingsPageDesktop.tsx`, `SettingsPageMobile.tsx`, `features/settings/helpers.ts`, `features/roles/lib/permissionMatrix.ts` (grupo `settings`), `locales/{es,en}/{settings,roles}.json`
- Test: `apps/web/src/features/settings/test/helpers.test.ts`

**Interfaces:**
- Consumes: `trpc.organizationProfile.*`, `/api/uploads/organization/logo`, `BrandingPanel`, `DocumentPanel`, `BrandingAdapter`.
- Produces: secciones `organizationBranding` y `organizationDocument`; `SettingsSectionGateInput.canOrganizationProfile: boolean` → `visibleSettingsSections(...).organizationProfile`.

- [ ] **Step 1: Prueba que falla**

```ts
it('shows the organization profile with its permission, with or without quotes', () => {
  expect(visibleSettingsSections({ ...none, canOrganizationProfile: true }).organizationProfile).toBe(true);
  expect(visibleSettingsSections({ ...none, quotesActive: true }).organizationProfile).toBe(false);
});
```
(`none` = todas las banderas en `false`; agregar `organizationProfile` a los esperados existentes.)

- [ ] **Step 2:** Run `pnpm --filter web exec vitest run features/settings` — Expected: FAIL.

- [ ] **Step 3: Implementar**

- Grupo `t('groups.organization')` ("Organización" / "Organization") antes de `system`, con `organizationBranding.title` ("Marca" / "Branding") y `organizationDocument.title` ("Documento" / "Document"); iconos móviles `Palette` y `FileType`.
- `readOnly` = sin `organization_profile.update`.
- La query lleva la organización activa en la key (`organizationScopedKey`), para no mostrar la marca de otra al cambiar.
- `namePlaceholder` = nombre de la organización activa; `defaultCountry` = `operatingCountry`.
- Carga con `Skeleton` y error con `Result` + botón `type="primary"` para reintentar.
- Etiqueta del permiso en `roles.json`: `organization_profile` → "Perfil de la organización" / "Logo, datos y apariencia de los documentos."

- [ ] **Step 4:** Run `pnpm --filter web exec vitest run features/settings features/roles` y `pnpm check-types` — Expected: PASS.

- [ ] **Step 5: Cierre**

Actualizar `docs/backend/architecture.md` (tablas manejadas por la plataforma) y marcar la spec como implementada. Correr `pnpm test` y `INT` sin patrón. Expected: todo PASS. Pedir al usuario que corra `pnpm --filter api db:migrate` y pruebe en pantalla; no levantar servidores.
