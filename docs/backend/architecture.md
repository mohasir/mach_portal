# Especificación de Arquitectura — Backend (API)

> **Propósito de este documento**
> Es una *especificación de arquitectura orientada a IA* (Spec-Driven Development). Describe **cómo se construye** el backend de `mach-portal` y **las reglas estrictas que un agente de IA debe seguir** para añadir o modificar un módulo de forma consistente.
>
> Es el **patrón único** para todo módulo. Los ejemplos usan un recurso genérico de placeholder: **`X`** para la entidad y las clases (`XRepository`, `XService`, …), **`<module>`** para el directorio y la clave del router. Sustituir por el recurso real.
>
> Documento hermano: `docs/frontend/architecture.md` (app web). El contrato entre ambos son los schemas Zod de **`@repo/schemas`** y la inferencia de tipos del router (`AppRouter`).

---

## 1. Stack y principios

| Capa | Tecnología |
| --- | --- |
| Runtime / HTTP | **Express 5** |
| API / RPC | **tRPC v11** (adapter Express) |
| ORM / DB | **Drizzle** + **Postgres** (`postgres-js`) |
| Auth | **Better Auth** (plugin `organization` para tenants/membresías; `admin` solo por sus campos de usuario, sin uso para autorizar) |
| Validación / contrato | **Zod 4** compartido vía **`@repo/schemas`** |
| Autorización | **`@repo/guards`** (catálogo `TENANT_PERMISSIONS`, `can`/`scopeFor`, `ROLE_TEMPLATES`) sobre roles por organización (§7) |
| Monorepo | **Turborepo** + **pnpm workspaces** |

### Principios no negociables

1. **Módulo por dominio, en tres capas.** Cada recurso vive en `apps/api/src/modules/<module>/` y se separa en **`repository` → `service` → `router`**, más un **`resource`** que define la forma de salida. La dependencia va en una sola dirección: `router` usa `service`, `service` usa `repository`; nunca al revés.
2. **El contrato es Zod (`@repo/schemas`).** Todo input de una query/mutation se valida con un schema Zod compartido con el front. Es la **fuente de verdad** de la validación y del tipo del input.
3. **La salida se moldea con un `resource`.** Lo que sale de la API pasa **siempre** por `<module>.resource.ts` (selección de columnas + shape). Nunca se devuelve la fila cruda de Drizzle (evita filtrar campos sensibles y fija el contrato de salida que el front infiere).
4. **Autorización declarativa por permiso.** Los procedures se protegen con `guardedProcedure({ [RESOURCES.X]: [ACTIONS.Y] })`, que evalúa el rol de la sesión contra `@repo/guards` (sin roundtrip a DB). Nunca `if (role === 'admin')` a mano.
5. **Errores de dominio centralizados.** Los errores previsibles se lanzan como `TRPCError` con `cause: new AppError(ErrorCodes.<grupo>.<CODE>)`. El `errorFormatter` expone ese `errorCode` estable que el front traduce.
6. **Listas paginadas server-side.** Las listas usan `listQuerySchema` (page/pageSize/search/sortDir) extendido con el `sortBy` del módulo, y devuelven `Paginated<T>` (`{ items, pagination }`). El whitelist de columnas ordenables vive en el repository.
7. **Tipos inferidos, no DTOs a mano.** El front infiere entidades de `inferRouterOutputs<AppRouter>`; el backend no declara DTOs de respuesta duplicados — el `resource` ES el shape.
8. **Multi-tenant explícito.** Toda tabla de negocio lleva `tenant_id` y toda consulta lo filtra con `tenantEq`; el tenant sale de la sesión (`ctx.tenantId`), nunca del `input`. Receta completa en la §11: **leerla antes de tocar un repository**.

---

## 2. Estructura de directorios

```
apps/api/src/
├── modules/                          # DOMINIO. Un directorio por recurso.
│   └── <module>/
│       ├── <module>.resource.ts      # Selección de columnas + shape de salida (contrato de respuesta)
│       ├── <module>.repository.ts    # Drizzle: queries puras, siempre acotadas al tenant (`(db, tenantId)`)
│       ├── <module>.service.ts       # Orquestación + reglas de negocio + errores + paginación
│       ├── <module>.module.ts        # Factory `xModule(ctx)`: arma repository + service por request
│       ├── <module>.router.ts        # Procedures tRPC (guardedProcedure + schemas Zod)
│       └── test/                     # Tests del módulo (unitarios e `*.isolation.int.test.ts`)
│
├── core/trpc/
│   ├── trpc.ts                       # initTRPC, cadena de procedures (public/authed/tenant/protected/guarded), errorFormatter
│   ├── router.ts                     # appRouter: registra los routers de módulo. Exporta AppRouter.
│   ├── context.ts                    # createContext: sesión (Better Auth) → organización activa → ctx.tenant
│   ├── tenantCtx.ts                  # tipo TenantCtx ({ tenantId, user, session }) que reciben los xModule
│   └── platformAccess.ts             # auditoría de acceso de admin de plataforma (platform_access_log)
│
├── lib/
│   ├── auth.ts                       # betterAuth(...) con los plugins admin y organization; ganchos de sesión
│   ├── tenancy/                      # infraestructura multi-tenant: tenantEq, resolver (caché), access, TenancyRepository, createTenant, slug
│   └── errors/                       # AppError + ErrorCodes (catálogo de códigos de dominio)
│
├── db/
│   ├── index.ts                      # cliente Drizzle (`db`) + `type Database`
│   ├── schema/                       # tablas Drizzle (auth.ts generado por Better Auth, + dominio)
│   ├── seeds/                        # seeders idempotentes (reciben tenantId)
│   └── scripts/                      # migrate / baseline / mt:verify / reset / tenant:create
│
└── env.ts                            # variables de entorno validadas
```

Los schemas Zod **no** viven en `apps/api`: viven en **`packages/schemas/src/<module>.ts`** (`@repo/schemas`) y los consumen router (BE) y front (FE) por igual.

---

## 3. Anatomía de un módulo

| Capa | Archivo | Responsabilidad | Qué NO hace |
| --- | --- | --- | --- |
| **Contrato** | `@repo/schemas/src/<module>.ts` | Zod de input (`createXSchema`, `updateXSchema`) + query de lista (`xListQuerySchema`). Mensajes = claves i18n. | Nada de DB ni de tRPC. |
| **Resource** | `<module>.resource.ts` | Selección de columnas públicas + función `xResource(row)` que fija el shape de salida. | Queries, lógica de negocio. |
| **Repository** | `<module>.repository.ts` | Queries Drizzle puras: `findPaginated`, `updateById`, `deleteById`, lookups. Recibe `db` por constructor. | Reglas de negocio, throws de dominio, paginación meta. |
| **Service** | `<module>.service.ts` | Orquesta el repo, arma `Paginated` con `paginationMeta`, aplica reglas, lanza `TRPCError`+`AppError`. | Tocar `db` directo, saber de tRPC `ctx`. |
| **Router** | `<module>.router.ts` | Procedures: `guardedProcedure(perm).input(schema).query/mutation`. Reglas que dependen de `ctx`. | Queries Drizzle, shaping de salida. |

### 3.1 Contrato (`@repo/schemas/src/<module>.ts`)

Los mensajes de validación son **claves i18n** (el front las traduce). La query de lista extiende `listQuerySchema` con el enum de columnas ordenables del módulo.

```ts
// packages/schemas/src/<module>.ts
import { z } from 'zod';
import { listQuerySchema } from './pagination';

export const xListQuerySchema = listQuerySchema.extend({
  sortBy: z.enum(['name', 'status', 'createdAt']).default('createdAt'),
});
export type XListQuery = z.infer<typeof xListQuerySchema>;

export const createXSchema = z.object({
  name: z.string().min(1, '<module>.validation.nameRequired').max(120),
  status: z.enum(['active', 'inactive']),
});

// La edición es su propio objeto (solo los campos editables), no `createXSchema.partial()`.
export const updateXSchema = z.object({
  name: z.string().min(1, '<module>.validation.nameRequired').max(120),
  status: z.enum(['active', 'inactive']),
});

export type CreateXInput = z.infer<typeof createXSchema>;
export type UpdateXInput = z.infer<typeof updateXSchema>;
```

Reexportar el módulo en `packages/schemas/src/index.ts`.

### 3.2 Resource (`<module>.resource.ts`) — contrato de salida

Define **qué columnas** se seleccionan y **qué shape** sale. Todo lo que devuelve el service pasa por acá.

```ts
// modules/<module>/<module>.resource.ts
import { x } from '../../db/schema';

export const publicXColumns = {
  id: x.id,
  name: x.name,
  status: x.status,
  createdAt: x.createdAt,
} as const;

export type PublicX = Pick<typeof x.$inferSelect, keyof typeof publicXColumns>;

export const xResource = (row: PublicX) => ({
  id: row.id,
  name: row.name,
  status: row.status,
  createdAt: row.createdAt,
});

export const xCollectionResource = (rows: PublicX[]) => rows.map(xResource);
export type XResource = ReturnType<typeof xResource>;
```

> Campos **calculados** (agregados, conteos relacionados) se agregan a la selección con `sql<...>\`...\`` en el repository y se suman al shape del resource.

### 3.3 Repository (`<module>.repository.ts`)

Queries Drizzle puras. Recibe `db: Database` por constructor (testeable). `findPaginated` implementa search + sort (por un **whitelist** de columnas) + `limit/offset` + count.

```ts
// modules/<module>/<module>.repository.ts
import { asc, count, desc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import type { XListQuery } from '@repo/schemas';
import type { Database } from '../../db';
import { x } from '../../db/schema';
import { containsPattern } from '../../lib/utils/search';
import { publicXColumns } from './<module>.resource';

const sortColumns = { name: x.name, status: x.status, createdAt: x.createdAt } as const;

export class XRepository {
  constructor(private db: Database) {}

  async findPaginated(query: XListQuery) {
    const { page, pageSize, search, sortBy, sortDir } = query;
    const where = search ? ilike(x.name, containsPattern(search)) : undefined;
    const orderBy = (sortDir === 'asc' ? asc : desc)(sortColumns[sortBy]);

    const items = await this.db
      .select(publicXColumns).from(x).where(where)
      .orderBy(orderBy).limit(pageSize).offset((page - 1) * pageSize);

    const total = await this.countAll(where);
    return { items, total };
  }

  private async countAll(where: SQL | undefined) {
    const [row] = await this.db.select({ value: count() }).from(x).where(where);
    return row?.value ?? 0;
  }

  create(data: typeof x.$inferInsert) {
    return this.db.insert(x).values(data).returning(publicXColumns).then((r) => r[0]);
  }

  updateById(id: string, data: Partial<typeof x.$inferInsert>) {
    return this.db.update(x).set({ ...data, updatedAt: new Date() })
      .where(eq(x.id, id)).returning(publicXColumns).then((r) => r[0]);
  }

  deleteById(id: string) {
    return this.db.delete(x).where(eq(x.id, id)).returning({ id: x.id }).then((r) => r[0]);
  }
}
```

### 3.4 Service (`<module>.service.ts`)

Orquesta el repo, arma la paginación con `paginationMeta`, aplica reglas de negocio y lanza errores de dominio. Devuelve datos ya pasados por el `resource`.

```ts
// modules/<module>/<module>.service.ts
import { TRPCError } from '@trpc/server';
import { paginationMeta, type CreateXInput, type UpdateXInput, type XListQuery } from '@repo/schemas';
import { AppError, ErrorCodes } from '../../lib/errors';
import { XRepository } from './<module>.repository';
import { xCollectionResource, xResource } from './<module>.resource';

export class XService {
  constructor(private repo: XRepository) {}

  async list(query: XListQuery) {
    const { items, total } = await this.repo.findPaginated(query);
    return {
      items: xCollectionResource(items),
      pagination: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async create(input: CreateXInput) {
    const created = await this.repo.create(input);
    return xResource(created);
  }

  async update(id: string, input: UpdateXInput) {
    const updated = await this.repo.updateById(id, input);
    if (!updated) throw new TRPCError({ code: 'NOT_FOUND', cause: new AppError(ErrorCodes.x.NOT_FOUND) });
    return xResource(updated);
  }

  async remove(id: string) {
    const deleted = await this.repo.deleteById(id);
    if (!deleted) throw new TRPCError({ code: 'NOT_FOUND', cause: new AppError(ErrorCodes.x.NOT_FOUND) });
    return deleted;
  }
}
```

### 3.5 Router (`<module>.router.ts`)

> **Multi-tenant:** el snippet de abajo es la forma mono-tenant, solo ilustrativa. En este proyecto el router no instancia nada a nivel de módulo: llama a `xModule(ctx)` por request (§11.2).

Instancia `service(new repository(db))`. Cada procedure: `guardedProcedure(permiso).input(schema).query|mutation`. Las reglas que dependen de `ctx` (ej. impedir que el actor se afecte a sí mismo) viven acá.

```ts
// modules/<module>/<module>.router.ts
import { z } from 'zod';
import { createXSchema, updateXSchema, xListQuerySchema } from '@repo/schemas';
import { RESOURCES, ACTIONS } from '@repo/guards';
import { router, guardedProcedure } from '../../trpc/trpc';
import { db } from '../../db';
import { XRepository } from './<module>.repository';
import { XService } from './<module>.service';

const service = new XService(new XRepository(db));

export const xRouter = router({
  list: guardedProcedure({ [RESOURCES.X]: [ACTIONS.LIST] }).input(xListQuerySchema).query(({ input }) => service.list(input)),
  create: guardedProcedure({ [RESOURCES.X]: [ACTIONS.CREATE] }).input(createXSchema).mutation(({ input }) => service.create(input)),
  update: guardedProcedure({ [RESOURCES.X]: [ACTIONS.UPDATE] })
    .input(z.object({ id: z.string(), data: updateXSchema }))
    .mutation(({ input }) => service.update(input.id, input.data)),
  delete: guardedProcedure({ [RESOURCES.X]: [ACTIONS.DELETE] })
    .input(z.object({ id: z.string() }))
    .mutation(({ input }) => service.remove(input.id)),
});
```

Registrar en `trpc/router.ts`:

```ts
export const appRouter = router({ <module>: xRouter /* , ... */ });
export type AppRouter = typeof appRouter;
```

### 3.6 Tests (Vitest)

Las reglas de negocio del service se prueban con **Vitest**, sin base de datos: el service recibe
sus repositorios por constructor, así que el test lo instancia con objetos falsos que implementan
solo los métodos que usa (`vi.fn()`, casteados `as unknown as XRepository`).

```ts
// modules/<module>/<module>.service.test.ts
const repo = { findByName: vi.fn().mockResolvedValue(undefined), create: vi.fn() };
const service = new XService(repo as unknown as XRepository);

it('rejects a duplicated name', async () => {
  repo.findByName.mockResolvedValue({ id: 'other' });
  await expect(service.create({ name: 'A' })).rejects.toMatchObject({
    code: 'CONFLICT',
    cause: { code: 'X_ALREADY_EXISTS' },
  });
});
```

