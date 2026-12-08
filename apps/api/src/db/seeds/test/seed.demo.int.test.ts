import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, is, sql } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { FEATURE_KEYS, isToggleable } from '@repo/guards';
import { QUOTE_STAGE } from '@repo/schemas';
import * as schema from '../../schema';
import {
  account,
  clients,
  member,
  organization,
  products,
  quotes,
  role,
  tenantProfile,
  user,
} from '../../schema';
import { PLATFORM_MANAGED_TABLES } from '../../rls/policy';
import { TENANT_EXEMPT_TABLES } from '../../schema/tenantColumn';
import { createTestTenant, createTestUser, resetDb, testDb } from '../../../test/db';
import { testPlatformDatabaseUrl } from '../../../test/roles';
import { db, type Database } from '../../index';
import {
  DEMO_PLATFORM_ADMIN_EMAIL,
  DEMO_SHARED_USER_EMAIL,
  seedDemoIntoTenant,
  seedDemoLocal,
} from '../demo';
import { auth } from '../../../lib/auth';
import { runSeed } from '../run';
import { ensureMembership } from '../users';

const allTables = (Object.values(schema).filter((v) => is(v, PgTable)) as unknown as PgTable[]).map(
  (t) => getTableConfig(t).name,
);
// The audit log only fills when roles are edited, which the seed never does; product images need
// their files in object storage, so the seed leaves every product with the placeholder. Branding is
// left unset so documents use the PDF service defaults.
const UNSEEDED_TABLES = ['role_audit_log', 'product_images', 'tenant_branding'];
// Feature tables hold platform-managed state, not tenant business data, so these checks skip them.
const tenantTables = allTables.filter(
  (name) =>
    !TENANT_EXEMPT_TABLES.includes(name) &&
    !UNSEEDED_TABLES.includes(name) &&
    !PLATFORM_MANAGED_TABLES.includes(name),
);

async function rowsByTenant(table: string) {
  const rows = await testDb.execute<{ tenant_id: string | null; n: string }>(
    sql`select tenant_id, count(*) as n from ${sql.identifier(table)} group by tenant_id`,
  );
  return new Map(rows.map((r) => [r.tenant_id, Number(r.n)]));
}

async function countAll(table: string) {
  const rows = await testDb.execute<{ n: string }>(
    sql`select count(*) as n from ${sql.identifier(table)}`,
  );
  return Number(rows[0]!.n);
}

async function tenantIdOf(slug: string) {
  const [org] = await testDb.select().from(organization).where(eq(organization.slug, slug));
  return org!.id;
}

