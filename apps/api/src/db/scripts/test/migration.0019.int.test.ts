import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER, runMigrate } from '../migrate';

const serverUrl = process.env['TEST_DATABASE_URL'];
if (!serverUrl) throw new Error('TEST_DATABASE_URL is required for integration tests');

const TAG = '0019_payment_methods';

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

describe('0019 on a database with organizations in use', () => {
  const name = `mt_payment_methods_test_${randomBytes(6).toString('hex')}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;
  let dir: string;

  beforeAll(async () => {
    admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE ${name}`);
    dir = mkdtempSync(join(tmpdir(), 'mt-mig-0019-'));
    migrationsBefore(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
    sql = postgres(withDatabase(name), { max: 1, onnotice: () => {} });

    await sql`INSERT INTO organization (id, name, slug, created_at)
              VALUES ('org_a', 'org_a', 'org-a', now())`;
    await sql`INSERT INTO role (id, tenant_id, name, is_owner) VALUES
              ('r_owner', 'org_a', 'Superadmin', true), ('r_admin', 'org_a', 'Admin', false),
              ('r_quoter', 'org_a', 'Quoter', false), ('r_cashier', 'org_a', 'Cashier', false),
              ('r_none', 'org_a', 'Clients', false)`;
    await sql`INSERT INTO role_permission (role_id, tenant_id, resource, action, scope) VALUES
              ('r_admin', 'org_a', 'tax_rates', 'update', 'all'),
              ('r_admin', 'org_a', 'quote', 'create', 'all'),
              ('r_quoter', 'org_a', 'quote', 'create', 'own'),
              ('r_cashier', 'org_a', 'payment', 'create', 'all'),
              ('r_none', 'org_a', 'client', 'read', 'all')`;
    addMigration(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('grants payment methods to the roles that edit tax rates, quote or register payments', async () => {
    const rows = await sql`
      SELECT p.role_id, p.action, p.scope, r.version FROM role_permission p
      JOIN role r ON r.id = p.role_id
      WHERE p.resource = 'payment_method' ORDER BY p.role_id, p.action`;
    expect(rows.map((r) => [r['role_id'], r['action'], r['scope'], r['version']])).toEqual([
      ['r_admin', 'create', 'all', 2],
      ['r_admin', 'disable', 'all', 2],
      ['r_admin', 'read', 'all', 2],
      ['r_admin', 'update', 'all', 2],
      ['r_cashier', 'read', 'all', 2],
      ['r_quoter', 'read', 'all', 2],
    ]);
    const untouched = await sql`SELECT id, version FROM role WHERE id IN ('r_owner', 'r_none')
                                ORDER BY id`;
    expect(untouched).toEqual([
      { id: 'r_none', version: 1 },
      { id: 'r_owner', version: 1 },
    ]);
  });

  it('starts with an empty catalog', async () => {
    expect(await sql`SELECT id FROM payment_methods`).toHaveLength(0);
  });

  it('forces row level security on the new table', async () => {
    const rows = await sql`
      SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname = 'payment_methods'`;
    expect(rows).toEqual([
      { relname: 'payment_methods', relrowsecurity: true, relforcerowsecurity: true },
    ]);
  });
});