- Los tests viven en una subcarpeta `test/` del directorio del código que prueban (`modules/<module>/test/`, `lib/tenancy/test/`…), nunca sueltos junto al código. Correr con `pnpm --filter api test` (o `pnpm test` en la raíz).
- `src/test/setup.ts` mockea `src/env.ts` (valida `process.env` al importarse), así los tests no
  necesitan `.env`.
- Para "hoy", fijar el reloj con `vi.useFakeTimers()` + `vi.setSystemTime(...)`.
- Las queries del repository se prueban con tests de integración contra Postgres real (`*.int.test.ts`, `pnpm --filter api test:int`; ver §11.5).

---

## 4. tRPC base (`trpc/`)

```ts
// trpc/trpc.ts
export const router = t.router;
export const publicProcedure = t.procedure;

// Cadena multi-tenant (detalle en §11.1): sesión → organización activa → membresía → permiso.
export const authedProcedure = /* exige sesión */;
export const tenantProcedure = authedProcedure.use(/* exige ctx.tenant: TENANT_NOT_SELECTED / TENANT_NOT_FOUND */);
export const protectedProcedure = tenantProcedure.use(/* abre la transacción con el tenant fijado (§12); membresía o admin de plataforma; deja ctx.tenantId, ctx.access, ctx.db */);
export const shortTxProcedure = tenantProcedure.meta({ shortTx: true }).use(/* mismas comprobaciones, sin transacción larga (§12.4) */);

// Permiso sobre el acceso que protectedProcedure ya resolvió (ctx.access, detalle en §11.1).
export function guardedProcedure(permissions: PermissionCheck) {
  return protectedProcedure.use(({ ctx, next }) => {
    if (!can(ctx.access, permissions)) throw new TRPCError({ code: 'FORBIDDEN' });
    return next();
  });
}

// Pasa si se cumple por completo cualquiera de los checks (ej. roles.assignable: user.create O user.update).
export function guardedProcedureAnyOf(...checks: [PermissionCheck, ...PermissionCheck[]]) { /* … */ }
```

- **`context.ts`** resuelve la sesión con Better Auth (`auth.api.getSession`, sin caché de cookie) y la organización activa (`ctx.tenant`).
- **Regla:** las queries/mutations de dominio usan `guardedProcedure`. `protectedProcedure` solo si el endpoint no necesita permiso específico (membresía sin permiso). `authedProcedure`/`tenantProcedure` solo para los procedures de selección de organización (`tenant.*`). `publicProcedure` solo para endpoints sin auth.

---

## 5. Errores de dominio (`lib/errors/`)

Catálogo de códigos agrupados por dominio. Cada código es un string estable.

```ts
// lib/errors/constants.ts
export const ErrorCodes = {
  x: {
    NOT_FOUND: 'X_NOT_FOUND',
    ALREADY_EXISTS: 'X_ALREADY_EXISTS',
  },
} as const;
```

```ts
// lib/errors/AppError.ts
export class AppError extends Error {
  constructor(public readonly code: ErrorCode, message?: string) { super(message ?? code); this.name = 'AppError'; }
}
```

El `errorFormatter` de `trpc.ts` adjunta `errorCode` (el `code` del `AppError` que viaja como `cause`) o `null`:

```ts
errorFormatter({ shape, error }) {
  return { ...shape, data: { ...shape.data, errorCode: error.cause instanceof AppError ? error.cause.code : null } };
}
```

Un `INTERNAL_SERVER_ERROR` cuya causa **no** es un `AppError` (un error de Drizzle/Postgres, un bug) sale con `message: 'Internal server error'` y sin `stack`, también en desarrollo: el mensaje de Drizzle trae el SQL, los parámetros y el `tenant_id`. El error completo solo se registra en el servidor (`onError` de `server.ts`). Por eso los conflictos previsibles se traducen a un error de dominio en el service: `isPgError(error, PG_UNIQUE_VIOLATION, '<constraint>')` (`lib/errors/pgError.ts`) → `CONFLICT` + `*_ALREADY_EXISTS`.

