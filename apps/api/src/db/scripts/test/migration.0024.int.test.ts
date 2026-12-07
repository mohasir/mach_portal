import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDb } from '../../../test/db';
import { MIGRATIONS_FOLDER, runMigrate } from '../migrate';

const serverUrl = process.env['TEST_DATABASE_URL'];
if (!serverUrl) throw new Error('TEST_DATABASE_URL is required for integration tests');

const TAG = '0024_invoice_pdf';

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

function addMigration(tag: string, dir: string) {
  const source = JSON.parse(readFileSync(join(MIGRATIONS_FOLDER, 'meta/_journal.json'), 'utf8'));
  const target = JSON.parse(readFileSync(join(dir, 'meta/_journal.json'), 'utf8'));
  target.entries.push((source.entries as { tag: string }[]).find((e) => e.tag === tag));
  writeFileSync(join(dir, 'meta/_journal.json'), JSON.stringify(target));
  copyFileSync(join(MIGRATIONS_FOLDER, `${tag}.sql`), join(dir, `${tag}.sql`));
}

const columnsOf = async (table: string) => {
  const rows = (await testDb.execute(sql`
    select column_name, is_nullable from information_schema.columns
    where table_name = ${table}`)) as unknown as { column_name: string; is_nullable: string }[];
  return new Map(rows.map((r) => [r.column_name, r.is_nullable]));
};

describe('0024 invoice pdf', () => {
  it('adds the pdf columns to invoices, all nullable', async () => {
    const columns = await columnsOf('invoices');
    for (const name of ['pdf_url', 'pdf_key', 'pdf_generated_at'])
      expect(columns.get(name), name).toBe('YES');
  });

  it('adds the invoice notes to the app settings, nullable', async () => {
    expect((await columnsOf('app_settings')).get('invoice_notes')).toBe('YES');
  });
});

describe('0024 on a database with invoice roles', () => {
  const name = `mt_invoice_pdf_test_${randomBytes(6).toString('hex')}`;
  let admin: postgres.Sql;
  let db: postgres.Sql;
  let dir: string;

  beforeAll(async () => {
    admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE ${name}`);
    dir = mkdtempSync(join(tmpdir(), 'mt-mig-0024-'));
    migrationsBefore(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
    db = postgres(withDatabase(name), { max: 1, onnotice: () => {} });
    await db`INSERT INTO organization (id, name, slug, created_at)
             VALUES ('org_a', 'org_a', 'org-a', now())`;
    await db`INSERT INTO role (id, tenant_id, name) VALUES
      ('role_admin', 'org_a', 'Admin'), ('role_own', 'org_a', 'Own'), ('role_op', 'org_a', 'Operator')`;
    await db`INSERT INTO role_permission (role_id, tenant_id, resource, action, scope) VALUES
      ('role_admin', 'org_a', 'invoice', 'read', 'all'),
      ('role_admin', 'org_a', 'invoice', 'void', 'all'),
      ('role_own', 'org_a', 'invoice', 'read', 'own'),
      ('role_own', 'org_a', 'invoice', 'void', 'own'),
      ('role_op', 'org_a', 'invoice', 'read', 'own')`;
    addMigration(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
  });

  afterAll(async () => {
    await db?.end();
    await admin?.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const regenerate = async (roleId: string) => {
    const rows = await db<{ scope: string }[]>`
      SELECT scope FROM role_permission
      WHERE role_id = ${roleId} AND resource = 'invoice' AND action = 'regenerate_pdf'`;
    return rows.map((r) => r.scope);
  };

  it('lets the roles that void invoices regenerate their pdf, and no one else', async () => {
    expect(await regenerate('role_admin')).toEqual(['all']);
    expect(await regenerate('role_op')).toEqual([]);
  });

  it('keeps the scope the role voids with', async () => {
    expect(await regenerate('role_own')).toEqual(['own']);
  });

  it('bumps the version only of the role that gained the permission', async () => {
    const rows = await db<{ id: string; version: number }[]>`SELECT id, version FROM role`;
    const versions = Object.fromEntries(rows.map((r) => [r.id, r.version]));
    expect(versions['role_admin']).toBe(versions['role_op']! + 1);
  });
});
