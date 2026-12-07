import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER, runMigrate } from '../migrate';

const serverUrl = process.env['TEST_DATABASE_URL'];
if (!serverUrl) throw new Error('TEST_DATABASE_URL is required for integration tests');

const TAG = '0026_catalog_soft_delete';

const withDatabase = (name: string) => {
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  return url.toString();
};

// A copy of the migrations folder that stops right before the given tag.
function migrationsBefore(tag: string, dir: string) {
  mkdirSync(join(dir, 'meta'));
  const journal = JSON.parse(readFileSync(join(MIGRATIONS_FOLDER, 'meta/_journal.json'), 'utf8'));
  const index = (journal.entries as { tag: string }[]).findIndex((e) => e.tag === tag);
  expect(index).toBeGreaterThan(0);
  journal.entries = journal.entries.slice(0, index);
  writeFileSync(join(dir, 'meta/_journal.json'), JSON.stringify(journal));
  for (const { tag: t } of journal.entries as { tag: string }[])
    copyFileSync(join(MIGRATIONS_FOLDER, `${t}.sql`), join(dir, `${t}.sql`));
}

// Adds the given tag to that copy, so later migrations (which grant more to the same roles) stay out.
function addMigration(tag: string, dir: string) {
  const source = JSON.parse(readFileSync(join(MIGRATIONS_FOLDER, 'meta/_journal.json'), 'utf8'));
  const target = JSON.parse(readFileSync(join(dir, 'meta/_journal.json'), 'utf8'));
  target.entries.push((source.entries as { tag: string }[]).find((e) => e.tag === tag));
  writeFileSync(join(dir, 'meta/_journal.json'), JSON.stringify(target));
  copyFileSync(join(MIGRATIONS_FOLDER, `${tag}.sql`), join(dir, `${tag}.sql`));
}

describe('0026 on a database with products', () => {
  const name = `mt_soft_delete_test_${randomBytes(6).toString('hex')}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;
  let dir: string;
  let unitId: string;

  const insertProduct = (productName: string, sku: string | null) => sql`
    INSERT INTO products (tenant_id, name, sku, uom_id, tax_rate)
    VALUES ('org_a', ${productName}, ${sku}, ${unitId}, 0)`;

  beforeAll(async () => {
    admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE ${name}`);
    dir = mkdtempSync(join(tmpdir(), 'mt-mig-0026-'));
    migrationsBefore(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
    sql = postgres(withDatabase(name), { max: 1, onnotice: () => {} });

    await sql`INSERT INTO organization (id, name, slug, created_at)
              VALUES ('org_a', 'org_a', 'org-a', now())`;
    const [unit] = await sql<{ id: string }[]>`
      INSERT INTO units_of_measure (tenant_id, code, name, plural_name, dimension, factor)
      VALUES ('org_a', 'u', 'unit', 'units', 'quantity', 1) RETURNING id`;
    unitId = unit!.id;
    await insertProduct('A', 'x-1');
    addMigration(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('adds a nullable deleted_at to the three catalog tables', async () => {
    const rows = await sql`
      SELECT table_name, is_nullable FROM information_schema.columns
      WHERE column_name = 'deleted_at'
        AND table_name IN ('products', 'option_groups', 'options')
      ORDER BY table_name`;
    expect([...rows]).toEqual([
      { table_name: 'option_groups', is_nullable: 'YES' },
      { table_name: 'options', is_nullable: 'YES' },
      { table_name: 'products', is_nullable: 'YES' },
    ]);
  });

  it('lets a deleted product free its name and SKU', async () => {
    await sql`UPDATE products SET deleted_at = now() WHERE name = 'A'`;
    await insertProduct('A', 'X-1');
  });

  it('still rejects duplicates among live products', async () => {
    await expect(insertProduct('A', null)).rejects.toThrow(/products_tenant_name_unique/);
    await expect(insertProduct('B', 'x-1')).rejects.toThrow(/products_tenant_sku_uidx/);
  });
});
