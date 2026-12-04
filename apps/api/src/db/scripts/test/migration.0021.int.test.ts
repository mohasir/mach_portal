import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER, runMigrate } from '../migrate';

const serverUrl = process.env['TEST_DATABASE_URL'];
if (!serverUrl) throw new Error('TEST_DATABASE_URL is required for integration tests');

const TAG = '0021_client_data';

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

describe('0021 on a database with clients', () => {
  const name = `mt_client_data_test_${randomBytes(6).toString('hex')}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;
  let dir: string;

  beforeAll(async () => {
    admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE ${name}`);
    dir = mkdtempSync(join(tmpdir(), 'mt-mig-0021-'));
    migrationsBefore(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
    sql = postgres(withDatabase(name), { max: 1, onnotice: () => {} });

    await sql`INSERT INTO organization (id, name, slug, created_at)
              VALUES ('org_a', 'org_a', 'org-a', now())`;
    await sql`INSERT INTO clients (tenant_id, name) VALUES ('org_a', 'Laura Jiménez')`;
    addMigration(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('leaves existing clients as natural, named as before', async () => {
    const [row] = await sql`SELECT client_type, full_name, last_name FROM clients`;
    expect(row).toEqual({ client_type: 'natural', full_name: 'Laura Jiménez', last_name: null });
  });

  it('joins name and last name', async () => {
    const [row] = await sql`
      INSERT INTO clients (tenant_id, name, last_name) VALUES ('org_a', 'Ana', 'Pérez')
      RETURNING full_name`;
    expect(row).toEqual({ full_name: 'Ana Pérez' });
  });

  it.each(['last_name', 'birth_date', 'gender'])('keeps %s off a legal client', async (column) => {
    const value = { last_name: 'x', birth_date: '1990-01-01', gender: 'other' }[column]!;
    await expect(
      sql.unsafe(
        `INSERT INTO clients (tenant_id, name, client_type, ${column})
         VALUES ('org_a', 'Sol', 'legal', '${value}')`,
      ),
    ).rejects.toThrow('clients_legal_fields_check');
  });

  it.each([
    ['legal', 'passport'],
    ['natural', 'tax_id'],
  ])('rejects a %s client with a %s', async (type, document) => {
    await expect(
      sql.unsafe(
        `INSERT INTO clients (tenant_id, name, client_type, document_type)
         VALUES ('org_a', 'Sol', '${type}', '${document}')`,
      ),
    ).rejects.toThrow('clients_document_type_check');
  });
});