// Seeded through the platform role, as `db:seed` does, so every check below also covers RLS.
describe('db:seed --demo=local', () => {
  let norte: string;
  let sur: string;
  let platformClient: ReturnType<typeof postgres>;
  let platformDb: Database;

  beforeAll(async () => {
    platformClient = postgres(testPlatformDatabaseUrl(), { max: 4 });
    platformDb = drizzle(platformClient, { schema }) as unknown as Database;
    await resetDb();
    const globalPool = (
      ['select', 'insert', 'update', 'delete', 'execute', 'transaction'] as const
    ).map((method) => vi.spyOn(db, method));
    await seedDemoLocal(platformDb);
    for (const spy of globalPool) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    norte = await tenantIdOf('demo-norte');
    sur = await tenantIdOf('demo-sur');
  }, 120_000);

  afterAll(async () => {
    await platformClient?.end();
  });

  it('creates the two demo tenants', async () => {
    const orgs = await testDb.select().from(organization).orderBy(organization.slug);
    expect(orgs.map((o) => [o.slug, o.name])).toEqual([
      ['demo-norte', 'Demo Norte'],
      ['demo-sur', 'Demo Sur'],
    ]);
  });

  it('registers every seeded payment against a method of its own tenant', async () => {
    const orphans = await testDb.execute(sql`
      SELECT p.id FROM quote_payments p
      LEFT JOIN payment_methods m ON m.id = p.payment_method_id AND m.tenant_id = p.tenant_id
      WHERE m.id IS NULL`);
    expect(orphans).toHaveLength(0);
  });

  it('seeds payments only on approved quotes, within their total and matching their flags', async () => {
    const wrong = await testDb.execute(sql`
      SELECT q.number, q.stage_id, q.total, q.deposit_amount, q.deposit_paid, q.balance_paid,
             coalesce(sum(p.amount), 0)::int AS paid
      FROM quotes q LEFT JOIN quote_payments p ON p.quote_id = q.id
      GROUP BY q.id
      HAVING (count(p.id) > 0 AND q.stage_id <> ${QUOTE_STAGE.CONFIRMED})
        OR coalesce(sum(p.amount), 0) > q.total
        OR q.deposit_paid <> (coalesce(sum(p.amount), 0) > 0
                              AND coalesce(sum(p.amount), 0) >= q.deposit_amount)
        OR q.balance_paid <> (coalesce(sum(p.amount), 0) > 0
                              AND coalesce(sum(p.amount), 0) >= q.total)`);
    expect([...wrong]).toEqual([]);
    expect(await countAll('quote_payments')).toBeGreaterThan(0);
  });

  it('seeds invoices through real emission: one live per approved quote, consecutive numbers, all four states', async () => {
    const rows = await testDb.execute<{
      tenant_id: string;
      number: string;
      seq: number;
      status: string;
      total: number;
      quote_total: number;
      stage_id: number;
      paid: number;
    }>(sql`
      SELECT i.tenant_id, i.number, i.seq, i.status, i.total, q.total AS quote_total,
             q.stage_id, coalesce(sum(p.amount), 0)::int AS paid
      FROM invoices i
      JOIN quotes q ON q.id = i.quote_id
      LEFT JOIN quote_payments p ON p.quote_id = q.id
      GROUP BY i.id, q.id
      ORDER BY i.tenant_id, i.seq`);
    expect(rows.length).toBeGreaterThan(0);
    for (const tenant of [norte, sur]) {
      const own = rows.filter((r) => r.tenant_id === tenant);
      expect(own.map((r) => r.seq), tenant).toEqual(own.map((_, i) => i + 1));
      expect(own.map((r) => r.number)[0], tenant).toBe('INV-000001');
      const shown = new Set(
        own.map((r) =>
          r.status === 'voided'
            ? 'voided'
            : r.paid === 0
              ? 'issued'
              : r.paid >= r.total
                ? 'paid'
                : 'partial',
        ),
      );
      expect([...shown].sort(), tenant).toEqual(['issued', 'paid', 'partial', 'voided']);
    }
    for (const row of rows) {
      expect(row.stage_id).toBe(QUOTE_STAGE.CONFIRMED);
      expect(row.total).toBe(row.quote_total);
    }
    const duplicated = await testDb.execute(sql`
      SELECT quote_id FROM invoices WHERE status <> 'voided' GROUP BY quote_id HAVING count(*) > 1`);
    expect([...duplicated]).toEqual([]);
    const sequences = await testDb.execute<{ tenant_id: string; next_value: number }>(
      sql`SELECT tenant_id, next_value FROM document_sequences`,
    );
    for (const sequence of sequences) {
      const count = rows.filter((r) => r.tenant_id === sequence.tenant_id).length;
      expect(sequence.next_value).toBe(count + 1);
    }
  });

  it('every tenant-scoped table has rows for both tenants and none for anyone else', async () => {
    expect(tenantTables.length).toBeGreaterThan(20);
    for (const table of tenantTables) {
      const byTenant = await rowsByTenant(table);
      expect(byTenant.get(norte) ?? 0, `${table} norte`).toBeGreaterThan(0);
      expect(byTenant.get(sur) ?? 0, `${table} sur`).toBeGreaterThan(0);
      expect([...byTenant.keys()].sort(), table).toEqual([norte, sur].sort());
    }
  });

  it('child rows carry the tenant of their parent', async () => {
    const pairs: [string, string, string][] = [
      ['product_price_tiers', 'products', 'product_id'],
      ['option_groups', 'products', 'product_id'],
      ['options', 'option_groups', 'option_group_id'],
      ['quotes', 'clients', 'client_id'],
      ['quote_lines', 'quotes', 'quote_id'],
      ['quote_lines', 'products', 'product_id'],
      ['quote_line_options', 'quote_lines', 'quote_line_id'],
      ['quote_line_options', 'options', 'option_id'],
      ['quote_stage_history', 'quotes', 'quote_id'],
      ['quote_assignment_history', 'quotes', 'quote_id'],
      ['quote_charges', 'quotes', 'quote_id'],
      ['quote_charges', 'charge_types', 'charge_type_id'],
      ['events', 'quotes', 'quote_id'],
      ['event_staff', 'events', 'event_id'],
      ['event_staff', 'staff', 'staff_id'],
      ['quote_payments', 'quotes', 'quote_id'],
      ['quote_payment_attachments', 'quote_payments', 'payment_id'],
      ['event_history', 'events', 'event_id'],
      ['event_reschedules', 'events', 'event_id'],
      ['event_reschedules', 'reschedule_reasons', 'reason_id'],
      ['notification_reads', 'notifications', 'notification_id'],
    ];
    for (const [child, parent, fk] of pairs) {
      const rows = await testDb.execute<{ n: string }>(sql`
        select count(*) as n from ${sql.identifier(child)} c
        join ${sql.identifier(parent)} p on p.id = c.${sql.identifier(fk)}
        where p.tenant_id <> c.tenant_id
      `);
      expect(Number(rows[0]!.n), `${child}.${fk}`).toBe(0);
    }
  });

  it('the two tenants are recognizably different', async () => {
    const namesOf = async (tenantId: string) => ({
      clients: (
        await testDb.select({ v: clients.name }).from(clients).where(eq(clients.tenantId, tenantId))
      ).map((r) => r.v),
      products: (
        await testDb
          .select({ v: products.name })
          .from(products)
          .where(eq(products.tenantId, tenantId))
      ).map((r) => r.v),
      totals: (
        await testDb.select({ v: quotes.total }).from(quotes).where(eq(quotes.tenantId, tenantId))
      ).map((r) => r.v),
    });
    const n = await namesOf(norte);
    const s = await namesOf(sur);
    expect(n.clients.filter((c) => s.clients.includes(c))).toEqual([]);
    expect(n.products.filter((p) => s.products.includes(p))).toEqual([]);
    expect(n.totals.filter((t) => t > 0).filter((t) => s.totals.includes(t))).toEqual([]);
  });

  it('quotes cover every stage in both tenants', async () => {
    for (const tenantId of [norte, sur]) {
      const rows = await testDb
        .selectDistinct({ stageId: quotes.stageId })
        .from(quotes)
        .where(eq(quotes.tenantId, tenantId));
      expect(rows.map((r) => r.stageId).sort()).toEqual(Object.values(QUOTE_STAGE).sort());
    }
  });

  it('each tenant has members of every role, all able to sign in with a password', async () => {
    for (const tenantId of [norte, sur]) {
      const rows = await testDb
        .selectDistinct({ role: member.role })
        .from(member)
        .where(eq(member.organizationId, tenantId));
      expect(rows.map((r) => r.role).sort()).toEqual(['admin', 'operator', 'superadmin']);
    }
    const withoutCredential = await testDb.execute<{ n: string }>(sql`
      select count(*) as n from ${user} u
      where not exists (select 1 from ${account} a where a.user_id = u.id and a.provider_id = 'credential' and a.password is not null)
    `);
    expect(Number(withoutCredential[0]!.n)).toBe(0);
  });

  it('seeds the base roles and their permissions for each demo tenant', async () => {
    for (const tenantId of [norte, sur]) {
      const roles = await testDb.select().from(role).where(eq(role.tenantId, tenantId));
      expect(roles).toHaveLength(3);
      expect(roles.filter((r) => r.isOwner)).toHaveLength(1);
      expect((await rowsByTenant('role_permission')).get(tenantId) ?? 0).toBeGreaterThan(0);
    }
  });

  it('every member holds the role of its key inside its own tenant', async () => {
    const rows = await testDb.execute<{ key: string; role_name: string; same: boolean }>(sql`
      select m.role as key, r.name as role_name, (r.tenant_id = m.organization_id) as same
      from member m left join role r on r.id = m.role_id
    `);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.same).toBe(true);
      expect(r.role_name.toLowerCase()).toBe(r.key);
    }
  });

  it('activates every toggleable feature for each demo tenant, permanent and unpriced', async () => {
    const expected = FEATURE_KEYS.filter(isToggleable).sort();
    for (const tenant of [norte, sur]) {
      const rows = await testDb.execute<{
        feature_key: string;
        enabled: boolean;
        expires_at: Date | null;
        price_cents: number | null;
      }>(sql`
        SELECT feature_key, enabled, expires_at, price_cents FROM tenant_features
        WHERE tenant_id = ${tenant} ORDER BY feature_key`);
      expect(rows.map((r) => r.feature_key)).toEqual(expected);
      expect(rows.every((r) => r.enabled && r.expires_at === null && r.price_cents === null)).toBe(
        true,
      );
      const events = await testDb.execute<{ action: string; actor: string }>(sql`
        SELECT action, actor FROM tenant_feature_events WHERE tenant_id = ${tenant}`);
      expect(events).toHaveLength(expected.length);
      expect(events.every((e) => e.action === 'enabled' && e.actor === 'seed')).toBe(true);
    }
  });

  it('seeds legal clients and natural clients with a document in each demo tenant', async () => {
    for (const tenant of [norte, sur]) {
      const rows = await testDb.select().from(clients).where(eq(clients.tenantId, tenant));
      const legal = rows.filter((c) => c.clientType === 'legal');
      expect(legal.length).toBeGreaterThan(0);
      expect(legal.every((c) => c.documentType === 'tax_id' && c.documentNumber)).toBe(true);
      expect(rows.some((c) => c.clientType === 'natural' && c.lastName && c.documentNumber)).toBe(
        true,
      );
    }
  });

  it('assigns the catalog kind and a unit and category to every product of each demo tenant', async () => {
    const kinds = await testDb.select().from(tenantProfile);
    expect(Object.fromEntries(kinds.map((k) => [k.tenantId, k.catalogKind]))).toEqual({
      [norte]: 'products',
      [sur]: 'services',
    });
    for (const tenantId of [norte, sur]) {
      const rows = await testDb
        .select({ uomId: products.uomId, categoryId: products.categoryId })
        .from(products)
        .where(eq(products.tenantId, tenantId));
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.uomId && r.categoryId)).toBe(true);
    }
  });

  it('the platform admin has the flag and no membership', async () => {
    const [platform] = await testDb
      .select()
      .from(user)
      .where(eq(user.email, DEMO_PLATFORM_ADMIN_EMAIL));
    expect(platform).toMatchObject({ isPlatformAdmin: true });
    expect(await testDb.select().from(member).where(eq(member.userId, platform!.id))).toEqual([]);
    const others = await testDb.select().from(user).where(eq(user.isPlatformAdmin, true));
    expect(others.map((u) => u.email)).toEqual([DEMO_PLATFORM_ADMIN_EMAIL]);
  });

  it('the shared user is a member of both tenants, with a role of each', async () => {
    const [shared] = await testDb.select().from(user).where(eq(user.email, DEMO_SHARED_USER_EMAIL));
    const rows = await testDb
      .select({ org: member.organizationId, role: member.role })
      .from(member)
      .where(eq(member.userId, shared!.id));
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.org).sort()).toEqual([norte, sur].sort());
    const roleIds = await testDb
      .select({ org: member.organizationId, roleId: member.roleId })
      .from(member)
      .where(eq(member.userId, shared!.id));
    expect(new Set(roleIds.map((r) => r.roleId)).size).toBe(2);
    const norteRole = roleIds.find((r) => r.org === norte)!.roleId!;
    const [r] = await testDb.select().from(role).where(eq(role.id, norteRole));
    expect(r).toMatchObject({ tenantId: norte, name: 'Operator' });
  });

  it('re-running the seed is idempotent', { timeout: 120_000 }, async () => {
    const before = await Promise.all(allTables.map(countAll));
    await seedDemoLocal(platformDb);
    const after = await Promise.all(allTables.map(countAll));
    expect(Object.fromEntries(allTables.map((t, i) => [t, after[i]]))).toEqual(
      Object.fromEntries(allTables.map((t, i) => [t, before[i]])),
    );
  });
});

