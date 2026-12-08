import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestTenant, resetDb } from '../../../test/db';
import { testAppDatabaseUrl, testPlatformDatabaseUrl } from '../../../test/roles';

const RLS_VIOLATION = /new row violates row-level security policy/;

let app: postgres.Sql;
let platform: postgres.Sql;
let tenantA: string;
let tenantB: string;

beforeAll(() => {
  app = postgres(testAppDatabaseUrl(), { max: 1, onnotice: () => {} });
  platform = postgres(testPlatformDatabaseUrl(), { max: 1, onnotice: () => {} });
});

afterAll(async () => {
  await app?.end();
  await platform?.end();
  await resetDb();
});

beforeEach(async () => {
  await resetDb();
  tenantA = (await createTestTenant('branding-a', undefined, { features: [] })).id;
  tenantB = (await createTestTenant('branding-b', undefined, { features: [] })).id;
  await platform`INSERT INTO tenant_branding (tenant_id, title) VALUES (${tenantA}, 'A')`;
  await platform`INSERT INTO tenant_branding (tenant_id, title) VALUES (${tenantB}, 'B')`;
});

const asApp = <T>(tenantId: string | null, fn: (tx: postgres.TransactionSql) => Promise<T>) =>
  app.begin(async (tx) => {
    if (tenantId) await tx`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  }) as Promise<T>;

const titleOf = async (tenantId: string) =>
  (
    await platform<{ title: string }[]>`
      SELECT title FROM tenant_branding WHERE tenant_id = ${tenantId}`
  ).map((r) => r.title);

describe('tenant_branding row level security', () => {
  it('lets the app role read only the row of its tenant', async () => {
    const seen = await asApp(
      tenantA,
      (tx) => tx`SELECT tenant_id, title FROM tenant_branding`,
    );
    expect(seen).toEqual([{ tenant_id: tenantA, title: 'A' }]);
  });

  it('shows the app role no row without a tenant', async () => {
    expect(await asApp(null, (tx) => tx`SELECT 1 FROM tenant_branding`)).toHaveLength(0);
  });

  it('does not show the row of another organization', async () => {
    const seen = await asApp(
      tenantA,
      (tx) => tx`SELECT 1 FROM tenant_branding WHERE tenant_id = ${tenantB}`,
    );
    expect(seen).toHaveLength(0);
  });

  it('lets the app role write the row of its own organization', async () => {
    await platform`DELETE FROM tenant_branding WHERE tenant_id = ${tenantA}`;
    await asApp(
      tenantA,
      (tx) => tx`INSERT INTO tenant_branding (tenant_id, title) VALUES (${tenantA}, 'New')`,
    );
    await asApp(
      tenantA,
      (tx) => tx`UPDATE tenant_branding SET title = 'Own' WHERE tenant_id = ${tenantA}`,
    );
    expect(await titleOf(tenantA)).toEqual(['Own']);
  });

  it('keeps the app role from writing the row of another organization', async () => {
    const affected = await asApp(tenantA, async (tx) => {
      const updated = await tx`
        UPDATE tenant_branding SET title = 'X' WHERE tenant_id = ${tenantB}`;
      const deleted = await tx`DELETE FROM tenant_branding WHERE tenant_id = ${tenantB}`;
      return [updated.count, deleted.count];
    });
    expect(affected).toEqual([0, 0]);
    expect(await titleOf(tenantB)).toEqual(['B']);

    await platform`DELETE FROM tenant_branding WHERE tenant_id = ${tenantB}`;
    await expect(
      asApp(tenantA, (tx) => tx`INSERT INTO tenant_branding (tenant_id) VALUES (${tenantB})`),
    ).rejects.toThrow(RLS_VIOLATION);
  });

  it('lets the platform role read and write the row of every tenant', async () => {
    const seen = await platform<{ tenant_id: string }[]>`
      SELECT tenant_id FROM tenant_branding ORDER BY tenant_id`;
    expect(seen.map((r) => r.tenant_id)).toEqual([tenantA, tenantB].sort());

    await platform`UPDATE tenant_branding SET title = 'X' WHERE tenant_id = ${tenantA}`;
    expect(await titleOf(tenantA)).toEqual(['X']);
    await platform`DELETE FROM tenant_branding WHERE tenant_id = ${tenantB}`;
    expect(await titleOf(tenantB)).toEqual([]);
  });
});
