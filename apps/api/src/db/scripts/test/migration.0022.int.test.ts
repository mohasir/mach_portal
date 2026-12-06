import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER, runMigrate } from '../migrate';

const serverUrl = process.env['TEST_DATABASE_URL'];
if (!serverUrl) throw new Error('TEST_DATABASE_URL is required for integration tests');

const TAG = '0022_quote_payments';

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

describe('0022 on a database with event payments', () => {
  const name = `mt_quote_payments_test_${randomBytes(6).toString('hex')}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;
  let dir: string;
  let quoteId: string;
  let paymentId: string;

  beforeAll(async () => {
    admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE ${name}`);
    dir = mkdtempSync(join(tmpdir(), 'mt-mig-0022-'));
    migrationsBefore(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
    sql = postgres(withDatabase(name), { max: 1, onnotice: () => {} });

    await sql`INSERT INTO organization (id, name, slug, created_at)
              VALUES ('org_a', 'org_a', 'org-a', now())`;
    await sql`INSERT INTO quote_stages (id, label, color, sort_order) VALUES (1, 'Pending', 'x', 1)
              ON CONFLICT DO NOTHING`;
    const [client] = await sql<{ id: string }[]>`
      INSERT INTO clients (tenant_id, name) VALUES ('org_a', 'Laura') RETURNING id`;
    const [quote] = await sql<{ id: string }[]>`
      INSERT INTO quotes (tenant_id, seq, number, client_id)
      VALUES ('org_a', 1, 'Q-1', ${client!.id}) RETURNING id`;
    quoteId = quote!.id;
    const [event] = await sql<{ id: string }[]>`
      INSERT INTO events (tenant_id, quote_id, client_id, total_amount, deposit_paid)
      VALUES ('org_a', ${quoteId}, ${client!.id}, 1000, true) RETURNING id`;
    const [payment] = await sql<{ id: string }[]>`
      INSERT INTO event_payments (tenant_id, event_id, method_name, method_type, amount, paid_at)
      VALUES ('org_a', ${event!.id}, 'Zelle', 'wallet', 300, '2026-01-02') RETURNING id`;
    paymentId = payment!.id;
    await sql`
      INSERT INTO event_payment_attachments (tenant_id, payment_id, key, url, file_name, mime_type, size)
      VALUES ('org_a', ${paymentId}, 'k', 'u', 'a.pdf', 'application/pdf', 1)`;
    addMigration(TAG, dir);
    await runMigrate(withDatabase(name), { migrationsFolder: dir });
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin?.end();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('moves each payment to the quote of its event, untouched otherwise', async () => {
    const rows =
      await sql`SELECT id, quote_id, method_name, method_type, amount FROM quote_payments`;
    expect([...rows]).toEqual([
      {
        id: paymentId,
        quote_id: quoteId,
        method_name: 'Zelle',
        method_type: 'wallet',
        amount: 300,
      },
    ]);
  });

  it('keeps the attachments', async () => {
    const rows = await sql`SELECT payment_id, file_name FROM quote_payment_attachments`;
    expect([...rows]).toEqual([{ payment_id: paymentId, file_name: 'a.pdf' }]);
  });

  it('copies the paid flags to the quote and drops them from the event', async () => {
    const [row] = await sql`SELECT deposit_paid, balance_paid FROM quotes`;
    expect(row).toEqual({ deposit_paid: true, balance_paid: false });
    const columns = await sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'events' AND column_name IN ('deposit_paid', 'balance_paid')`;
    expect(columns).toHaveLength(0);
  });

  it('leaves nothing named after events', async () => {
    const names = await sql<{ name: string }[]>`
      SELECT conname AS name FROM pg_constraint WHERE conname LIKE 'event_payment%'
      UNION SELECT indexname FROM pg_indexes WHERE indexname LIKE 'event_payment%'
      UNION SELECT policyname FROM pg_policies WHERE policyname LIKE 'event_payment%'`;
    expect([...names]).toEqual([]);
  });
});