> **Contrato con el front:** cada `errorCode` nuevo **debe** tener su clave en `apps/web/src/locales/*/api.json` bajo `errors.<CODE>`. Los `code` estándar de tRPC (`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `BAD_REQUEST`, `CONFLICT`, `INTERNAL_SERVER_ERROR`) ya tienen su clave. Ver `docs/frontend/architecture.md` §Datos y errores.

Agregar un código = agregar el grupo/clave en `ErrorCodes` + la traducción en `api.json` (es/en).

---

## 6. Paginación (`@repo/schemas/pagination`)

Base compartida de toda lista server-driven. Cada módulo la extiende con su `sortBy`.

```ts
export const listQuerySchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(200).refine((v) => !v.includes('\u0000')).optional(), // NUL → 400
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

export interface Paginated<T> { items: T[]; pagination: PaginationMeta; }
export function paginationMeta(total, page, pageSize): PaginationMeta { /* total, page, pageSize, totalPages */ }
```

- El service **siempre** envuelve la lista en `{ items, pagination: paginationMeta(...) }`.
- El `sortBy` de cada módulo es un `z.enum([...])` = **whitelist** de columnas ordenables; el repository mapea ese enum a columnas Drizzle (`sortColumns`). Nunca aceptar un `sortBy` arbitrario.

---

## 7. Autorización (`@repo/guards` + Better Auth)

La autorización es **por membresía**: cada miembro tiene un rol de su organización (`member.role_id` → tabla `role`, con sus filas `role_permission`), y ese rol es lo único que autoriza. Ni `user.role` (global) ni `member.role` (texto heredado) se leen para autorizar (§11.1, §11.6).

- **Catálogo único en `@repo/guards`**, consumido por BE y FE:
  - `statements`: recursos de dominio (`permissionsMatrix`) + los de Better Auth. Tipa los checks (`PermissionCheck`).
  - **`TENANT_PERMISSIONS`** (`core/catalog.ts`): lo que un rol de organización **puede otorgar**. Es `statements` sin `session` y con solo las acciones de `user` que algún procedure chequea (`create`, `list`, `update`, `delete`, `set-password`). Lo leen el editor de roles (matriz), la validación de roles (`rolePermissionSchema` de `@repo/schemas` vía `isCatalogPermission`) y `resolveAccess`: un permiso fuera de él no se puede guardar ni autoriza aunque quede una fila vieja.
  - `can(access, check)` / `scopeFor(access, resource, action)` (`core/evaluate.ts`): evalúan un `AccessGrants` (`{ isOwner, grants: { 'recurso.acción': 'own' | 'all' } }`). El dueño (`isOwner`) pasa todo; un permiso fuera del catálogo nunca autoriza.
  - `SCOPED_ACTIONS` (`core/scopedActions.ts`): los pares (recurso, acción) que la API filtra por dueño del registro (§11.1). Solo ahí se acepta alcance `own`: la validación de roles rechaza `own` en cualquier otro permiso (`roles.validation.permissionScopeUnsupported`), y `scopeFor` lee como `all` una fila vieja guardada así.
  - `ROLE_TEMPLATES` (`mappings/roleTemplates.ts`, derivado de `rolesPermissionsMatrix`): los roles base que se siembran en cada organización nueva.
  - `ac`/`roles`/`DEFAULT_ROLE`/`ADMIN_ROLES`: **solo** para el plugin `admin` de Better Auth (`lib/auth.ts`), que exige un set de roles. Sus endpoints están bloqueados por HTTP y ningún service los llama; los roles globales no otorgan nada salvo el `superadmin` heredado.
- Los procedures usan `guardedProcedure(permiso)` (o `guardedProcedureAnyOf(...)` cuando alcanza cualquiera de varios permisos), que evalúan `ctx.access` con `can`.
- **Recursos de dominio** se referencian con las constantes tipadas `RESOURCES`/`ACTIONS`: `guardedProcedure({ [RESOURCES.X]: [ACTIONS.READ] })`. **Nunca** literales sueltos.
- **Excepción:** los statements nativos de Better Auth (`user`) no tienen constante en `RESOURCES` — el recurso va por su literal y la acción con `ACTIONS` cuando existe (`{ user: [ACTIONS.CREATE] }`).
- **Permiso nuevo del catálogo:** se agrega la acción en `permissionsMatrix` (y su etiqueta en `locales/*/roles.json` de la web). Con eso aparece **solo en el editor de roles**: ningún rol existente lo recibe (el dueño lo tiene por el bypass). Si un rol base debe traerlo, se agrega en `rolesPermissionsMatrix`, que alimenta `ROLE_TEMPLATES`; eso afecta solo a las organizaciones que se creen después (`seedTenantRoles` nunca reescribe roles existentes). Si la acción admite "solo los suyos", va también en `SCOPED_ACTIONS` y el procedure usa el helper de alcance (§11.1).
- Detalle del lado web (`usePermissions`, `useCan`, `<Can>`, guard de rutas): `docs/frontend/architecture.md` §9.

---

## 8. Base de datos (Drizzle)

- Cliente en `db/index.ts` (`export const db`, `export type Database`). Un repository **no** importa el `db` global: recibe por constructor `ctx.db` (la transacción de la petición) o el `tx` de `runInTenant` (§12). El `db` global (pool del rol `app`) solo lo usan: la cadena de tRPC (`core/trpc/trpc.ts`) y su auditoría de plataforma (`core/trpc/platformAccess.ts`), `guardTenantSession`, `withTenantTx` (pool por defecto), `modules/tenant/tenant.router.ts` (`authedProcedure`, solo tablas de identidad sin RLS), el job `jobs/eventReminders.job.ts`, y como valor por defecto de helpers de `lib/` (`resolveAccess`, `seedTenantRoles`, `TenancyRepository`; este último sin argumento en `tenantResolver` y `jobs/scripts/runEventReminders.ts`) y de las funciones `seedX` de `db/seeds/` (los scripts de seeds les pasan `platformDb()`). El arranque (`server.ts`) solo usa `queryClient` para la verificación de rol (§12.1).
- Schema en `db/schema/` (barrel `index.ts`). `auth.ts` lo genera/gestiona Better Auth; tablas de dominio se agregan aparte y se reexportan en el barrel.
- **Flujo de esquema (migraciones versionadas en `apps/api/drizzle/`):** cambiar el schema TS → `pnpm --filter api db:generate` → revisar (y si hace falta editar a mano) el SQL generado y commitearlo → `pnpm --filter api db:migrate` (con `DATABASE_OWNER_URL`, §12.1). Después de generar, `db:generate` debe responder "No schema changes" y `pnpm --filter api exec drizzle-kit check` "Everything's fine". No hay script `db:push`: solo el harness de integración usa `drizzle-kit push --force`, sobre su base descartable.
  - **Bases creadas con `push`** (sin filas en `drizzle.__drizzle_migrations`): ejecutar **una vez** `pnpm --filter api db:baseline` para registrar la migración `0000` como aplicada; si no, `db:migrate` intentaría recrear las tablas existentes. Se niega a correr si ya está registrada.
  - `pnpm --filter api mt:verify [--pre]` verifica el estado multi-tenant (conteos por tabla, filas sin `tenant_id`, huérfanas, duplicados, membresías, roles); solo hace `SELECT`. Runbook de cutover: `docs/superpowers/runbooks/multitenant-cutover.md`.
  - **Roles por organización (migraciones `0002`–`0004`):** se aplican con la app **detenida** y el código nuevo se despliega **en el mismo paso**. `0003` siembra los roles y enlaza cada membresía por su `member.role` heredado; `0004` deja `member.role_id` en `NOT NULL`, así que el código viejo (que inserta miembros sin `role_id`) falla después, y el código nuevo necesita las tablas `role`/`role_permission`. Orden: `mt:verify --pre` (guardar la salida) → `db:migrate` → `mt:verify` (debe salir sin problemas) → arrancar la app nueva.
  - `mt:verify --pre` falla con un `member.role` fuera de `superadmin|admin|operator|member` (`0003` lo rechaza) y **avisa** de cada organización sin ningún miembro `superadmin`: `0003` solo da el rol dueño a esos miembros, y las organizaciones creadas con su primer admin como `admin` quedan sin dueño (nadie puede gestionar roles). Después de migrar, un admin de plataforma entra a cada una de esas organizaciones y le asigna el rol dueño a un miembro con `users.update` (`roleId` del rol dueño).
  - Una migración con datos debe ser transaccional y fallar con un mensaje claro si falta un parámetro (`db:migrate --set clave=valor`, que viaja por la conexión directa, no por un pooler).
  - `db:fresh` = `db:preflight` (valida URLs y variables de entorno sin tocar la base, antes de borrar nada) + reset + `db:roles` + migrate + seed local de demostración (`--demo=local`). Re-ejecuta `db:roles` porque el reset borra el esquema `public` y con él los permisos del rol `app` (necesita `DATABASE_APP_URL` y `DATABASE_PLATFORM_URL`, de donde `db:roles` toma usuario y contraseña de cada rol).
  - **Variables de conexión por script (§12.1):** `db:migrate`, `db:reset`, `db:baseline`, `db:roles` y `db:studio` (`drizzle.config.ts`) usan `DATABASE_OWNER_URL`; `db:seed`, `tenant:create` y `mt:verify` usan `DATABASE_PLATFORM_URL`; la API y los jobs usan `DATABASE_APP_URL` (rol `app`). `db:studio` ve las filas de **todas** las organizaciones: no apuntarlo a producción con esa credencial salvo que sea imprescindible. `db:generate` no se conecta a la base. Ninguna lee `DATABASE_URL`: si el proveedor la inyecta, se ignora.
- Borrados: definir `onDelete: 'cascade'` en las FKs cuando corresponda.

### 8.1 Alta de tenants y semillas

- **Alta de un tenant:** `pnpm --filter api tenant:create --slug=<slug> --name=<nombre> --admin-email=<email> --admin-name=<nombre>`
  (llama a `createTenant` de `lib/tenancy/createTenant.ts`). Valida el slug (se pasa a minúsculas),
  crea la organización con sus datos mínimos (`provisionTenantBaseData`, en
  `lib/tenancy/baseData.ts`: `app_settings` y la unidad neutra `und`; catálogo, tipos de evento,
  motivos de reprogramación y plantilla de PDF nacen vacíos), crea los roles base
  (`seedTenantRoles`, desde `ROLE_TEMPLATES`) y agrega al primer admin con el rol dueño. Si el email es nuevo imprime un enlace de contraseña (24 h); si la cuenta ya
  existe la adjunta sin tocar su contraseña. `quote_stages` es global y lo siembra `db:seed`.
- Toda función `seedX` recibe el `tenantId` y lo estampa en cada fila (hijas incluidas). Son idempotentes.
- **`pnpm --filter api db:seed`** (`--help` lista flags y usuarios demo):
  - `--demo=prod --admin-email=<email> [--admin-name=<nombre>]`: deja lista una base de producción
    vacía: etapas globales y un admin de plataforma (a una cuenta nueva le imprime el enlace de
    contraseña, 24 h; al repetirlo con la contraseña pendiente emite uno nuevo). No crea
    organizaciones ni datos de tenant. Rechaza el email de un miembro de una organización (una
    membresía lo eximiría de la auditoría de acceso de plataforma).
  - `--demo=local`: crea los tenants `demo-norte` ("Demo Norte") y `demo-sur` ("Demo Sur") con
    una demo completa y distinta en cada uno (clientes, staff, catálogo y precios, numeración —Sur
    empieza en 1001—, fechas, cotizaciones en todas las etapas, eventos, pagos, adjuntos solo como
    metadatos, reprogramaciones, notificaciones), para detectar fugas entre tenants a simple vista.
  - `--demo=local --tenant=<slug>`: la demo completa en un tenant existente (usuarios `<rol>@<slug>.demo`);
    imprime una advertencia porque agrega cuentas con contraseña conocida a ese tenant.
  - **Guardas de `--demo=local`** (`seeds/demoGuard.ts`, se evalúan antes de escribir): se rechaza con
    `NODE_ENV=production`; y sin `--tenant` se rechaza si ya existe una organización distinta de
    `demo-norte`/`demo-sur` (hay que pasar `--tenant=<slug>` explícito).
- `createTenant` rechaza (`USER_IS_PLATFORM_ADMIN`) un `adminEmail` que sea de un admin de plataforma:
  como miembro dejaría de auditarse su acceso.
- **Usuarios demo** (contraseña: `SEED_PASSWORD` o el default del seed; nunca credenciales reales):

  | Email | Rol (en su organización) |
  | --- | --- |
  | `superadmin@norte.demo` / `superadmin@sur.demo` | `superadmin` (rol dueño) |
  | `admin@norte.demo` / `admin@sur.demo` | `admin` |
  | `operator@norte.demo` / `operator@sur.demo` | `operator` |
  | `operator2@…`, `operator3@…` (`norte.demo` / `sur.demo`) | `operator` |
  | `shared@demo.test` | miembro de ambos: `operator` en ambos (cada membresía autoriza con su propio rol) |
  | `platform@demo.test` | admin de plataforma (`isPlatformAdmin`), sin membresía |

---

## 9. Receta — Añadir un módulo backend nuevo

1. **Contrato** (`packages/schemas/src/<module>.ts`): `xListQuerySchema = listQuerySchema.extend({ sortBy })`, `createXSchema`, `updateXSchema` (mensajes = claves i18n). Reexportar en el `index.ts` del paquete.
2. **DB** (si aplica): tabla Drizzle en `db/schema/` **con `tenantId`** (§11.3), reexportar en el barrel; `db:generate` → revisar el SQL → `db:migrate` (§8). Agregar la tabla a la guarda `tenantTables.test.ts` (o a su lista de exentas, solo si es catálogo global).
3. **Resource** (`<module>.resource.ts`): `publicXColumns`, `xResource(row)`, `xCollectionResource`.
4. **Repository** (`<module>.repository.ts`): `constructor(db, tenantId)` con la receta de la §11.3, `findPaginated(query)` (search + `sortColumns` whitelist + limit/offset + count), `create`, `updateById`, `deleteById`.
5. **Service** (`<module>.service.ts`): `constructor(repo)`, `list` → `Paginated` con `paginationMeta`, `create/update/remove` con reglas y `TRPCError`+`AppError`.
6. **Module + Router**: `<module>.module.ts` exporta `xModule(ctx: TenantCtx)` que arma `new XService(new XRepository(db, ctx.tenantId))` (§11.2); el router llama `xModule(ctx).método(input)`; procedures `guardedProcedure({ [RESOURCES.X]: [ACTIONS.Y] }).input(schema).query/mutation`.
7. **Registrar** el router en `trpc/router.ts` (`appRouter`).
8. **Errores**: agregar códigos en `lib/errors/constants.ts` (`ErrorCodes.x.*`) y su traducción en `apps/web/src/locales/*/api.json`.
9. **Guards**: agregar el recurso y sus acciones a `permissionsMatrix` de `@repo/guards` (aparece en el editor de roles) y, si algún rol base debe traerlo, a `rolesPermissionsMatrix` (`ROLE_TEMPLATES`, solo organizaciones nuevas). Ver §7.
10. **Aislamiento**: test `modules/<module>/test/<module>.isolation.int.test.ts` con `seedTwoTenants` (§11.5).

Con esto, el front puede inferir `RouterOutputs['<module>']['list']` y construir su feature (ver `docs/frontend/architecture.md`).

---

## 10. Anti-patrones (qué NO hacer)

- ❌ Devolver la fila cruda de Drizzle en vez de pasarla por `<module>.resource.ts`.
- ❌ Tocar `db` directo desde el service o el router (solo el repository habla con Drizzle).
- ❌ Poner reglas de negocio en el repository (van en el service).
- ❌ Aceptar un `sortBy` sin whitelist (`sortColumns`) — habilita ordenar por columnas arbitrarias.
- ❌ Armar un patrón `like`/`ilike` con texto del usuario a mano (`` `%${search}%` ``): usar `containsPattern(search)` (`lib/utils/search.ts`), que escapa `%`, `_` y `\`.
- ❌ Chequear permisos con `if (role === 'admin')`, leyendo `user.role`/`member.role` o el nombre del rol, en vez de `guardedProcedure` + `ctx.access` (con `RESOURCES`/`ACTIONS`).
- ❌ Filtrar "solo los suyos" sin pasar por `ownerIdFor`/el helper de alcance del módulo, o con un par que no está en `SCOPED_ACTIONS`.
- ❌ Lanzar strings/errores crudos: usar `TRPCError` con `cause: new AppError(ErrorCodes...)` para errores de dominio.
- ❌ Escribir DTOs de respuesta a mano: el `resource` es el shape y el front lo infiere del router.
- ❌ Devolver listas sin `Paginated` / sin `paginationMeta`.
- ❌ Una query a una tabla con `tenant_id` sin `tenantEq` (incluye subqueries, `JOIN ... ON`, `EXISTS` y las consultas hechas con el handle de una transacción).
- ❌ Leer `tenantId` de un `input`, del cuerpo, de una cabecera o de la URL; o dejar que un `set(...)`/`values(...)` reciba un `tenantId` de afuera.
- ❌ Guardar un id recibido por `input` (`clientId`, `eventTypeId`, `assigneeId`…) sin resolverlo antes con una lectura acotada al tenant.
- ❌ Instanciar un repository o service a nivel de módulo (fuera de `xModule(ctx)`): existiría sin tenant.
- ❌ Escribir una ruta de Express fuera de tRPC sin `guardTenantSession`, o montarla fuera del `originGuard` de `server.ts` (rechaza métodos que cambian estado con un `Origin`/`Referer` que no está en `WEB_ORIGIN`).
- ❌ Importar el `db` global (o abrir conexiones propias) en un repository, service o controller de `modules/`: abre una segunda conexión fuera de la transacción de la petición, ve cero filas (RLS) y puede agotar el pool. `modules/test/noGlobalDb.test.ts` lo detecta.
- ❌ `set_config('app.tenant_id', …, false)` (a nivel de sesión) o `SET app.tenant_id`: la conexión vuelve al pool con el tenant fijado y lo filtra a la petición siguiente. Solo `withTenantTx` (`is_local = true`).
- ❌ Llamar a `ctx.runInTenant` dentro de un `protectedProcedure`/`guardedProcedure` salvo que se sepa lo que se hace: toma una segunda conexión mientras la de la petición sigue retenida.
- ❌ Capturar un error de base sobre `ctx.db` y seguir sin un punto de guardado (`this.db.transaction(...)` alrededor de la sentencia que puede fallar): una sentencia fallida aborta la transacción de la petición, el `COMMIT` final se convierte en un `ROLLBACK` silencioso y el cliente recibe éxito sin que se guarde nada. Capturar para relanzar otro error (ej. `TRPCError` de conflicto) sí está bien. Ejemplo: `UsersRepository.deleteAccountWithoutMemberships`.
- ❌ Retener la transacción de la petición durante una llamada externa lenta (PDF, R2): usar `guardedShortTxProcedure` (§12.4).
- ❌ Editar una migración ya aplicada, o cambiar el schema sin generar su migración.
```

---

## 11. Multi-tenant

Una sola instalación y un solo dominio; los datos de cada cliente (tenant) conviven en las mismas tablas, separados por `tenant_id`. El tenant de una petición es la **organización activa de la sesión** (plugin `organization` de Better Auth); `organization.id` es el `tenantId` y `organization.slug` su identificador estable. El aislamiento es por filtros explícitos en cada query (`tenantEq`) y, como segunda barrera, por RLS de Postgres (§12). Spec: `docs/superpowers/specs/2026-10-19-multitenant-fase1-design.md`; RLS: `docs/superpowers/specs/2026-11-08-multitenant-fase1b-rls-design.md`. Roles por organización (fase 2): `docs/superpowers/specs/2026-11-06-multitenant-fase2-roles-design.md`.

### 11.1 Cadena de procedures

```text
createContext      → sesión (sin caché de cookie) → organización activa → ctx.tenant (o null)
authedProcedure    → exige sesión                                   (solo tenant.memberships / tenant.select)
tenantProcedure    → exige organización activa: TENANT_NOT_SELECTED / TENANT_NOT_FOUND
protectedProcedure → abre la transacción de la petición con el tenant fijado (RLS, §12), resuelve el acceso
                     (membresía + rol, o admin de plataforma) y exige mustChangePassword resuelto;
                     deja ctx.tenantId, ctx.access, ctx.db (la transacción), ctx.runInTenant y ctx.afterCommit,
                     y la cabecera x-permissions-version
guardedProcedure   → can(ctx.access, permiso)        guardedProcedureAnyOf → alcanza con uno de varios checks
shortTxProcedure / guardedShortTxProcedure → mismas comprobaciones sin transacción larga (operaciones lentas, §12.4)
```

- **Autorización por membresía.** `protectedProcedure` (`core/trpc/trpc.ts`) primero decide, fuera de la transacción de la petición, si el usuario entra a la organización (`evaluateTenantAccess`, `lib/tenancy/access.ts`, lee `member`, tabla sin RLS) y, ya **dentro** de la transacción con el tenant fijado (§12), llama a `resolveAccess` (`lib/rbac/access.ts`), que lee **en cada petición, sin caché**, la membresía, su rol y los permisos del rol (con `tenantEq` en cada join; `role` y `role_permission` tienen RLS, así que fuera de esa transacción devolverían cero filas). El resultado queda en **`ctx.access`** (`ResolvedAccess`: `isOwner`, `grants`, `roleId`, `roleName`, `roleVersion`). Sacar a alguien de la organización o editar su rol surte efecto en la petición siguiente. Solo la fila de la organización (nombre, existencia) se cachea ~60 s en memoria (`lib/tenancy/tenantResolver.ts`).
- **Falla cerrado:** sin membresía, con `role_id` nulo o apuntando al rol de otra organización, `resolveAccess` devuelve `null` y la petición recibe `FORBIDDEN`. Las filas de permisos fuera de `TENANT_PERMISSIONS` se descartan.
- **Admin de plataforma** sin membresía: recibe `OWNER_ACCESS` (acceso de dueño sintético, sin rol: `roleId` nulo, versión `owner:0`) y su acceso se audita (abajo).
- **Cabecera `x-permissions-version`** (`core/express/const/headers.ts`): toda respuesta de un procedure con tenant lleva `<roleId>:<roleVersion>` (`permissionsVersion(access)`); `cors.ts` la expone (`exposedHeaders`). Cada edición de un rol incrementa su `version`, y un cambio de rol del miembro cambia el `roleId`: la web compara la cabecera con lo que tiene cargado y recarga sus permisos (`docs/frontend/architecture.md` §9.2). `tenant.permissions` (permisos completos + nombre del rol) y `tenant.permissionsVersion` usan `protectedProcedure`: cualquier miembro puede leer los suyos.
- **Alcance "solo los suyos"** (`own`/`all`): una acción de `SCOPED_ACTIONS` (`@repo/guards`) puede otorgarse con alcance `own`. El procedure gateado por esa acción calcula el dueño a filtrar con `ownerIdFor(ctx.access, ctx.user.id, [recurso, acción])` (`lib/rbac/ownerScope.ts`; en cotizaciones el helper `ownerScope` del router, en eventos `eventOwnerId`, que suma siempre `event.read`) y lo pasa al service; el repository filtra por creador o asignado (eventos y pagos, por la cotización de la que cuelgan). Solo con alcance `all` en todos los checks se levanta el filtro; un permiso ausente también restringe. **Regla:** cada procedure combina el alcance de `read` del recurso con el **de la acción que lo gatea** y gana el más estricto (así `quote.read=own` + `quote.update=all` no modifica cotizaciones que no puede ver), y el tipo `ScopedCheck` rechaza en compilación un par que no esté en `SCOPED_ACTIONS`. El test `lib/rbac/test/scopedActions.test.ts` cubre la otra dirección: falla si un par de `SCOPED_ACTIONS` (que el editor ofrece como own/all) no lo filtra ningún procedure. Una acción entre dueños por naturaleza (ej. `quote.manage_assignment`, reasignar) **no** va en `SCOPED_ACTIONS` ni se filtra.
- Las rutas de Express fuera de tRPC (hoy `/api/uploads/payments`, `/api/uploads/products` y `/api/uploads/invoices`) usan el middleware `guardTenantSession` (`core/express/middleware/`), que replica la cadena `shortTxProcedure` check por check y en el mismo orden (`evaluateTenantAccess` + `resolveAccess` en una transacción corta + `can`) y deja el acceso en `res.locals.access` y el ejecutor de transacciones cortas en `res.locals.runInTenant` (§12.5). Una ruta nueva fuera de tRPC **debe** usarlo.
- La superficie HTTP de Better Auth está recortada: `/sign-up/email` y los endpoints de los plugins `organization` y `admin` se bloquean por HTTP; las llamadas internas (`auth.api.*`) siguen funcionando. El alta de usuarios y organizaciones pasa por `users.create` y `tenant:create`.
- **Login:** global (email + contraseña). Un gancho de sesión fija la organización activa: con una membresía se activa sola; con varias queda sin activa hasta `tenant.select`; sin ninguna se rechaza con `USER_NO_ORGANIZATION` (el admin de plataforma sin membresías sí entra). La web nunca lee la organización activa de `useSession`: usa `tenant.active`.
- **Admin de plataforma** (`user.isPlatformAdmin`, la única marca de plataforma; `user.role` no cuenta): puede seleccionar cualquier organización y, si no es miembro, entra con `OWNER_ACCESS`. Todo acceso sin membresía queda en `platform_access_log` (la primera query de cada sesión y tenant, y **todas** las mutaciones); la web muestra el aviso "modo plataforma". Un admin de plataforma que además es miembro no se audita, por eso `createTenant` rechaza (`USER_IS_PLATFORM_ADMIN`) un admin inicial que lo sea.

### 11.2 Factory `xModule(ctx)`

Ningún repository ni service existe sin tenant: se construyen por request desde el contexto.

```ts
// modules/<module>/<module>.module.ts
import type { TenantCtx } from '../../core/trpc/tenantCtx';
import { XRepository } from './<module>.repository';
import { XService } from './<module>.service';

export function xModule(ctx: TenantCtx) {
  // ctx.db es la transacción de la petición (RLS, §12): nunca importar el `db` global aquí.
  return new XService(new XRepository(ctx.db, ctx.tenantId));
}
```

```ts
// modules/<module>/<module>.router.ts
list: guardedProcedure({ [RESOURCES.X]: [ACTIONS.LIST] })
  .input(xListQuerySchema)
  .query(({ ctx, input }) => xModule(ctx).list(input)),
```

Si el service necesita repositories de otras entidades (ej. para resolver ids, §11.4), el `xModule` los construye con el mismo `ctx.tenantId`. Lo que dependa del actor (ej. `isPlatformAdmin`, `userId`) se pasa también desde `xModule`, no se lee del `input`.

### 11.3 Receta de repository

```ts
export class XRepository {
  constructor(private db: Database, private tenantId: string) {}

  findById(id: string) {
    return this.db.select(publicXColumns).from(x)
      .where(and(eq(x.id, id), tenantEq(x, this.tenantId)))
      .then((r) => r[0]);
  }

  create(data: CreateXInput) {
    // tenantId va al final y nunca sale del input: un campo ajeno no puede pisarlo.
    return this.db.insert(x).values({ ...data, tenantId: this.tenantId }).returning(publicXColumns).then((r) => r[0]);
  }

  updateById(id: string, data: UpdateXInput) {
    return this.db.update(x).set({ ...data, updatedAt: new Date() })
      .where(and(eq(x.id, id), tenantEq(x, this.tenantId))).returning(publicXColumns).then((r) => r[0]);
  }
}
```

Reglas (cada una la verifica una mutación manual en las pruebas de aislamiento):

1. **`tenantEq(tabla, tenantId)`** (`lib/tenancy/tenantEq.ts`) en **cada** lectura, actualización y borrado de una tabla con `tenant_id`: `WHERE` principal, subqueries, `EXISTS`, `COUNT`, y también en el **`ON` de cada `JOIN`** a otra tabla de tenant (un `JOIN` por id sin filtro puede traer la fila de otro tenant).
2. **Handles de transacción:** dentro de `db.transaction(async (tx) => …)` valen las mismas reglas; si se construye un repository ligado al `tx`, se le pasa el mismo `tenantId`.
3. **Inserts:** `tenantId` se estampa **al final** (`{ ...data, tenantId }`); las filas hijas también llevan su `tenant_id` (denormalizado). Los schemas Zod descartan claves desconocidas: no usar `.passthrough()` ni spreads más anchos que el input validado.
4. **Updates:** el `set(...)` nunca incluye `tenantId`.
5. **Unicidad:** los índices únicos de negocio son por tenant (`(tenant_id, name)`, `(tenant_id, seq)`…). Tablas de auth (`user`, `session`, `account`, `verification`) son globales, ver §11.6.
6. **Tablas de schema:** `tenant_id text NOT NULL`, FK a `organization.id`, indexado, sin default (helper `db/schema/tenantColumn.ts`). La guarda `src/db/schema/test/tenantTables.test.ts` falla si una tabla nueva no lo cumple o no está en la lista de exentas.
7. **Numeración y secuencias** por tenant: `max(seq)+1` dentro de la transacción bajo `pg_advisory_xact_lock` del tenant (cotizaciones).

### 11.4 Regla de FK: resolver cada id del input por lecturas acotadas

Las FK entre tablas de negocio **no** son compuestas con `tenant_id`, así que la base no impide guardar `quotes.clientId` apuntando a un cliente de otro tenant. La barrera es la capa de repository:

- Todo id recibido por `input` que referencie otra entidad (cliente, tipo de evento, producto/opción, staff, usuario asignado, motivo, etc.) se **resuelve antes de guardarlo** con una lectura acotada al tenant (`findById` del repository de esa entidad, con `tenantEq`). Si no existe en el tenant: `NOT_FOUND` con el código de dominio de esa entidad — exactamente el mismo error que un id inexistente, para no revelar que existe en otro tenant.
- Vale también para listas de ids (staff de un evento, líneas y opciones de una cotización) y para las tablas que no tienen `tenant_id` en la relación (`event_staff`: se resuelve el staff por el repository acotado).
- Los usuarios se resuelven por **membresía** en el tenant, no por la tabla `user` global.
- Con RLS (§12) esas lecturas acotadas devuelven cero filas para un id ajeno. Aun así la base no impide el cruce en las FK (§12.7): sigue siendo obligatorio resolver cada id.

### 11.5 Pruebas de aislamiento

- Por módulo: `modules/<module>/test/<module>.isolation.int.test.ts`, contra Postgres real (no mocks), usando `seedTwoTenants` de `src/test/db.ts`. Cubre, para **cada método** del repository, que el tenant A no lee ni modifica datos del tenant B, y por cada relación entre tablas, que insertar con un id del otro tenant es rechazado (§11.4).
- Se valida con mutación manual: quitar un `tenantEq` o un filtro del `ON` debe hacer fallar algún test; si no falla, falta una aserción.
- Correr: `pnpm --filter api test:int` (requiere `TEST_DATABASE_URL` de una base descartable; el harness se niega a correr contra una URL que no sea local). Los tests unitarios sin base: `pnpm --filter api test`.
- Tests siempre en subcarpetas `test/` (§3.6).

### 11.6 Datos compartidos y globales

- **Catálogo global `quote_stages`** (estructural, no pertenece a ningún tenant) + **overlay por tenant `quote_stage_settings`** (PK `(tenant_id, stage_id)`; `label`, `color`, `description` opcionales). Las lecturas hacen `LEFT JOIN` al overlay del tenant con `coalesce` a los valores globales; `config.updateQuoteStages` escribe **solo** el overlay. Ningún tenant puede escribir en `quote_stages`.
- **Tablas de auth globales** (`user`, `session`, `account`, `verification`) y `organization`/`member`: sin `tenant_id`. `platform_access_log` lleva `tenant_id` pero está exenta de la guarda por ser un log de plataforma.
- **Roles por organización** (`role`, `role_permission`, `role_audit_log`, con `tenant_id`): cada organización tiene sus roles; exactamente uno es el **dueño** (`is_owner`, índice único parcial), que no se edita, duplica ni borra y no guarda permisos (su poder es el bypass de `can`). Los roles base se siembran desde `ROLE_TEMPLATES` con el nombre de la plantilla (`Superadmin` = dueño, `Admin`, `Operator`); después son roles comunes que la organización puede editar o renombrar. El módulo `roles` (`roles.*`, gateado por `role.read/create/update/delete`) valida contra `TENANT_PERMISSIONS`, usa `version` para la concurrencia optimista (`ROLE_VERSION_CONFLICT`), no deja borrar un rol en uso (`ROLE_IN_USE` con `memberCount`) y registra cada cambio en `role_audit_log`. **Regla de escalada:** quien no es dueño solo puede crear, editar, duplicar o borrar roles cuyos permisos tenga él mismo con alcance igual o mayor (`isWithinPower`, `ROLE_PRIVILEGE_ESCALATION`).
- **Usuarios compartidos entre organizaciones** (mismo email en varios tenants; la cuenta `user` es global, el rol es de cada membresía):
  - La visibilidad de usuarios en un tenant es por **membresía** (`member` con `organization_id = tenantId`); el rol visible es el de `member.role_id` (`{ id, name, isOwner }`). Los miembros con el rol dueño solo se listan a un dueño; para el resto responden como inexistentes (`NOT_FOUND`).
  - **Asignar rol:** `users.create`/`users.update` reciben `roleId`, que se resuelve dentro del tenant (un rol ajeno es `ROLE_NOT_FOUND`). Solo se puede asignar un rol que pase `canAssignRole` (`roles.service.ts`): el dueño cualquiera; el resto, un rol no dueño cuyos permisos estén dentro de su poder. `roles.assignable` (`guardedProcedureAnyOf({ user: [create] }, { user: [update] })`) devuelve exactamente esos roles, para que quien gestiona usuarios sin `role.read` pueda elegir uno. Nadie cambia su propio rol (`CANNOT_EDIT_OWN_ROLE`) y no se puede quitar el último dueño (`ROLE_LAST_OWNER`).
  - Quien no es dueño no puede actuar (cambiar rol, renombrar, borrar, regenerar enlace) sobre un miembro cuyo rol actual sea más fuerte que el suyo.
  - El nombre y las credenciales son globales: un admin de tenant **no** puede renombrar ni regenerar el enlace de un usuario con más de una membresía (`USER_IN_MULTIPLE_ORGANIZATIONS`) ni de un admin de plataforma (`USER_IS_PLATFORM_ADMIN`). El rol sí se puede cambiar: solo toca esta membresía.
  - Eliminar un usuario en un tenant quita su membresía (y revoca sus sesiones activas en esa organización), también si tiene otras membresías. La fila global `user` solo se borra si no le quedan membresías, no es admin de plataforma y no tiene filas en `platform_access_log` (la FK restringe el borrado para no perder la autoría de la auditoría; la cuenta queda sin organización).
  - `users.create` con un email que ya existe: si ya es miembro de este tenant, `USER_ALREADY_EXISTS`; si existe globalmente sin membresía aquí, solo un admin de plataforma puede adjuntarlo (los admins de tenant reciben `USER_ALREADY_EXISTS`, para no permitir tomar cuentas ajenas pre-registradas); no se toca su contraseña. Un email nuevo crea la cuenta con enlace de contraseña (`WEB_APP_URL`).
  - Las preferencias (`user_preferences`) son por `(tenant_id, user_id)`.
  - **Columnas heredadas:** `user.role` y `member.role` (texto) no autorizan. `user.role` solo lo escribe el plugin `admin` de Better Auth al registrarse una cuenta (`defaultRole`); `member.role` se sigue escribiendo con la clave del rol base equivalente (`legacyMemberRoleOf`, `member` para roles propios) porque la columna es `NOT NULL` y el plugin `organization` la lee. Se eliminarán en una fase posterior.
- Subidas a R2 con prefijo por tenant: `tenant/<tenantId>/payments/…` (los comprobantes anteriores conservan la clave con la que se guardaron) y `tenant/<tenantId>/products/<productId>/…` (imágenes de producto).

### 11.7 Seeds y alta de tenants

Ver §8.1 (`tenant:create`, `db:seed --demo=prod|local`, usuarios demo). Toda función `seedX` recibe `tenantId`, y los flags de `db:seed` ya documentados se mantienen. Los crons (`registerCrons(tenantId)`) no están conectados a `server.ts` en esta fase: los jobs se corren a mano, para una organización (`pnpm --filter api jobs:event-reminders -- --tenant=<slug>`) o para todas (`-- --all`, una transacción por organización; si una falla, las demás siguen).

### 11.8 Endurecimiento HTTP (`server.ts`)

- **Cabeceras** (`core/express/securityHeaders.ts`): sin `x-powered-by`. Se envían `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` y `Cross-Origin-Opener-Policy: same-origin`. La API solo sirve JSON, así que la CSP no afecta a la web. HSTS se envía solo con `NODE_ENV=production`.
- **Origen** (`core/express/originGuard.ts`, montado en `/trpc` y `/api/uploads`): un método que no sea `GET`/`HEAD`/`OPTIONS` se rechaza con 403 `FORBIDDEN_ORIGIN` cuando trae `Origin`, o `Referer` si no hay `Origin`, fuera de `WEB_ORIGIN`. Usa la misma lista que CORS (`isAllowedOrigin` de `cors.ts`). Las llamadas sin `Origin` ni `Referer` (servidor a servidor, scripts) pasan. `/api/auth` tiene su propio chequeo de Better Auth.
- **Lotes de tRPC:** `maxBatchSize: TRPC_MAX_BATCH_SIZE` (20, `core/trpc/batch.ts`). El `httpBatchLink` de la web usa `maxItems: 20`, y nunca puede ser mayor.
- **Caché de cookie de sesión:** `maxAge` de 60 s. El `middleware.ts` de la web la usa para redirigir (`mustChangePassword`); el rol no viaja en la cookie. tRPC y `guardTenantSession` la saltean (`disableCookieCache`).
- **`/update-user` por HTTP:** rechaza `image` (la web solo cambia `name`).

---

## 12. Row Level Security (segunda barrera)

Spec: `docs/superpowers/specs/2026-11-08-multitenant-fase1b-rls-design.md`. Runbook de despliegue: `docs/superpowers/runbooks/multitenant-cutover.md`. `tenantEq` sigue siendo obligatorio (§11.3): el RLS es la red de seguridad si una consulta lo olvida, no su reemplazo. Se recomienda **Postgres >= 15** (en versiones anteriores `public` concede `CREATE` a `PUBLIC` por defecto y `db:roles` no lo revoca); ningún código lo exige.

### 12.1 Roles y variables de conexión

| Rol | Atributos | Lo usa | Variable |
| --- | --- | --- | --- |
| `owner` | dueño de las tablas; debe tener `BYPASSRLS` o ser superusuario (requisito del administrador: ni `db:roles` ni `mt:verify` lo comprueban; las migraciones de datos cruzan organizaciones) | migraciones, `db:reset`, `db:baseline`, `db:roles`, `db:studio` | `DATABASE_OWNER_URL` |
| `app` | sin `SUPERUSER`, `BYPASSRLS` ni `CREATEROLE`; solo `SELECT/INSERT/UPDATE/DELETE` y secuencias | la API en cada petición, jobs | `DATABASE_APP_URL` |
| `platform` | `BYPASSRLS`; no atiende peticiones de usuarios, salvo las de la consola de plataforma (§15) | `db:seed`, `tenant:create`, `mt:verify` y los procedures de la consola (`platformDb()`) | `DATABASE_PLATFORM_URL` |

- `pnpm --filter api db:roles` (idempotente) crea `app` y `platform`, concede permisos y fija `ALTER DEFAULT PRIVILEGES` para las tablas que cree el dueño. Se conecta con `DATABASE_OWNER_URL` y toma el nombre y la contraseña de cada rol del usuario y la contraseña de `DATABASE_APP_URL` y `DATABASE_PLATFORM_URL` (decodificados como los decodifica el driver, así que la contraseña va codificada con `encodeURIComponent` si tiene `@ : / % ? #`…). Falla nombrando la variable si falta alguna de las dos URLs o si no trae usuario y contraseña, y si los usuarios coinciden entre sí o con el dueño. No imprime URLs ni contraseñas.
- `requireDatabaseUrl` (`db/databaseUrls.ts`) nunca cae a otra variable: un script sin su URL falla con un mensaje claro.
- **Verificación al arrancar** (`db/roleGuard.ts`): la API no arranca si el rol de `DATABASE_APP_URL` es superusuario, tiene `BYPASSRLS` o `CREATEROLE` (podría concederse un rol que salta el RLS) o es **miembro** (transitivo) de un rol que salta el RLS; `mt:verify` hace la misma comprobación. Los roles creados desde la consola de Neon pertenecen a `neon_superuser`: el rol `app` debe crearse con `db:roles`.
- Un administrador de plataforma (`user.isPlatformAdmin`) es una persona, no un rol de base: la API sigue usando `app` con una organización fijada, una a la vez. La consola de plataforma (§15) es la excepción acotada: sus procedures usan `platformDb()` con filtro explícito por organización.

### 12.2 Políticas

Para cada tabla con `tenant_id` (lista `TENANT_TABLES`, más `platform_access_log`), declaradas con `pgPolicy` en el schema Drizzle:

- `ENABLE` y `FORCE ROW LEVEL SECURITY` (el dueño tampoco las salta por serlo).
- Una sola política `FOR ALL` con `USING` y `WITH CHECK`: `tenant_id = current_setting('app.tenant_id', true)`.
- **Falla cerrado:** sin organización fijada `current_setting` es nulo, la comparación no es verdadera y no se ven filas ni se puede insertar.
- La migración `0005_tenant_rls.sql` se genera con `db:generate`; el `FORCE` se agrega a mano (Drizzle no lo genera). Al añadir una tabla de negocio nueva, su migración debe incluir `ENABLE`, `FORCE` y la política; la guarda `tenantTables.test.ts` y `mt:verify` lo comprueban.
- Las tablas de autenticación (`user`, `session`, `account`, `verification`, `invitation`, `organization`, `member`) **no** tienen RLS: Better Auth las lee durante el login, antes de que exista organización activa, y un usuario puede pertenecer a varias. Siguen protegidas por el código.

### 12.3 Transacción por petición

`protectedProcedure` (y `guardedProcedure*`) hace, en este orden:

1. `evaluateTenantAccess`: membresía, sobre tablas sin RLS y fuera de la transacción.
2. Si es un administrador de plataforma sin membresía, escribe la fila de auditoría en su **propia** transacción corta, antes de la de la petición (un fallo de la petición no la revierte y la petición no retiene una conexión mientras espera otra).
3. `withTenantTx(tenantId, …)`: abre la transacción y ejecuta `set_config('app.tenant_id', tenantId, true)`. Dentro resuelve el acceso (`resolveAccess`, porque `role`/`role_permission` tienen RLS) y ejecuta el procedure.
4. Éxito: `COMMIT`. Error: `ROLLBACK`.

El contexto que recibe el procedure añade:

- **`ctx.db`**: la transacción de la petición. `xModule(ctx)` construye los repositories con ella; las transacciones que abre un repository (`this.db.transaction`) son puntos de guardado dentro de la de la petición.
- **`ctx.runInTenant(fn)`**: abre una transacción corta independiente con el tenant fijado (`fn` recibe un `tx`).
- **`ctx.afterCommit(task)`**: encola una tarea que corre cuando la petición ya hizo `COMMIT` (se descarta si hay `ROLLBACK`; un fallo de la tarea se registra y no afecta la respuesta). Para trabajo en segundo plano que debe ver datos ya confirmados (ej. generar el PDF de una cotización recién creada).

**`withTenantTx(tenantId, fn, database?)`** (`db/tenantTx.ts`) es la única forma de fijar el tenant. Reglas:

- El `set_config` es **siempre transaction-local** (`is_local = true`). Prohibido a nivel de sesión (`false`): la conexión vuelve al pool con el tenant y lo filtraría a otra petición.
- Rechaza un `tenantId` vacío. El tenant sale de la sesión (`ctx.tenant.id`), nunca del `input`.
- Procedures sin organización (públicos, `authedProcedure`, `tenant.memberships`/`tenant.select`) no abren esta transacción y no tocan tablas con RLS.

### 12.4 Operaciones lentas: `shortTxProcedure` y patrón de tres fases

Cada petición con tenant retiene una conexión de principio a fin, así que una llamada externa lenta (servicio de PDF, subida a R2) no puede ocurrir dentro de esa transacción. Hoy: `quotes.generatePdf`, `quotes.regeneratePdf`, la subida de adjuntos de pago y la de imágenes de producto (que además procesa la imagen con `sharp` fuera de toda transacción).

- Usar **`guardedShortTxProcedure(permiso)`** (o `shortTxProcedure`): hace las mismas comprobaciones, pero no abre la transacción larga; `ctx.db` **no existe** y el service recibe `ctx.runInTenant`. `protectedProcedure` lanza un error si el procedure declara `shortTx`.
- Patrón de tres fases: (1) transacción corta que lee y valida (`runInTenant`); (2) llamada externa **sin** transacción abierta; (3) otra transacción corta que guarda el resultado. Si el guardado de la fase 3 falla tras haber subido un archivo, se borra el archivo (mejor esfuerzo) y se relanza el error original.
- Los repositories de esas rutas se construyen dentro de cada fase con el `tx` recibido (`(tx) => new XRepository(tx, tenantId)`); nunca capturar el `tx` de una fase en otra.
- Ver `modules/quotes/quotes.module.ts` (`quotesPdfModule`), `PaymentAttachmentUploader` en `modules/payments/` y `ProductImageUploader` en `modules/products/`.

### 12.5 Rutas de Express

`guardTenantSession` replica la cadena de `shortTxProcedure`: sesión sin caché, organización, acceso en una transacción corta, auditoría de plataforma. No mantiene transacción durante el handler: expone `res.locals.runInTenant` y el controller abre transacciones cortas con él (mismo patrón de tres fases para la subida a R2).

### 12.6 Código que corre fuera de la cadena

- **Better Auth** usa su propio pool, `authDb` (`db/index.ts`, `DB_AUTH_POOL_MAX`, por defecto 3). Corre dentro de peticiones que ya retienen una conexión de `DB_POOL_MAX`; con el mismo pool podría quedarse esperando una conexión que nunca se libera. Solo toca tablas sin RLS. Código que corra dentro de una petición pero fuera de `ctx.db` (ej. `auth.api.signUpEmail` en `users.create`) debe usar `authDb`, no el pool principal.
- **Scripts que cruzan organizaciones** (`createTenant`, seeds, `mt:verify`) usan `platformDb()` (`db/platform.ts`, `DATABASE_PLATFORM_URL`). La API solo lo usa en los procedures de la consola de plataforma (§15); el resto de módulos no lo importa.
- **Jobs** (`jobs:event-reminders -- --tenant=<slug>` o `-- --all`) usan `app` y abren una transacción por organización.
- **Pool:** `DB_POOL_MAX` (por defecto 10) dimensiona las transacciones de petición. Conexiones por instancia = `DB_POOL_MAX + DB_AUTH_POOL_MAX`; multiplicado por las instancias debe quedar por debajo del límite del plan de Postgres (dimensionado y prueba de carga en el runbook).

### 12.7 Brecha conocida: las FK se verifican sin RLS

Postgres comprueba las claves foráneas saltándose el RLS. Con el tenant A fijado, el rol `app` podría insertar una fila cuya FK de una sola columna apunte a una fila del tenant B (ej. `quotes.client_id` -> `clients.id`) y sondear su existencia. Hoy lo evita la resolución de ids por lecturas acotadas (§11.4), que con RLS devuelven cero filas para ids ajenos (ids uuid, difíciles de adivinar). La defensa estructural serían FK compuestas `(x_id, tenant_id) -> padre(id, tenant_id)` en ~29 tablas: **decisión aparcada** (migración aparte). Hasta entonces, no saltarse §11.4.

### 12.8 Pruebas

- Las pruebas de integración existentes conectan con un rol que se salta el RLS (prueban la lógica); el aislamiento lo prueban las suites con el rol `app`: `db/schema/test/rls.int.test.ts` (consulta sin filtro, sin tenant fijado, `INSERT`/`UPDATE`/`DELETE` ajenos, por cada tabla), la cadena completa por tRPC y la ruta de subida de Express, con roles de prueba propios (`src/test/roles.ts`, nombres distintos de los reales para no resetear sus contraseñas).
- `drizzle-kit push` (usado solo por el harness de integración sobre su base descartable) crea las políticas **sin** `USING`/`WITH CHECK` y nunca agrega `FORCE`; por eso `src/test/rlsPolicies.ts` las reescribe en el global setup. Producción y desarrollo usan migraciones, no `push`.
- `modules/test/noGlobalDb.test.ts` falla si un archivo de `modules/` importa el `db` global (cualquier forma de import, re-export o `require`).
- `mt:verify` (con `DATABASE_PLATFORM_URL`) comprueba que cada tabla con `tenant_id` tiene RLS habilitado, forzado y con su política, y, si `DATABASE_APP_URL` está definida, que el rol de la API no se salta el RLS.

---

## 13. Módulos y add-ons por organización (features)

Spec: `docs/superpowers/specs/2026-11-13-multitenant-fase4a-features-design.md`. Cada organización tiene su propia lista de **módulos** y **add-ons** contratados. Decisiones de diseño: **no hay planes** (el administrador de plataforma activa las features una a una por organización), el **precio es solo informativo** (ninguna lógica cobra) y las funciones experimentales ("labs") quedan fuera de alcance.

### 13.1 Catálogo (`@repo/guards`)

- `packages/guards/src/features/registry.ts`: `FEATURES` (`Record<FeatureKey, { kind, requires }>`), con `kind` `core` | `module` | `add-on` (`'addon'` en el código). `FEATURE_KEYS`, `isFeatureKey(value)` e `isToggleable(key)` (`false` para las `core`).
- Claves: `core` = `auth`, `users`, `roles`, `settings`, `clients`, `catalog`, `dashboard`, `support`; `module` = `quotes`, `events`, `notifications`, `invoicing`; `addon` = `priceTiers`, `configurableOptions`, `productGallery`, `unitsOfMeasure`, `extraCharges`, `clientTaxData`. **`events` requiere `quotes`** (un evento nace de una cotización aceptada: `events.quote_id` es `NOT NULL`). **`invoicing` requiere `quotes`** y no requiere `events`.
- Las `core` están siempre activas, no tienen fila en la base y no se pueden modificar.
- `resolveFeatures(rows, now)` (`resolve.ts`, pura): una feature está activa si `enabled`, no venció (`expires_at` `NULL` o posterior a `now`) y todas las que requiere están activas. Devuelve el conjunto de `FeatureKey` activas, núcleo incluido.
- `resourceModules.ts`: `RESOURCE_MODULE` asocia recursos de permisos a un módulo (`quote`, `pipeline`, `payment`, `charge_type` y los de configuración de cotizaciones → `quotes`; `event`, `staff`, `event_type`, `reschedule_reason` → `events`; `invoice`, `invoice_settings` → `invoicing`) y `moduleOfResource(resource)` lo consulta. Es lo que hace automático el guard de módulos (§13.4).
- Los schemas Zod de la respuesta de `features.mine` están en `packages/schemas/src/features.ts` (`myFeaturesSchema`).

### 13.2 Modelo de datos y RLS

- `db/schema/features.ts`: **`tenant_features`** (PK `tenant_id` + `feature_key`; `enabled`, `activated_at`, `expires_at` con `NULL` = permanente, `updated_at`; `price_cents`, `billing_period`, `currency` informativos) y **`tenant_feature_events`** (historial: acción `enabled | disabled | updated`, `before`/`after` en JSON, `actor`, `created_at`).
- **`tenant_features` es de solo lectura para `app`:** `tenantReadPolicy(table)` (`db/rls/policy.ts`) declara una única política `FOR SELECT` (`tenant_features_tenant_read`). Sin política de escritura, con RLS forzado, un `INSERT` del rol `app` falla y un `UPDATE`/`DELETE` afecta 0 filas, aunque `db:roles` le conceda los permisos de tabla. Solo escribe el rol `platform` (`BYPASSRLS`).
- **`tenant_feature_events`:** RLS habilitado y forzado, **sin política**: `app` no ve ni escribe nada.
- Ambas tablas están en `PLATFORM_MANAGED_TABLES` (`db/rls/policy.ts`) y **fuera de `TENANT_TABLES`**, que asume la política `FOR ALL` de §12.2. Tienen sus propias comprobaciones en `mt:verify` y en `db/rls/test/features.rls.int.test.ts`.
- **`products.price`:** entero nullable en centavos, **por unidad**. Un producto es *cotizable* si tiene `price` o si `priceTiers` está activo y tiene al menos un tier.
- Migración `drizzle/0006_tenant_features.sql`: ver el runbook (sección 8).
- Una tabla nueva de este tipo (que escribe solo `platform`) se añade a `PLATFORM_MANAGED_TABLES`, **no** a `TENANT_TABLES`, y lleva su comprobación en `mt:verify`.
- `platform_audit_log` (§15.3) también está en `PLATFORM_MANAGED_TABLES`: RLS habilitado y forzado, sin política, como `tenant_feature_events`. Su `tenant_id` es opcional, otra razón para dejarla fuera del contrato `FOR ALL`.

### 13.3 Contexto y caché

- `ctx.features` (`ReadonlySet<FeatureKey>`, núcleo incluido) se resuelve en la cadena tRPC (`core/trpc/trpc.ts`, tipo en `core/trpc/tenantCtx.ts`) junto a `ctx.db`/`ctx.runInTenant`. Se lee con el rol `app` (`lib/features/repository.ts`, `loadTenantFeatures`), dentro de la transacción de la petición (como punto de guardado) o en una transacción corta en las rutas `shortTx`.
- **Caché** (`lib/features/cache.ts`, `getTenantFeatures`): en memoria, **por organización**, TTL `FEATURE_CACHE_TTL_MS` = 30 s. Guarda las **filas**, no el conjunto resuelto, para que un vencimiento dentro del TTL se aplique a tiempo.
- **Falla cerrado:** si la lectura falla, la petición sigue con **solo el núcleo** activo, el error se registra y **no se cachea** (la siguiente petición reintenta).
- `clearFeatureCache(tenantId?)` vacía una organización o toda la caché (lo usan las pruebas).
- **Consecuencia operativa:** los scripts (§13.6) son otro proceso y no invalidan la caché de la API. Un cambio hecho con `feature:set`/`feature:unset` se aplica **en hasta 30 s**. Los cambios hechos desde la consola de plataforma (§15) corren en el proceso de la API y llaman a `clearFeatureCache(organizationId)` después del `COMMIT`: se aplican al instante en esa instancia.

### 13.4 Bloqueo: módulos automáticos, add-ons explícitos

- **Módulos, automático (solo mutaciones).** `guardedProcedure`, `guardedShortTxProcedure` y `guardedProcedureAnyOf` (`core/trpc/trpc.ts`) validan el permiso del rol y además que el módulo del recurso (`moduleOfResource`) esté activo. En `guardedProcedureAnyOf` el error nombra el módulo solo si **todos** los checks que el rol cumple caen sobre módulos inactivos. Un procedure nuevo con `guardedProcedure({ [RESOURCES.QUOTE]: [...] })` queda gateado sin código extra.
- **Add-ons y otros casos, explícito.** `requireFeature(key)` (`core/trpc/requireFeature.ts`) es un middleware que se encadena con `.use(...)`. Hoy gatea `priceTiers`, `configurableOptions`, `productGallery` y `unitsOfMeasure` en `modules/products/products.router.ts` y `modules/events/events.router.ts`, `unitsOfMeasure` y `extraCharges` en los routers de sus catálogos, y `notifications` en `modules/notifications/notifications.router.ts` (procedures sin recurso de permiso propio). `productGallery` gatea reordenar y destacar imágenes (sin el add-on un producto admite una imagen y subir otra la reemplaza; borrar siempre se permite). `unitsOfMeasure` gatea crear, editar y activar/desactivar unidades (`modules/unitsOfMeasure/unitsOfMeasure.router.ts`) y elegir o cambiar la unidad de un producto (`ProductsService`); sin el add-on un producto nuevo toma la unidad neutra `und` (`NEUTRAL_UNIT_CODE`) y las unidades siguen legibles.
- **Regla "ocultar y conservar": solo mutaciones.** Las mutaciones sobre un módulo apagado se rechazan; las consultas pasan, así que los datos ya guardados se conservan y siguen legibles, y vuelven a operar al reactivar. La web impide el acceso a la pantalla (docs/frontend/architecture.md §9.4).
- **Excepciones conscientes** a la regla (decididas, no omisiones):
  1. Los servicios insertan notificaciones como efecto secundario aunque `notifications` esté apagado.
  2. El job de recordatorios (`jobs/eventReminders.job.ts`) omite a las organizaciones con `events` o `notifications` inactivos (además de exigir `configurableOptions`).
- **Error:** `FEATURE_NOT_ENABLED` (`ErrorCodes.feature.NOT_ENABLED`), `FORBIDDEN` con `AppError` de HTTP 403 y `{ feature }` en los datos (`featureNotEnabled(feature)`).
- **Rutas de Express:** `guardTenantSession` (`core/express/middleware/guardTenantSession.ts`) aplica la misma regla a la subida de adjuntos: los métodos que no son lectura responden 403 con `{ errorCode: 'FEATURE_NOT_ENABLED' }` si el módulo está inactivo.
- **Por qué `requireFeature` usa una segunda instancia de `initTRPC`:** el middleware se construye con su propio `initTRPC.context<{ features }>()` porque `trpc.ts` importa `requireFeature.ts` (para `featureNotEnabled` e `inactiveModuleOf`); importar de vuelta la instancia de `trpc.ts` crearía un ciclo de imports. El contexto que declara es solo `{ features }`, que es lo que la cadena tenant ya aporta.
- **Reglas de dominio ligadas a features:**
  - Productos: con `priceTiers` apagado, un `create`/`update` con tiers no vacíos responde `FEATURE_NOT_ENABLED`; una lista vacía no falla y deja lo guardado intacto (`products.service.ts`).
  - Cotizaciones: sin tiers, el subtotal de una línea se valida contra `products.price × quantity`; un producto sin precio ni tiers activos responde `PRODUCT_NOT_QUOTABLE` (`ErrorCodes.product.NOT_QUOTABLE`, `quotes.service.ts`). Solo se revalidan las líneas nuevas o modificadas (las que `matchStoredLines`, `quotes.validation.ts`, no empareja con una línea guardada): las cotizaciones existentes conservan su precio congelado.
  - Con `configurableOptions` apagado, los ajustes de opciones se ignoran en la lógica pero conservan su valor.
  - Cotizaciones: sin `extraCharges`, aplicar o cambiar un cargo responde `FEATURE_NOT_ENABLED` (`QuotesService.resolveCharges`); los cargos ya guardados se conservan y se recalculan al editar (§14.7).
  - Cotizaciones: sin `events` activo, `quotes.approve` confirma la cotización y no crea el evento derivado; activar `events` después no lo crea retroactivamente (`QuotesService.approve`, `QuotesRepository.approve` con `eventData` nulo).

### 13.5 Endpoint `features.mine`

`modules/features/` (`features.router.ts`, `features.service.ts`, `features.module.ts`): `features.mine`, `protectedProcedure` (cualquier miembro de la organización), devuelve las features activas y su vencimiento a partir de `ctx.features`. La web lo usa para decidir qué mostrar (`docs/frontend/architecture.md` §9.4); las features no viajan en la sesión.

### 13.6 Administración: servicio y scripts

`lib/features/admin.ts` (`setFeature`, `unsetFeature`, `listFeatures`) es el servicio compartido; corre sobre el rol `platform` y, en una sola transacción que bloquea la fila de la organización: valida la clave contra el catálogo (`FEATURE_UNKNOWN_KEY`), rechaza las `core` (`FEATURE_NOT_TOGGLEABLE`), valida dependencias, escribe `tenant_features` y registra el cambio en `tenant_feature_events`.

- Activar `events` sin `quotes` activo falla (`FEATURE_MISSING_DEPENDENCY`); desactivar `quotes` con `events` activo también (`FEATURE_HAS_DEPENDENTS`, nombra a las dependientes). **Activar `quotes` antes que `events`.**
- Desactivar deja la fila con `enabled = false` para conservar precio y fechas. Los campos no indicados al re-activar conservan su valor.

```bash
pnpm --filter api feature:list  --tenant <slug>
pnpm --filter api feature:set   --tenant <slug> --key <key> [--expires YYYY-MM-DD] [--price <cents>] [--period monthly|yearly] [--currency USD]
pnpm --filter api feature:unset --tenant <slug> --key <key>
```

- `--expires` es el **último día activo**: se guarda el inicio del día siguiente en UTC.
- Para borrar un valor guardado: `--expires never` deja la feature permanente (`expires_at` en `NULL`) y `--price none`, `--period none`, `--currency none` ponen esa columna en `NULL`; omitir la opción conserva el valor. `never`/`none` no son válidos en otras opciones.
- `--price` es un entero en centavos; `--period` es `monthly` o `yearly` (`BILLING_PERIODS`); `--currency` es un código ISO de 3 letras.
- Los scripts (`db/scripts/feature.ts`) usan `DATABASE_PLATFORM_URL`; el actor del historial es el usuario del sistema operativo.
- El seed de demo (`seedDemoFeatures`, `db/seeds/demo.ts`) activa todas las features activables. `tenant:create` **no** activa ninguna: una organización nueva nace solo con el núcleo (runbook, sección 8).

### 13.7 Verificación y pruebas

- `mt:verify` comprueba que `tenant_features` tiene RLS habilitado y forzado con la única política `tenant_features_tenant_read`, que `tenant_feature_events` tiene RLS y ninguna política, que ambas tablas existen (si falta una, la reporta como problema), que ninguna fila tiene una clave `core` o desconocida y que ninguna organización tiene `events` activo sin `quotes`.
- Pruebas: catálogo (`packages/guards/src/features/test`), caché (`lib/features/test/cache.test.ts`), servicio (`lib/features/test/admin.int.test.ts`), RLS (`db/rls/test/features.rls.int.test.ts`), guards (`core/trpc/test/featureGuards.int.test.ts`, `core/express/middleware/test/guardTenantSession.features.int.test.ts`) y `modules/features/test`.

### 13.8 Receta — Añadir una feature nueva

1. **Registro:** entrada en `DEFINITIONS` de `packages/guards/src/features/registry.ts` (`kind`, `requires`); un `core` no puede requerir una no-core (lo valida un test del catálogo).
2. **Bloqueo en la API:** si es un módulo con recursos de permisos propios, mapear cada recurso en `RESOURCE_MODULE` (`resourceModules.ts`) y el guard se aplica solo. Si es un add-on o el endpoint no tiene recurso asociado, `.use(requireFeature('<key>'))` en cada mutación afectada. No bloquear consultas.
3. **Web:** `feature: '<key>'` en el ítem de `lib/navigation/constants/items.ts` y, si hace falta, en `ROUTE_PATTERNS`; `useFeature`/`<Feature>` en los controles de add-ons (docs/frontend/architecture.md §9.4).
4. **i18n es/en:** el nombre en `features.<key>` de `locales/{es,en}/common.json`.
5. **Tests:** catálogo (dependencias), guard o `requireFeature` (mutación bloqueada, consulta no), y web si hay gating de UI. Si la feature añade datos nuevos por organización, aplicar §11 como siempre.
6. **Organizaciones existentes:** una feature nueva no tiene fila en ninguna, así que nace apagada. Para darla a organizaciones que ya la usaban, activarla con `feature:set` o con una migración de datos.

---

## 14. Catálogo genérico

El catálogo no asume un tipo de negocio. Spec: `docs/superpowers/specs/2026-11-14-catalogo-generico-fase1-design.md`.

### 14.1 Regla: nunca atar nombres al cliente

- Ningún código, texto, seed ni plantilla puede depender del nombre de un producto, grupo u opción de un cliente (p. ej. ramas por `name === '...'` en el PDF). El comportamiento sale de **datos** (unidad, categoría, tipo de selección), nunca de un nombre.
- Los seeds usan productos neutros (`db/seeds/catalog.ts`) y todos los textos de dominio en la web salen del vocabulario por organización (frontend §10.1).

### 14.2 Unidades de medida (`modules/unitsOfMeasure`)

- Tabla `units_of_measure` por organización (`name`, `plural_name`, `code`, `dimension`, `factor` decimal, `is_base`, `is_system`). Las 23 unidades de sistema salen de `SYSTEM_UNITS` (`@repo/schemas`): una organización nueva recibe solo la neutra `und` y el resto se crea al activar el add-on (`setFeature`), sin tocar las existentes. Los seeds las crean todas (`seedUnitsOfMeasure`, **antes** del catálogo). `products.uom_id` es `NOT NULL` con FK `RESTRICT`; `DEFAULT_UNIT_CODE` es `pers`.
- Router `unitsOfMeasure`: `list`, `options` (`guardedProcedureAnyOf`: `unit_of_measure.read` o `product.create`/`product.update`), `create`, `update`, `disable`, `enable`. Sin borrado.
- Reglas: código único por organización sin distinguir mayúsculas (`UNIT_CODE_TAKEN`); factor > 0 y la base vale 1 (`UNIT_INVALID_FACTOR`); una unidad de sistema no cambia código, dimensión ni factor (`UNIT_SYSTEM_IMMUTABLE`); una unidad en uso no cambia dimensión ni factor y no se desactiva si la usa un producto activo o cualquier línea de cotización (`UNIT_IN_USE`); id ajeno o inexistente (`UNIT_NOT_FOUND`).
- **La unidad de la línea es una copia al cotizar:** `quote_lines.uom_id` (`NOT NULL`) guarda la unidad con la que se cotizó y las lecturas de cotización y evento devuelven `unit` desde la línea, nunca desde el producto, así que cambiar la unidad del producto no altera lo ya cotizado (no hay bloqueo de unidad en el producto). `QuoteLineInput.uomId` es opcional: omitido toma la unidad actual del producto; distinto de ella solo se acepta si la misma cotización ya tiene una línea de ese producto con esa unidad (`replaceLines` borra y reinserta, y así conserva la unidad congelada); si no, `QUOTE_INVALID_LINE_UNIT`. La resolución es con lecturas del tenant, antes de escribir nada.

### 14.3 Categorías y campos del producto (`modules/productCategories`)

- Tabla `product_categories` (nombre único sin distinguir mayúsculas por organización). Router `productCategories`: `list`, `options`, `create`, `update`, `disable`, `enable`, `delete` (solo sin productos; con productos solo se desactiva: `PRODUCT_CATEGORY_IN_USE`). Otros códigos: `PRODUCT_CATEGORY_NOT_FOUND`, `PRODUCT_CATEGORY_NAME_TAKEN`.
- `products` suma `category_id`, `sku` (único por organización sin distinguir mayúsculas cuando existe: `PRODUCT_SKU_TAKEN`), `cost` y `min_quantity` (≥ 1, reemplaza al ajuste `min_persons_per_line`). Las cotizaciones rechazan una línea por debajo del mínimo (`QUOTE_BELOW_MIN_QUANTITY`).
- **`cost` es un dato sensible:** solo lo ve y edita quien tiene `product_cost.read` / `product_cost.update`. `publicProductColumns` no lo incluye; solo `productCostColumns` lo selecciona, y el PDF y las lecturas internas nunca lo devuelven (`PRODUCT_COST_FORBIDDEN` si se intenta escribir sin permiso).
- Cantidades: en BD y API el campo se llama `quantity` (antes `num_persons`; migración `0007`).

### 14.4 Perfil de la organización (`tenant_profile`)

- Tabla `tenant_profile` (PK `tenant_id`, `catalog_kind`). Es **platform-managed** (`PLATFORM_MANAGED_TABLES` en `db/rls/policy.ts`): la app solo la lee (política de solo `SELECT`, `FORCE ROW LEVEL SECURITY`) y la escribe el rol `platform`. Sin fila se aplica `DEFAULT_CATALOG_KIND` (`products`).
- `CATALOG_KINDS` (`@repo/schemas`, hoy `products` y `services`) decide qué palabras usa la web para los ítems del catálogo. Agregar un tipo es una entrada en esa lista más sus palabras en el namespace `vocabulary` de la web; la columna es texto, sin migración.
- Lectura: `tenant.profile` (`protectedProcedure`, `getCatalogKind`). Escritura: `setCatalogKind` (`lib/tenancy/profile.ts`), expuesta solo por scripts: `pnpm --filter api tenant:set-catalog-kind --tenant <slug> --kind <products|services>` y `tenant:create --catalog-kind <kind>`. Un tipo desconocido falla con `TENANT_UNKNOWN_CATALOG_KIND`.
- El seed de demo asigna un tipo a cada tenant (`demo-norte` `products`, `demo-sur` `services`).

### 14.5 Imágenes de producto y `sharp`

- Tabla `product_images` (hasta `PRODUCT_IMAGES_MAX` = 5 por producto; una sola destacada, índice único parcial). Las claves de R2 nunca salen del servidor; el recurso expone `{ id, imageUrl, thumbUrl, isFeatured, sortOrder }`.
- Subida: `POST /api/uploads/products/:productId/images` (`modules/products/products.express.ts`, `guardTenantSession({ product: [update] })`, multer en memoria, 5 MB, jpeg/png/webp). El servicio `ProductImageUploader` usa el patrón de tres fases (§12.4): comprobar en una transacción corta, procesar y subir **sin** transacción, insertar en otra corta; si algo falla tras subir, borra los archivos.
- `lib/images/processImage.ts` usa **`sharp`** (carga dinámica): valida el formato por contenido, límite de 50 MP, corrige la orientación, quita EXIF y genera WebP de hasta 1600 px y una miniatura de hasta 400 px.
- Claves en R2: `tenant/<tenantId>/products/<productId>/<uuid>.webp` y `…-thumb.webp`.
- Mutaciones por tRPC (`products.images.setFeatured`, `reorder`, `delete`) con `product.update`; cada una bloquea la fila del producto (`FOR UPDATE`). Duplicar un producto **no** copia imágenes.
- Errores: `PRODUCT_IMAGE_NOT_FOUND`, `PRODUCT_IMAGE_LIMIT_REACHED`, `PRODUCT_IMAGE_INVALID_IMAGE`, `PRODUCT_IMAGE_TOO_LARGE`, `PRODUCT_IMAGE_UPLOAD_FAILED`.
- **Despliegue:** `sharp` es un binario nativo y está como `--external:sharp` en el `build` de esbuild; hay que ejecutar `pnpm install` en la plataforma de destino (no copiar `node_modules` de otra). Si falta, solo fallan las subidas.

### 14.6 Impuesto por producto y por línea

Spec: `docs/superpowers/specs/2026-11-16-impuesto-por-linea-design.md`. No hay impuesto por estado (la tabla `state_settings` y `applyTaxByState` se eliminaron en la migración `0014`) ni aviso de tasas desactualizadas.

- `app_settings.default_tax_rate` (`numeric(6,5)`, default 0): tasa con la que nace un producto. Se lee y escribe en `config.updateTaxPreferences` (`defaultTaxRate`, permiso `tax_rates.update`).
- `products.tax_rate` (`NOT NULL`) y `products.tax_exempt`: `products.create` sin `taxRate` toma la tasa por defecto de la organización (0 si aún no tiene `app_settings`); `update` omitido conserva lo guardado; `duplicate` copia ambos. Un producto exento cotiza a 0 sin perder su tasa.
- **La tasa de la línea es una copia al cotizar:** `quote_lines.tax_rate` y `quote_lines.tax_amount` (`NOT NULL`). Al crear o editar, `QuotesService` copia la tasa vigente del producto (0 si exento, `QuotesRepository.findProductTaxRates`, lecturas del tenant); una línea reenviada sin cambios conserva la suya, con el mismo emparejamiento que la unidad (`matchStoredLines`). El vendedor no envía la tasa.
- El cálculo es `computeQuoteTotals` (`@repo/schemas`), el mismo en vista previa, guardado y PDF (cascada en `docs/mach-bar-domain.md` §7). Devuelve el impuesto por línea y el desglose por tasa; las sumas de partes son exactas (`allocateProportionally`, mayor residuo).
- Recursos: la línea expone `taxRate` y `taxAmount`; el detalle de la cotización, `taxBreakdown` (impuesto guardado por tasa, `summarizeLineTaxes`); el PDF lista un impuesto por tasa. Si el `tax_amount` guardado de la cotización no coincide con la suma de sus líneas (solo cotizaciones anteriores a `0014` sin líneas), la diferencia va como una entrada con `taxRate: null` (en el PDF, "Tax" sin porcentaje).

### 14.7 Cargos adicionales (`modules/chargeTypes`, add-on `extraCharges`)

Spec: `docs/superpowers/specs/2026-11-16-impuesto-por-linea-design.md` §3.2. Migración `0015` (runbook, sección 10).

- Tabla `charge_types` por organización (`name` único sin distinguir mayúsculas, `kind` `fixed` | `percent`, `default_value` `numeric(14,5)`, `is_active`, `sort_order`). El valor es en centavos enteros (≥ 0) si es fijo y una tasa `0 < v ≤ 1` (5 decimales) si es porcentaje: `isValidChargeValue` / `normalizeChargeValue` (`@repo/schemas`), con un `CHECK` equivalente en la base.
- Router `chargeTypes`: `list` (`charge_type.read`), `options` (`guardedProcedureAnyOf`: `charge_type.read` o `quote.create`/`quote.update`; solo activos), `create`, `update`, `disable`, `enable`. Sin borrado. Las mutaciones llevan `requireFeature('extraCharges')`; las lecturas no. Códigos: `CHARGE_TYPE_NOT_FOUND`, `CHARGE_TYPE_NAME_TAKEN`, `CHARGE_TYPE_INVALID_VALUE`, `CHARGE_TYPE_INACTIVE`.
- Permisos (`charge_type`: `create`, `read`, `update`, `disable`, `enable`): Admin sin `enable`, Operator solo `read`. `charge_type` está mapeado al módulo `quotes`.
- **El cargo de la cotización es una copia:** `quote_charges` (`quote_id` cascade, `charge_type_id` nullable `SET NULL`, `name`, `kind`, `value`, `amount`). `QuoteInput.charges: { chargeTypeId, value? }[]` (sin repetir tipo): cada id se resuelve con lecturas del tenant (`QuotesRepository.findChargeTypes`) antes de escribir; un tipo ajeno o inexistente es `CHARGE_TYPE_NOT_FOUND`, uno inactivo `CHARGE_TYPE_INACTIVE`, un valor fuera de rango `CHARGE_TYPE_INVALID_VALUE`. Sin `value` toma el valor por defecto del tipo. Un cargo reenviado con el mismo tipo y el mismo valor (o sin valor) que ya tiene la cotización conserva su copia aunque el tipo haya cambiado o esté inactivo.
- **Sin el add-on** no se pueden agregar ni cambiar cargos (`FEATURE_NOT_ENABLED`); los guardados se conservan tal cual cualquiera sea la entrada, se siguen leyendo y se recalculan al editar la cotización.
- Cálculo (`computeQuoteTotals`, `charges`): sin impuesto, después del total con impuesto; un porcentaje es `round(total con impuesto × tasa)`, cada uno sobre la misma base. El detalle de la cotización expone `charges` y el PDF lista cada cargo como un fee después del impuesto.

### 14.8 Ubicación de operación (`modules/locationSettings`, `@repo/geo`)

Spec: `docs/superpowers/specs/2026-11-16-ubicacion-operacion-design.md`. Migración `0016` (runbook, sección 11).

- **Datasets:** `@repo/geo` trae un archivo por país (hoy `US` y `NI`) con sus regiones (nivel 1) y localidades por región (nivel 2, cargadas bajo demanda con `loadLocalities`). Helpers puros: `getCountry`, `regionsOf`, `regionName`, `isValidPlace`, `coverageAllows`, `levelLabel`. Ninguna tabla guarda lugares: la cotización y el evento guardan una copia en texto.
- **Configuración:** `tenant_location` (una fila por organización; sin fila = apagada): `enabled`, `country`, `depth` (0 solo país, 1 región, 2 localidad), `scope` (`country` | `areas`), `ask_address`. `tenant_location_areas` (`region`, `locality` nula = toda la región; única por `(tenant_id, region, coalesce(locality, ''))`, FK a `tenant_location` en cascada) guarda la cobertura cuando `scope = 'areas'`. Ambas con RLS. Un `CHECK` exige `country`, `depth` y `scope` cuando `enabled`.
- Router `locationSettings`: `get` (`protectedProcedure`, cualquier miembro: el cotizador y los lectores la necesitan) y `update` (`location_settings.update`, recurso mapeado al módulo `quotes`). `update` valida todo antes de escribir y reemplaza fila y zonas en una transacción. Códigos: `LOCATION_SETTINGS_INCOMPLETE` (activar sin país, precisión o cobertura), `LOCATION_SETTINGS_INVALID_COUNTRY`, `LOCATION_SETTINGS_INVALID_DEPTH`, `LOCATION_SETTINGS_AREAS_REQUIRED` (`scope = 'areas'` sin zonas), `LOCATION_SETTINGS_INVALID_AREA` (región o localidad fuera del dataset), `LOCATION_SETTINGS_AREA_BEYOND_DEPTH` (zonas con `depth = 0`, o zona con localidad con `depth < 2`). Las zonas se guardan ordenadas, sin repetir y sin localidades de una región ya cubierta entera. Apagada, el formulario puede quedar parcial; cada campo dado igual se valida.
- Permisos (`location_settings`: `view`, `update`): Superadmin y Admin, como `tax_rates`.
- **Cotización** (`quotes.location.ts`, `resolveQuotePlace`): el input trae `region` y `locality` (nunca `country`: lo fija el servidor desde la configuración, leída en la transacción de la petición con `QuotesRepository.findLocationSettings`). Activa: los niveles más allá de `depth` se descartan; una región o localidad fuera del dataset o una localidad sin región es `QUOTE_INVALID_LOCATION`; fuera de la cobertura, `QUOTE_LOCATION_NOT_COVERED`; una cotización que no es borrador sin los niveles configurados (o sin dirección con `ask_address`) es `QUOTE_LOCATION_INCOMPLETE`. Un lugar reenviado igual al guardado (mismo país) se conserva sin revalidar, así sobreviven los datos migrados. `address` solo se toma del input con la función activa y `ask_address`; si no, se conserva la guardada. Apagada, la cotización conserva su lugar y dirección guardados cualquiera sea el input.
- **Salida de borrador** (`isQuoteComplete`, usado por `assertReadyToSend` y por `isComplete` de lista, tablero y detalle): al menos una línea y `isLocationComplete` con la configuración vigente (apagada no exige lugar ni dirección).
- Lecturas de cotización y evento devuelven `country`, `region`, `locality` y `address`; el filtro de cotizaciones es `regions: string[]`. El evento copia los cuatro de la cotización al aprobarla (no tiene input de ubicación propio). El cliente no tiene ubicación, solo `address`.
- **PDF:** la ubicación del evento es `address, locality, nombre de la región` (`formatQuotePlace`, con `regionName`; el código si la región no está en el dataset).
- **Zonas y país:** `tenant_location_areas` siempre pertenece al país configurado (`update` reemplaza fila y zonas en una transacción y valida cada zona contra el país nuevo), por eso no guarda país. El filtro `regions` se combina con `quotes.country = país configurado`, porque los códigos de región se repiten entre países.
- **Precisión:** bajarla descarta los niveles más profundos en el siguiente guardado de cada cotización (`resolveQuotePlace`). Una cotización sin país (creada con la función apagada) cuenta como completa en el país configurado y el primer guardado lo fija.

### 14.9 Métodos de pago (`modules/paymentMethods`)

Spec: `docs/superpowers/specs/2026-12-04-metodos-de-pago-design.md`. Disponible para toda organización (no es add-on). Las cotizaciones y su PDF no llevan información de pago.

- **Tabla `payment_methods`** (RLS de aislamiento, migración `0019_payment_methods.sql`): `type` (`bank`, `wallet`, `cash`, `card`, `check`; no cambia después de crear), `name` único por organización sin distinguir mayúsculas, `details` (JSON), `notes`, `is_active`, `sort_order`. Se desactiva, no se elimina. Una organización nueva nace sin métodos.
- **Campos por tipo:** `PAYMENT_METHOD_FIELDS` y la unión discriminada de `@repo/schemas` (`paymentMethods.ts`) validan `details` y descartan claves ajenas al tipo; la base no valida su contenido.
- **Permisos:** recurso `payment_method` (`create`, `read`, `update`, `disable`, `enable`). `options` también lo puede llamar quien tiene `payment.create` o `payment.read`.
- **En los pagos** (migración `0020_event_payment_methods.sql`): registrar recibe `paymentMethodId`, resuelto dentro de la transacción (`PAYMENT_METHOD_NOT_FOUND`, `PAYMENT_METHOD_INACTIVE`). `quote_payments` copia `method_name` y `method_type`, así el historial no cambia al renombrar. `payment_method_id` es nulo en los pagos anteriores al catálogo; el listado los filtra por `methodTypes`, y combinado con `methodIds` basta con que coincida uno.

### 14.10 Datos del cliente (`modules/clients`, add-on `clientTaxData`)

Spec: `docs/superpowers/specs/2026-12-04-datos-cliente-design.md`.

- **Datos personales** (toda organización): `last_name`, `birth_date`, `gender`, `phone_type`. Solo `name` es obligatorio; en un cliente jurídico es la razón social y no admite apellido, fecha de nacimiento ni género.
- **Datos fiscales** (add-on `clientTaxData`): `client_type` (`natural`, `legal`), `document_type` (`national_id` o `passport` en natural; `tax_id` en jurídico) y `document_number` (texto libre). La base refuerza las combinaciones con `clients_legal_fields_check` y `clients_document_type_check` (migración `0021_client_data.sql`, que deja como naturales a los clientes anteriores).
- **El tipo de cliente no cambia** después de crear (`CLIENT_TYPE_IMMUTABLE`).
- **Reglas de escritura:** `assertClientWrite` (`clients.rules.ts`) las aplica al crear, al editar y al crear el cliente desde una cotización. Sin el add-on, escribir datos fiscales responde `FEATURE_NOT_ENABLED`; lo guardado se conserva y un cliente jurídico se sigue editando.
- **Con el add-on apagado** la búsqueda de clientes no considera el documento y el PDF de cotización no envía `client.document_number`.
- **Nombre completo:** `clients.full_name` es una columna generada (`name` más `last_name`). Toda consulta que muestre el nombre de un cliente usa `clients.fullName`; `name` queda para la ficha y los formularios.
- **Actualizar:** un campo omitido conserva su valor; vacío o `null` lo borra (`clearableValue`, `@repo/schemas`).

### 14.11 Pagos en la cotización (`modules/payments`)

Spec: `docs/superpowers/specs/2026-12-04-pagos-en-cotizacion-design.md`. Disponible para toda organización con cotizaciones; no requiere el módulo de eventos.

- **Tablas** `quote_payments` (`quote_id` obligatorio) y `quote_payment_attachments`; `deposit_paid` y `balance_paid` viven en `quotes` (migración `0022_quote_payments.sql`, que renombra las tablas de pagos de eventos).
- **Escrituras:** solo el módulo `payments` (`payments.register`, `remove`, `removeAttachment` y la ruta de comprobantes). Registrar y eliminar bloquean la fila de la cotización (`for update`), igual que `quotes.update`.
- **Reglas:** registrar exige cotización aprobada y no archivada (`PAYMENT_QUOTE_NOT_APPROVED`) y no superar `total − pagado` (`PAYMENT_EXCEEDS_BALANCE`). Una cotización con pagos no se archiva y no se puede editar a un total menor que lo pagado (`QUOTE_TOTAL_BELOW_PAID`).
- **Marcas de pagado:** `derivePaidFlags`; guardarlas no cambia `quotes.updated_at`, para no marcar el PDF como desactualizado.
- **Alcance:** `quotePaymentOwnerId` combina el alcance de `payment.<acción>` con `quote.read`; gana el más estricto.
- **Lecturas:** `payments.forQuote` y los detalles de cotización y evento (nulos sin `payment.read` o fuera del alcance). Si la cotización tiene evento, registrar y eliminar quedan en su historial.
- **Reaprobación:** al aprobar otra vez una cotización cancelada que ya tenía evento, ese evento se actualiza con los datos de la cotización; notas, historial y personal asignado se conservan.

### 14.12 Facturación (`modules/invoices`, módulo `invoicing`)

Spec: `docs/superpowers/specs/2026-12-06-facturacion-design.md`. La factura es un documento comercial de cobro por el total de una cotización aprobada, sin requisitos de autoridad fiscal; guarda una copia fija de lo que se cobró y a quién.

- **Tablas** `invoices` (índice único parcial: una sola factura no anulada por cotización; `type` reservado para notas de crédito), `invoice_lines` (copia de líneas y cargos, distinguidas por `kind`) y `document_sequences` (una fila por organización y tipo de documento: prefijo y siguiente número). `app_settings.invoice_settlement` guarda el cobro al facturar (`never`, `ask`, `always`; por defecto `ask`). Migración `0023_invoicing.sql`.
- **Número:** `PREFIJO-000001`, tomado con un `insert … on conflict do update` que bloquea la fila de la secuencia en la misma transacción que crea la factura: sin duplicados ni saltos, y un fallo devuelve el número. El número de una factura anulada no se reutiliza.
- **Estados:** se guardan `issued` y `voided`; `partial` y `paid` se derivan de los pagos de la cotización (`deriveInvoiceStatus`, anulada gana). Los pagos no apuntan a la factura.
- **Escrituras:** solo el módulo `invoices` (`create`, `void`, `createAndInvoice`, `updateSettings`). Emitir y cancelar bloquean la misma fila de la cotización (`for update`): una cotización con factura activa no se cancela (`QUOTE_HAS_ACTIVE_INVOICE`) y anular libera la cotización para emitir otra.
- **`createAndInvoice`:** en una sola transacción crea la cotización (no borrador), la pasa a enviada, la aprueba (con evento si el módulo está activo), emite la factura con el método como instrucciones de cobro y, según el ajuste, registra un pago por el total. `never` y `always` las decide el servidor (ignora `collect`); cobrar exige `payment.create`. Cualquier fallo revierte todo, número incluido.
- **Permisos:** recursos `invoice` (`create`, `read`, `void`, `regenerate_pdf`) e `invoice_settings` (`view`, `update`). `invoice` admite alcance «propio»: `invoiceOwnerId` combina el alcance de `invoice.<acción>` con `quote.read`, igual que los pagos.
- **Lecturas:** `invoices.list`, `getById` y `createOptions`; el detalle de la cotización devuelve su `activeInvoice` (nulo sin `invoice.read`).
- **Copia fija:** cliente, líneas, cargos, totales e instrucciones se copian al emitir; editar el cliente o los productos después no cambia la factura. El documento fiscal del cliente se copia solo con el add-on `clientTaxData`.
- **PDF** (spec `docs/superpowers/specs/2026-12-06-factura-pdf-design.md`, migración `0024_invoice_pdf.sql`): plantilla `invoice` de docgen, misma llamada que la cotización (`generateInvoicePdf`). `InvoicePdfGenerator` (`invoices.pdfGenerator.ts`) lee en una transacción corta, llama a docgen sin conexión abierta y guarda `pdf_url`/`pdf_key`/`pdf_generated_at` en otra; `buildInvoicePdfPayload` parte solo de la copia fija y reutiliza los helpers de `quotes.pdf.ts`. `generatePdf` (`invoice.read`) devuelve el PDF guardado si existe; `regeneratePdf` (`invoice.regenerate_pdf`) fuerza uno nuevo. Una factura anulada no genera ni expone su archivo (`INVOICE_PDF_NOT_ALLOWED`). Marca, nombre y «Notas de la factura» (`app_settings.invoice_notes`) son los vigentes al generar. El PDF no imprime estado, pagos ni saldo. Despliegue: docgen primero (sin `invoice` responde 400), luego el portal.
- **Firma:** cada organización sube la suya en la configuración de facturación (`POST` y `DELETE /api/uploads/invoices/signature`, `invoice_settings.update`; migración `0025_invoice_signature.sql`). Se guarda en `app_settings` (imagen, nombre y cargo), se convierte a PNG con las reglas del logo y cada subida usa una key nueva `tenant/{tenantId}/signature/{uuid}.png`. El PDF envía `signature` con la vigente al generar, y solo si hay imagen.

---

## 15. Consola de plataforma

Spec: `docs/superpowers/specs/2026-11-17-multitenant-fase4b-consola-design.md`. Runbook: `docs/superpowers/runbooks/multitenant-cutover.md`, sección 12. Front: `docs/frontend/architecture.md` §9.5. Es el único código de la API que cruza organizaciones: lo usan los administradores de plataforma para crear organizaciones, activar features y cambiar el tipo de catálogo sin pasar por los scripts (§13.6).

### 15.1 `platformProcedure`

`core/trpc/trpc.ts`: `authedProcedure` más un middleware que **relee de la base** `user.isPlatformAdmin` y `mustChangePassword` en **cada llamada**, con el cliente de plataforma. Nunca se confía en el flag de la sesión: una sesión en caché anterior a una revocación conservaría el acceso hasta expirar.

- Sin sesión: `UNAUTHORIZED` (lo da `authedProcedure`). Usuario inexistente o sin el flag: `FORBIDDEN` **genérico**, sin `AppError` ni mensaje, para no revelar que la consola existe.
- Con `mustChangePassword`: `FORBIDDEN` con `ErrorCodes.user.MUST_CHANGE_PASSWORD`.
- No exige organización activa ni abre transacción de petición: un administrador de plataforma entra aquí sin membresía. El contexto añade `ctx.platformDb` (el cliente que usan los módulos) y `ctx.platformUser` (`{ id, email, name }`, leídos de la base).
- `ctx.platformDatabase` (opcional en `Context`) sustituye al pool de plataforma y existe **solo para pruebas** y para `consoleCallerFor` (`src/test/trpcCaller.ts`). En producción no se define.

### 15.2 `platformDb()` y filtro explícito

Los procedures de la consola corren con `platformDb()` (`db/platform.ts`): rol `platform`, `BYPASSRLS`. El RLS **no** protege estas consultas, así que:

- Cada consulta de cada repository filtra a mano por la organización (`tenantId = organizationId`, o la lista de ids que corresponda). El id de organización del `input` se resuelve primero con `OrganizationsRepository.findById` (`NOT_FOUND` si no existe).
- Cada método de repository necesita su prueba de aislamiento: datos de dos organizaciones y aserción de que solo vuelven los de la pedida (§11.5).
- **Requisito de runtime:** el proceso de la API necesita `DATABASE_PLATFORM_URL` para atender la consola. El cliente se crea de forma perezosa (importar el módulo no la exige), pero sin la variable cada petición de consola falla cerrado con un 500; nunca cae a otro rol. Pool de 4 conexiones (`max: 4`), independiente de `DB_POOL_MAX`.
- El resto de módulos sigue sin importar `platformDb`.

### 15.3 Tabla `platform_audit_log`

`db/schema/platformAuditLog.ts`, migración `0017_platform_audit_log.sql`.

| Columna | Detalle |
| --- | --- |
| `id` | `uuid`, PK, `gen_random_uuid()` |
| `user_id` | `text` NOT NULL, FK a `user` sin cascada: borrar un usuario no borra su rastro |
| `action` | `organization.create` \| `organization.view` \| `feature.set` \| `feature.unset` \| `catalog.set` \| `branding.set` \| `branding.logo.set` \| `branding.logo.remove` (`PLATFORM_AUDIT_ACTIONS`) |
| `tenant_id` | `text` nullable, FK a `organization` sin cascada |
| `payload` | `jsonb` nullable |
| `created_at` | `timestamp`, `now()` |

Índices: `(tenant_id, created_at)`, `user_id` (la FK restrict revisa la tabla en cada borrado de usuario) y `created_at`.

- **RLS habilitado y forzado, sin política** (el `FORCE` se agrega a mano en la migración): el rol `app` no ve ni escribe nada; solo `platform`. Está en `PLATFORM_MANAGED_TABLES` (§13.2) y `mt:verify` la comprueba.
- **Qué se registra:**
  - **Toda escritura**, siempre. En `feature.set`, `feature.unset` y `catalog.set` la fila se escribe en **la misma transacción** que el cambio (`db.transaction` + `recordPlatformAudit(tx, …)`): o se confirman las dos o ninguna.
  - **`organization.create` se registra DESPUÉS de `createTenant`**, no dentro: `createTenant` provisiona la cuenta del administrador fuera de una transacción, así que no puede abarcarla. Si la escritura de auditoría falla, **la organización ya existe** y falta su fila de auditoría.
  - **`organization.view`**: una vez por sesión y organización (`recordOrganizationView`, `core/trpc/platformAudit.ts`), en una transacción propia para que sobreviva a un fallo posterior de la petición. El control es un `Map` en memoria (tope de 10 000 claves, se descarta la más antigua): un reinicio cuesta a lo sumo una fila extra por sesión, y un insert fallido se desaloja para reintentarse. Puede registrar de más, nunca omitir.
- **Qué no se registra:** listados, resúmenes e historial (lecturas masivas) y **el enlace de configuración inicial**: es una credencial y el `payload` de `organization.create` solo lleva `slug`, `name`, `adminEmail` y `catalogKind`.
- Es distinta de `platform_access_log` (§12.3), que registra la entrada de un administrador a una organización donde no es miembro.

### 15.4 Sub-routers

`modules/console/console.router.ts` cuelga bajo `console.*` en el `appRouter`; `console.module.ts` expone `consoleModule(ctx)` (recibe `{ platformDb }`). Cada sub-módulo sigue `resource → repository → service → router` (§2). Todos los procedures son `platformProcedure`.

| Router | Procedures | Notas |
| --- | --- | --- |
| `console.organizations` | `list`, `get`, `create` | `list` pagina y filtra por `catalogKind`; devuelve `activeFeatureCount` y `nextExpiry`. `get` registra `organization.view`. `create` usa `createTenant` y devuelve el enlace de configuración. |
| `console.features` | `list`, `set`, `unset` | `list` devuelve solo las features activables (`isToggleable`) con `enabled` y `active`. `set` y `unset` reutilizan `setFeature`/`unsetFeature` de `lib/features/admin.ts` (§13.6) dentro de la transacción de auditoría. |
| `console.catalog` | `setKind` | `setCatalogKind` (`lib/tenancy/profile.ts`) más auditoría en una transacción. |
| `console.branding` | `get`, `update` | Marca de la organización (§15.7). El logo va por Express. |
| `console.history` | `list` | Mezcla tres fuentes de una organización y devuelve las `limit` más recientes (por defecto 50, máximo 100). |
| `console.summary` | `global`, `organization` | Totales de la plataforma con las features por vencer, y recuentos de una organización. |

Los schemas Zod y los tipos de respuesta están en `packages/schemas/src/console.ts`.

- **`expiresOn` es el último día activo** (como `--expires` en §13.6): `parseExpiryDate` (`lib/features/expiry.ts`) lo convierte al inicio del día siguiente en UTC, que es el instante en que la feature deja de resolverse como activa. Lanza `InvalidExpiryDateError` si no es una fecha real `YYYY-MM-DD`. En `set`, un campo omitido conserva su valor y `null` lo borra.
- **Vencimiento (`@repo/guards`, `features/expiry.ts`):** `expiryStatus(expiresAt, now)` devuelve `permanent`, `active`, `expiringSoon` (quedan `EXPIRING_SOON_DAYS` = 30 días o menos) o `expired`. Es pura y la usan la API (resumen global) y la web.
- **Etiquetas del historial:** cada ítem trae `source` (`feature` | `access` | `audit`) y un `label` estable que la web traduce: `feature.<action>` (de `tenant_feature_events`: `enabled`, `disabled`, `updated`), `access.<type>` (de `platform_access_log`) o `audit.<action>` (de `platform_audit_log`). Orden: fecha descendente, luego fuente (`feature`, `access`, `audit`) y `id`.
- **`quotesByStage`** (`summary.organization`) usa **a propósito** las etiquetas globales de `quote_stages`, no el overlay por organización: la consola muestra el vocabulario de plataforma, igual para todas. Las etapas sin cotizaciones se omiten.
- **Caché de features:** tras el `COMMIT` de `set`/`unset` el service llama a `clearFeatureCache(org.id)` (§13.3); nunca antes, porque una lectura concurrente repoblaría la caché con el estado anterior.

### 15.5 Receta — Añadir un procedure a la consola

1. **Schema** en `packages/schemas/src/console.ts` (input con `consoleOrganizationIdSchema.extend(...)` si actúa sobre una organización) y tipo de respuesta; reexportado por `@repo/schemas`.
2. **Repository** en `modules/console/<sub>/` con el `platformDb` recibido y **filtro explícito por organización en cada consulta** (§15.2).
3. **Service:** resolver la organización con `OrganizationsRepository.findById` antes de tocar nada. Si escribe, abrir `this.db.transaction` y llamar `recordPlatformAudit(tx, …)` dentro; si la escritura cambia features, `clearFeatureCache(org.id)` después del `COMMIT`. Reutilizar `lib/features/*` o `lib/tenancy/*` en vez de duplicar reglas.
4. **Acción nueva:** añadirla a `PLATFORM_AUDIT_ACTIONS` (`db/schema/platformAuditLog.ts`). La columna es `text`, así que no requiere migración, pero el tipo sí cambia; si se muestra en el historial, añadir su traducción `audit.<action>` en `locales/{es,en}/console.json`. El `payload` nunca lleva credenciales ni enlaces.
5. **Router:** `platformProcedure.input(...)` y `consoleModule(ctx).<sub>.<método>(...)`, pasando `ctx.platformUser.id` como actor. Registrar el sub-router en `console.router.ts` y su servicio en `console.module.ts`.
6. **Pruebas** en `modules/console/test/` con `consoleCallerFor(user, { database })`: caso feliz, `FORBIDDEN` para quien no es administrador de plataforma, `NOT_FOUND` para una organización inexistente, aislamiento entre dos organizaciones y, si escribe, la fila de auditoría (y que un cambio rechazado no deja fila).
7. **Web:** hook en `features/console/hooks/` e invalidación con `useInvalidateConsole` (docs/frontend/architecture.md §9.5).

### 15.6 Pruebas de integración

- Las suites `*.int.test.ts` necesitan una base **dedicada y local** en `TEST_DATABASE_URL`: el setup global la **vacía y recrea**, así que nunca debe apuntar a una base con datos que importen (el harness rechaza URLs no locales).
- Correr un archivo: `pnpm --filter api exec vitest run --config vitest.int.config.ts <archivo>`. `pnpm test:int -- <archivo>` **ignora el filtro** y corre toda la suite.
- Los procedures de consola se llaman con `consoleCallerFor(user, { database, sessionId })` (`src/test/trpcCaller.ts`): contexto sin organización activa y con `platformDatabase` apuntando a la base de prueba. El flag de la sesión que arma ese helper es irrelevante, porque `platformProcedure` lo relee de la base: para probar un usuario sin permisos hay que quitar el flag en la base, no en el helper.

### 15.7 Marca por organización (`tenant_branding`)

Specs: `docs/superpowers/specs/2026-12-03-marca-por-org-design.md` y `2026-12-07-perfil-organizacion-design.md`.

- Tabla aislada por organización (`tenantIsolationPolicy`, migración `0027_tenant_branding_isolation.sql`): la escribe la propia organización y la consola. Sin fila, o con una columna nula, rige el valor por defecto del servicio de PDF; `getBranding`/`saveBranding` viven en `lib/tenancy/branding.ts`.
- **Desde la organización:** módulo `organizationProfile` (`get`, `update`) y `POST`/`DELETE /api/uploads/organization/logo` con `guardTenantSession`, ambos bajo el permiso `organization_profile` (solo el rol dueño de fábrica, sin módulo). No registra auditoría de plataforma.
- **Logo:** `POST` y `DELETE /api/uploads/branding/:organizationId/logo`, detrás de `guardPlatformSession` (mismos chequeos que `platformProcedure`, para rutas multipart). Se convierte a PNG (lado máximo 800) y se rechaza si el resultado supera 2 MB, el tope del servicio de PDF. Cada subida usa una key nueva `tenant/{tenantId}/brand/{uuid}.png` porque ese servicio cachea por URL; la anterior se borra después del commit. La subida y el reemplazo son comunes a las dos rutas (`lib/tenancy/brandingLogo.ts`).
- **PDF de cotización:** plantilla `quote`. `QuotePdfContextRepository` lee marca, nombre, moneda y contacto del cliente dentro de la transacción de tenant; solo viajan los valores configurados (sin ningún dato de pie no se envía `footer`). Los textos que escribe la API (`quotes.pdfLabels.ts`) siguen el idioma de la marca (`es` por defecto), y `issue_date` es la fecha de creación en la zona horaria del negocio. La llamada tiene un timeout de 30 s.
- **Despliegue:** primero el servicio de PDF, con el host público de R2 de cada ambiente en su `ASSET_HOSTS` (sin él rechaza cualquier logo); después la API y la web.
