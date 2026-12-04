import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER, runMigrate } from '../migrate';

const serverUrl = process.env['TEST_DATABASE_URL'];
if (!serverUrl) throw new Error('TEST_DATABASE_URL is required for integration tests');

const TAG = '0020_event_payment_methods';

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

describe('0020 on a database with payments of the fixed methods', () => {
  const name = `mt_event_payments_test_${randomBytes(6).toString('hex')}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;
  let dir: string;

  beforeAll(async () => {
    admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE ${name}`);
    dir = mkdtempSync(join(tmpdir(), 'mt-mig-0020-'));
    migrationsBefore(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
    sql = postgres(withDatabase(name), { max: 1, onnotice: () => {} });

    await sql`INSERT INTO organization (id, name, slug, created_at)
              VALUES ('org_a', 'org_a', 'org-a', now())`;
    await sql`INSERT INTO quote_stages (id, label, color, sort_order) VALUES (1, 'Pending', 'x', 1)
              ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO clients (tenant_id, name) VALUES ('org_a', 'Client')`;
    await sql`INSERT INTO quotes (tenant_id, seq, number, client_id)
              SELECT 'org_a', 1, 'A-1', id FROM clients`;
    await sql`INSERT INTO events (tenant_id, quote_id, client_id, total_amount, payment_method)
              SELECT tenant_id, id, client_id, 1500, 'cash' FROM quotes`;
    await sql`INSERT INTO event_payments (tenant_id, event_id, method, amount, paid_at)
              SELECT e.tenant_id, e.id, v.method::payment_method, v.amount, '2030-01-01'
              FROM events e CROSS JOIN (VALUES
                ('zelle', 100), ('cash', 200), ('card', 300), ('check', 400), ('transfer', 500)
              ) AS v(method, amount)`;
    addMigration(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('keeps every payment with the name and type of its old method', async () => {
    const rows = await sql`
      SELECT amount, method_name, method_type, payment_method_id FROM event_payments
      ORDER BY amount`;
    expect(
      rows.map((r) => [r['amount'], r['method_name'], r['method_type'], r['payment_method_id']]),
    ).toEqual([
      [100, 'Zelle', 'wallet', null],
      [200, 'Efectivo', 'cash', null],
      [300, 'Tarjeta', 'card', null],
      [400, 'Cheque', 'check', null],
      [500, 'Transferencia', 'bank', null],
    ]);
  });

  it('creates no catalog entries', async () => {
    expect(await sql`SELECT id FROM payment_methods`).toHaveLength(0);
  });

  it('drops the old columns and the enum', async () => {
    const columns = await sql`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (table_name, column_name) IN (('event_payments', 'method'), ('events', 'payment_method'))`;
    expect(columns).toEqual([]);
    expect(await sql`SELECT typname FROM pg_type WHERE typname = 'payment_method'`).toEqual([]);
  });
});
