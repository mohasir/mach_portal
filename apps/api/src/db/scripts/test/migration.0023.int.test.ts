import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER, runMigrate } from '../migrate';

const serverUrl = process.env['TEST_DATABASE_URL'];
if (!serverUrl) throw new Error('TEST_DATABASE_URL is required for integration tests');

const TAG = '0023_invoicing';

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

describe('0023 on a database with quotes and roles', () => {
  const name = `mt_invoicing_test_${randomBytes(6).toString('hex')}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;
  let dir: string;
  let quoteId: string;

  beforeAll(async () => {
    admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE ${name}`);
    dir = mkdtempSync(join(tmpdir(), 'mt-mig-0023-'));
    migrationsBefore(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
    sql = postgres(withDatabase(name), { max: 1, onnotice: () => {} });

    await sql`INSERT INTO organization (id, name, slug, created_at)
              VALUES ('org_a', 'org_a', 'org-a', now())`;
    await sql`INSERT INTO app_settings (tenant_id) VALUES ('org_a')`;
    await sql`INSERT INTO quote_stages (id, label, color, sort_order) VALUES (1, 'Pending', 'x', 1)
              ON CONFLICT DO NOTHING`;
    const [client] = await sql<{ id: string }[]>`
      INSERT INTO clients (tenant_id, name) VALUES ('org_a', 'Laura') RETURNING id`;
    const [quote] = await sql<{ id: string }[]>`
      INSERT INTO quotes (tenant_id, seq, number, client_id)
      VALUES ('org_a', 1, 'Q-1', ${client!.id}) RETURNING id`;
    quoteId = quote!.id;

    await sql`INSERT INTO role (id, tenant_id, name) VALUES
      ('role_op', 'org_a', 'Operator'), ('role_admin', 'org_a', 'Admin'),
      ('role_viewer', 'org_a', 'Viewer')`;
    await sql`INSERT INTO role_permission (role_id, tenant_id, resource, action, scope) VALUES
      ('role_op', 'org_a', 'quote', 'create', 'all'),
      ('role_op', 'org_a', 'quote', 'read', 'own'),
      ('role_admin', 'org_a', 'quote', 'create', 'all'),
      ('role_admin', 'org_a', 'quote', 'read', 'all'),
      ('role_admin', 'org_a', 'tax_rates', 'update', 'all'),
      ('role_viewer', 'org_a', 'quote', 'read', 'all')`;
    addMigration(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const grants = async (roleId: string, resourcePrefix = 'invoice') => {
    const rows = await sql<{ r: string }[]>`
      SELECT resource || '.' || action || ':' || scope AS r FROM role_permission
      WHERE role_id = ${roleId} AND resource LIKE ${`${resourcePrefix}%`} ORDER BY 1`;
    return rows.map((x) => x.r);
  };

  it('defaults the settlement setting of existing organizations to ask', async () => {
    const [row] = await sql`SELECT invoice_settlement FROM app_settings`;
    expect(row).toEqual({ invoice_settlement: 'ask' });
  });

  it('gives invoices to roles that create quotes, keeping the scope they read quotes with', async () => {
    expect(await grants('role_op')).toEqual(['invoice.create:own', 'invoice.read:own']);
    expect(await grants('role_viewer')).toEqual([]);
  });

  it('gives voiding and the settings to the roles that edit tax rates', async () => {
    expect(await grants('role_admin')).toEqual([
      'invoice.create:all',
      'invoice.read:all',
      'invoice.void:all',
      'invoice_settings.update:all',
      'invoice_settings.view:all',
    ]);
  });

  it('enables and forces row level security on the new tables', async () => {
    const rows = await sql<{ relname: string; on: boolean; forced: boolean }[]>`
      SELECT relname, relrowsecurity AS on, relforcerowsecurity AS forced FROM pg_class
      WHERE relname IN ('invoices', 'invoice_lines', 'document_sequences') ORDER BY relname`;
    expect([...rows]).toEqual([
      { relname: 'document_sequences', on: true, forced: true },
      { relname: 'invoice_lines', on: true, forced: true },
      { relname: 'invoices', on: true, forced: true },
    ]);
  });

  it('allows one active invoice per quote and a new one after voiding', async () => {
    const insert = (seq: number, status = 'issued') => sql`
      INSERT INTO invoices (tenant_id, quote_id, seq, number, status, client_name)
      VALUES ('org_a', ${quoteId}, ${seq}, ${`INV-${seq}`}, ${status}, 'Laura')`;
    await insert(1);
    await expect(insert(2)).rejects.toThrow(/invoices_active_quote_uidx/);
    await sql`UPDATE invoices SET status = 'voided' WHERE seq = 1`;
    await insert(3);
    await insert(4, 'voided');
    const [row] = await sql`SELECT count(*)::int AS n FROM invoices WHERE status = 'issued'`;
    expect(row).toEqual({ n: 1 });
  });
});