describe('db:seed --demo=prod', () => {
  const adminEmail = 'owner@platform.test';
  const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;
  const findAdmin = async () =>
    (await testDb.select().from(user).where(eq(user.email, adminEmail)))[0];
  const seedProd = (email = adminEmail) => runSeed({ demo: 'prod', adminEmail: email });

  beforeEach(async () => {
    await resetDb();
  });

  it('leaves an empty database with the quote stages and one platform admin, and no tenant', async () => {
    const result = await seedProd(' Owner@Platform.test ');

    expect(await countAll('quote_stages')).toBe(4);
    expect(await countAll('user')).toBe(1);
    expect(await findAdmin()).toMatchObject({ isPlatformAdmin: true, mustChangePassword: true });
    for (const table of ['organization', 'member', 'products', 'event_types', 'app_settings']) {
      expect(await countAll(table), table).toBe(0);
    }
    expect(result?.setupUrl).toMatch(/\/set-password\?token=\w+&reason=create$/);
  });

  it('prints a setup link that lets the admin choose a password and sign in', async () => {
    const result = await seedProd();
    await auth.api.resetPassword({
      body: { token: tokenOf(result!.setupUrl!), newPassword: 'Chosen-pass-123' },
    });

    const signedIn = await auth.api.signInEmail({
      body: { email: adminEmail, password: 'Chosen-pass-123' },
    });
    expect(signedIn.user.email).toBe(adminEmail);
    expect(await findAdmin()).toMatchObject({ mustChangePassword: false });
  });

  it('issues a fresh link on a re-run while the password is still pending', async () => {
    const first = await seedProd();
    const second = await seedProd();

    expect(await countAll('user')).toBe(1);
    expect(await countAll('quote_stages')).toBe(4);
    expect(tokenOf(second!.setupUrl!)).not.toBe(tokenOf(first!.setupUrl!));
    await expect(
      auth.api.resetPassword({
        body: { token: tokenOf(first!.setupUrl!), newPassword: 'Chosen-pass-123' },
      }),
    ).rejects.toThrow();
  });

  it('marks an existing account without tenants as platform admin, issuing no link', async () => {
    const existing = await createTestUser({ email: adminEmail, role: 'superadmin' });

    const result = await seedProd();

    expect(result?.setupUrl).toBeNull();
    expect(await findAdmin()).toMatchObject({ id: existing.id, isPlatformAdmin: true });
  });

  it('refuses to promote a member of a tenant, writing nothing', async () => {
    const tenant = await createTestTenant('acme');
    const existing = await createTestUser({ email: adminEmail, role: 'admin' });
    await ensureMembership(existing.id, tenant.id, 'admin');

    await expect(seedProd()).rejects.toThrow(/member/);

    expect(await findAdmin()).toMatchObject({ isPlatformAdmin: false });
    expect(await countAll('quote_stages')).toBe(0);
  });

  it('requires a valid admin email and takes no tenant', async () => {
    await expect(runSeed({ demo: 'prod' })).rejects.toThrow(/--admin-email/);
    await expect(seedProd('not-an-email')).rejects.toThrow(/--admin-email/);
    await expect(runSeed({ demo: 'prod', adminEmail, tenant: 'acme' })).rejects.toThrow(/--tenant/);
    expect(await countAll('quote_stages')).toBe(0);
    expect(await countAll('user')).toBe(0);
  });
});

describe('db:seed --demo=local --tenant', () => {
  it('seeds the full demo into an existing tenant only', { timeout: 120_000 }, async () => {
    await resetDb();
    const tenant = await createTestTenant('acme');
    await expect(seedDemoIntoTenant('nope')).rejects.toThrow(/nope/);
    await seedDemoIntoTenant('acme');

    for (const table of tenantTables) {
      expect([...(await rowsByTenant(table)).keys()], table).toEqual([tenant.id]);
    }
    const [admin] = await testDb.select().from(user).where(eq(user.email, 'admin@acme.demo'));
    const rows = await testDb.select().from(member).where(eq(member.userId, admin!.id));
    expect(rows).toEqual([expect.objectContaining({ organizationId: tenant.id, role: 'admin' })]);
    expect(rows[0]!.roleId).not.toBeNull();
    expect(await countAll('organization')).toBe(1);
    const features = await testDb.execute<{ tenant_id: string }>(
      sql`SELECT tenant_id FROM tenant_features`,
    );
    expect(features).toHaveLength(FEATURE_KEYS.filter(isToggleable).length);
    expect(features.every((f) => f.tenant_id === tenant.id)).toBe(true);
  });
});
