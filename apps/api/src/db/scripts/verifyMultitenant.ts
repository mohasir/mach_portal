import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { FEATURES, isFeatureKey, resolveFeatures } from '@repo/guards';
import { requireDatabaseUrl } from '../databaseUrls';
import { rlsBypassReasons } from '../rls/roleGuard';
import { PLATFORM_MANAGED_TABLES, tenantPolicyName, tenantReadPolicyName } from '../rls/policy';

const HELP = `Usage: pnpm --filter api mt:verify [--pre [--platform-admin-emails=<a@x,b@y>]] [--help]

Checks a database before and after the multi-tenant migration (0001). It connects with
DATABASE_PLATFORM_URL (the "platform" role, which bypasses Row Level Security so it sees every
organization) and only runs SELECT statements. When DATABASE_APP_URL is set, it also checks the
role the API connects with.

  --pre   Legacy (pre-migration) mode: prints the row count of every table and the total, the
          user role distribution, the email of every superadmin and the accounts 0001 will make
          platform admins. Fails when a member (or, before 0001, a user) has a role that is not one
          of superadmin|admin|operator|member (the roles migration refuses it), when the constraints 0001 replaces are missing, when data would
          collide with the new per-tenant uniques, or when a role looks like a misspelled
          superadmin (e.g. 'SuperAdmin'), which the migration would not promote. Warns when
          app_settings has no row, and lists organizations with no 'superadmin' member (they
          get no owner from the roles migration). Run it right before db:migrate and keep the output.
  --platform-admin-emails=<list>
          With --pre: the same comma-separated list that will be passed to db:migrate as
          --set mt.platform_admin_emails=<list>. Only those accounts are promoted (fails when
          one does not exist); without it 0001 promotes every superadmin.
  (none)  Post-migration mode: prints the same counts and exits 1 listing every problem:
          - business rows with a NULL/empty tenant_id or one that is not an organization;
          - users without a membership (platform admins excepted) while organizations exist;
          - child rows whose tenant differs from their parent's tenant;
          - duplicates against the per-tenant uniques;
          - organizations without an app_settings row;
          - members without role_id or whose role belongs to another organization;
          - organizations without an owner role that has at least one member;
          - users whose is_platform_admin is NULL;
          - sessions without an active organization while organizations exist (platform
            admins excepted). Meant for the moment right after the migration: later on, users
            with several memberships legitimately have sessions without one;
          - its own connection does not bypass Row Level Security (it would miss rows);
          - a table with tenant_id whose RLS is not enabled or not forced, that lacks its
            <table>_tenant_isolation policy (FOR ALL, USING and WITH CHECK comparing tenant_id
            with app.tenant_id) or that has another permissive policy;
          - tenant_features, tenant_profile, tenant_branding, tenant_feature_events or
            platform_audit_log whose RLS is not enabled or not forced, tenant_features,
            tenant_profile or tenant_branding with any policy other
            than <table>_tenant_read (FOR SELECT, USING comparing tenant_id with app.tenant_id),
            or tenant_feature_events or platform_audit_log with any policy;
          - tenant_features rows whose feature_key is a core feature or not in the catalog;
          - organizations with events active (enabled and not expired) without quotes active;
          - the DATABASE_APP_URL role is a superuser, has BYPASSRLS or CREATEROLE, or is a member
            of a role that bypasses RLS.
  --help  Shows this message.

Exit code: 0 when no problem was found, 1 otherwise.`;

// Every table that carries tenant_id after 0002 and is isolated by a FOR ALL policy (the
// platform-managed feature tables have their own check).
export const TENANT_TABLES = [
  'app_settings',
  'charge_types',
  'clients',
  'event_history',
  'quote_payment_attachments',
  'quote_payments',
  'invoices',
  'invoice_lines',
  'document_sequences',
  'event_reschedules',
  'event_staff',
  'event_types',
  'events',
  'notification_reads',
  'notifications',
  'option_groups',
  'options',
  'payment_methods',
  'product_categories',
  'product_images',
  'product_price_tiers',
  'products',
  'quote_assignment_history',
  'quote_charges',
  'quote_line_options',
  'quote_lines',
  'quote_stage_history',
  'quote_stage_settings',
  'quotes',
  'reschedule_reasons',
  'role',
  'role_audit_log',
  'role_permission',
  'staff',
  'templates',
  'tenant_location',
  'tenant_location_areas',
  'units_of_measure',
  'user_preferences',
] as const;

// [child table, child column, parent table]: the child's tenant must equal the parent's.
const PARENT_LINKS: [string, string, string][] = [
  ['product_price_tiers', 'product_id', 'products'],
  ['product_images', 'product_id', 'products'],
  ['products', 'uom_id', 'units_of_measure'],
  ['products', 'category_id', 'product_categories'],
  ['option_groups', 'product_id', 'products'],
  ['options', 'option_group_id', 'option_groups'],
  ['quotes', 'client_id', 'clients'],
  ['quotes', 'event_type_id', 'event_types'],
  ['quote_lines', 'quote_id', 'quotes'],
  ['quote_lines', 'product_id', 'products'],
  ['quote_lines', 'uom_id', 'units_of_measure'],
  ['quote_line_options', 'quote_line_id', 'quote_lines'],
  ['quote_line_options', 'option_id', 'options'],
  ['quote_line_options', 'option_group_id', 'option_groups'],
  ['quote_stage_history', 'quote_id', 'quotes'],
  ['quote_assignment_history', 'quote_id', 'quotes'],
  ['quote_charges', 'quote_id', 'quotes'],
  ['quote_charges', 'charge_type_id', 'charge_types'],
  ['events', 'quote_id', 'quotes'],
  ['events', 'client_id', 'clients'],
  ['events', 'event_type_id', 'event_types'],
  ['event_staff', 'event_id', 'events'],
  ['event_staff', 'staff_id', 'staff'],
  ['quote_payments', 'quote_id', 'quotes'],
  ['quote_payments', 'payment_method_id', 'payment_methods'],
  ['quote_payment_attachments', 'payment_id', 'quote_payments'],
  ['invoices', 'quote_id', 'quotes'],
  ['invoice_lines', 'invoice_id', 'invoices'],
  ['event_history', 'event_id', 'events'],
  ['event_reschedules', 'event_id', 'events'],
  ['event_reschedules', 'reason_id', 'reschedule_reasons'],
  ['notification_reads', 'notification_id', 'notifications'],
];

// Business keys that 0001 makes unique per tenant (the legacy schema had them globally).
const TENANT_UNIQUES: [string, string[]][] = [
  ['products', ['name']],
  ['event_types', ['name']],
  ['reschedule_reasons', ['name']],
  ['quotes', ['seq']],
  ['quotes', ['number']],
  ['templates', ['type', 'locale']],
  ['user_preferences', ['user_id']],
  ['app_settings', []],
];

// Constraints of the 0000 schema that 0001 drops by name; a missing one aborts the migration.
const LEGACY_CONSTRAINTS: [string, string][] = [
  ['products', 'products_name_unique'],
  ['event_types', 'event_types_name_unique'],
  ['reschedule_reasons', 'reschedule_reasons_name_unique'],
  ['quotes', 'quotes_seq_unique'],
  ['quotes', 'quotes_number_unique'],
  ['templates', 'templates_type_locale_unique'],
  ['app_settings', 'app_settings_pkey'],
  ['state_settings', 'state_settings_pkey'],
  ['user_preferences', 'user_preferences_pkey'],
];

// Same normalization as migration 0001: case-insensitive, spaces dropped, empty entries ignored.
export function parsePlatformAdminEmails(value: string | undefined): string[] {
  return (value ?? '')
    .toLowerCase()
    .replace(/\s/g, '')
    .split(',')
    .filter((e) => e !== '');
}

export type VerifyReport = { counts: Record<string, number>; problems: string[]; notes: string[] };

// The roles migration maps member.role to a base role by these keys and refuses anything else.
const BASE_ROLE_KEYS = ['superadmin', 'admin', 'operator', 'member'];
const unknownRoleProblem = (who: string, role: string) =>
  `${who}: role "${role}" is not one of ${BASE_ROLE_KEYS.join('|')}; the roles migration would refuse it`;

const q = (name: string) => `"${name.replaceAll('"', '""')}"`;

// pg_policies prints expressions with casts and parentheses that the schema source does not have.
const normalizeExpression = (expr: string | null) =>
  (expr ?? '').replaceAll('::text', '').replace(/[\s()]/g, '');
const SAME_TENANT = normalizeExpression(`tenant_id = current_setting('app.tenant_id', true)`);

type PolicyRow = {
  tablename: string;
  policyname: string;
  permissive: string;
  cmd: string;
  qual: string | null;
  with_check: string | null;
};

async function checkRowLevelSecurity(sql: postgres.Sql, tables: string[], problems: string[]) {
  const classes = await sql<{ relname: string; enabled: boolean; forced: boolean }[]>`
    SELECT relname, relrowsecurity AS enabled, relforcerowsecurity AS forced FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relname IN ${sql(tables)}`;
  const policies = await sql<PolicyRow[]>`
    SELECT tablename, policyname, permissive, cmd, qual, with_check FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ${sql(tables)}`;

  for (const table of tables) {
    const cls = classes.find((c) => c.relname === table);
    if (!cls) continue;
    if (!cls.enabled) problems.push(`${table}: row level security is not enabled`);
    if (!cls.forced) problems.push(`${table}: row level security is not forced`);

    const name = tenantPolicyName(table);
    const own = policies.filter((p) => p.tablename === table);
    const isolation = own.find((p) => p.policyname === name);
    if (!isolation) {
      problems.push(`${table}: missing policy ${name}`);
    } else if (
      isolation.permissive !== 'PERMISSIVE' ||
      isolation.cmd !== 'ALL' ||
      normalizeExpression(isolation.qual) !== SAME_TENANT ||
      normalizeExpression(isolation.with_check) !== SAME_TENANT
    ) {
      problems.push(
        `${table}: policy ${name} does not restrict rows to app.tenant_id (USING and WITH CHECK)`,
      );
    }
    // Permissive policies are OR-ed together, so any other one can open rows of other tenants.
    for (const other of own) {
      if (other.policyname !== name && other.permissive === 'PERMISSIVE') {
        problems.push(
          `${table}: permissive policy ${other.policyname} widens the tenant isolation`,
        );
      }
    }
  }
}

// The app role must read its own rows of the readable platform tables and write no platform
// table, so any extra policy (even a restrictive one, which still needs a permissive one to grant)
// is a deviation.
const READABLE_PLATFORM_TABLES = ['tenant_features', 'tenant_profile', 'tenant_branding'];

async function checkPlatformManagedTables(
  sql: postgres.Sql,
  tables: readonly string[],
  problems: string[],
) {
  if (tables.length === 0) return;
  const classes = await sql<{ relname: string; enabled: boolean; forced: boolean }[]>`
    SELECT relname, relrowsecurity AS enabled, relforcerowsecurity AS forced FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relname IN ${sql([...tables])}`;
  const policies = await sql<PolicyRow[]>`
    SELECT tablename, policyname, permissive, cmd, qual, with_check FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ${sql([...tables])} ORDER BY policyname`;
  const describe = (rows: PolicyRow[]) => rows.map((p) => `${p.policyname} (${p.cmd})`).join(', ');

  for (const table of [...tables].sort()) {
    const cls = classes.find((c) => c.relname === table);
    if (!cls) continue;
    if (!cls.enabled) problems.push(`${table}: row level security is not enabled`);
    if (!cls.forced) problems.push(`${table}: row level security is not forced`);

    const own = policies.filter((p) => p.tablename === table);
    if (READABLE_PLATFORM_TABLES.includes(table)) {
      const name = tenantReadPolicyName(table);
      const read = own[0];
      if (own.length !== 1 || read?.policyname !== name || read.cmd !== 'SELECT') {
        problems.push(
          `${table}: expected exactly the SELECT policy ${name}, found ${describe(own) || 'none'}`,
        );
      } else if (
        read.permissive !== 'PERMISSIVE' ||
        normalizeExpression(read.qual) !== SAME_TENANT
      ) {
        problems.push(`${table}: policy ${name} does not restrict rows to app.tenant_id`);
      }
    } else if (own.length > 0) {
      problems.push(`${table}: expected no policy, found ${describe(own)}`);
    }
  }
}

// Rows are only ever written through the admin service, which enforces these rules; this catches
// manual edits and catalog changes that left stored rows behind.
async function checkFeatureData(sql: postgres.Sql, problems: string[]) {
  const rows = await sql<
    {
      tenant_id: string;
      slug: string;
      feature_key: string;
      enabled: boolean;
      expires_at: Date | null;
    }[]
  >`
    SELECT f.tenant_id, o.slug, f.feature_key, f.enabled, f.expires_at
    FROM tenant_features f JOIN organization o ON o.id = f.tenant_id
    ORDER BY o.slug, f.feature_key`;

  const invalid = rows.filter(
    (r) => !isFeatureKey(r.feature_key) || FEATURES[r.feature_key].kind === 'core',
  );
  if (invalid.length > 0) {
    const keys = [...new Set(invalid.map((r) => r.feature_key))].sort();
    const core = keys.filter((k) => isFeatureKey(k));
    const detail = [
      ...(core.length > 0 ? [`core: ${core.join(', ')}`] : []),
      ...keys.filter((k) => !isFeatureKey(k)),
    ];
    problems.push(
      `tenant_features: ${invalid.length} row(s) with a core or unknown feature_key (${detail.join(', ')})`,
    );
  }

  const now = new Date();
  const byTenant = new Map<string, { slug: string; rows: (typeof rows)[number][] }>();
  for (const r of rows) {
    const entry = byTenant.get(r.tenant_id) ?? { slug: r.slug, rows: [] };
    entry.rows.push(r);
    byTenant.set(r.tenant_id, entry);
  }
  const orphans: string[] = [];
  for (const { slug, rows: own } of byTenant.values()) {
    const active = resolveFeatures(
      own.map((r) => ({ featureKey: r.feature_key, enabled: r.enabled, expiresAt: r.expires_at })),
      now,
    );
    // Resolving drops events when quotes is off, so look at the stored row instead.
    const eventsLive = own.some(
      (r) =>
        r.feature_key === 'events' &&
        r.enabled &&
        (r.expires_at === null || r.expires_at.getTime() > now.getTime()),
    );
    if (eventsLive && !active.has('quotes')) orphans.push(slug);
  }
  if (orphans.length > 0) {
    problems.push(
      `tenant_features: ${orphans.length} organization(s) with events active without quotes (${orphans.sort().join(', ')})`,
    );
  }
}

async function checkApiRole(appUrl: string, problems: string[]) {
  const sql = postgres(appUrl, { max: 1, onnotice: () => {} });
  try {
    const { rolname, reasons } = await rlsBypassReasons(sql);
    if (reasons.length > 0) {
      problems.push(
        `API role "${rolname}" ${reasons.join(' and ')}: Row Level Security would not isolate organizations`,
      );
    }
  } finally {
    await sql.end();
  }
}

export async function verifyMultitenant(
  url: string,
  options: { pre?: boolean; platformAdminEmails?: string; appUrl?: string } = {},
): Promise<VerifyReport> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  const problems: string[] = [];
  const notes: string[] = [];
  try {
    const tableRows = await sql<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`;
    const tables = new Set(tableRows.map((r) => r.table_name));

    const counts: Record<string, number> = {};
    for (const table of tables) {
      const [row] = await sql.unsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM ${q(table)}`);
      counts[table] = row!.n;
    }

    const columnRows = await sql<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`;
    const hasColumn = (table: string, column: string) =>
      columnRows.some((r) => r.table_name === table && r.column_name === column);

    const count = async (query: string) => {
      const [row] = await sql.unsafe<{ n: number }[]>(query);
      return row!.n;
    };

    const checkDuplicates = async () => {
      for (const [table, keys] of TENANT_UNIQUES) {
        if (!tables.has(table)) continue;
        const cols = [...(hasColumn(table, 'tenant_id') ? ['tenant_id'] : []), ...keys];
        if (cols.length === 0) {
          if (counts[table]! > 1)
            problems.push(`${table}: ${counts[table]} rows for a single tenant`);
          continue;
        }
        const list = cols.map(q).join(', ');
        // Deleted rows are outside the unique index. The column is absent before the migration.
        const live = hasColumn(table, 'deleted_at') ? ' WHERE deleted_at IS NULL' : '';
        const n = await count(
          `SELECT count(*)::int AS n FROM (SELECT 1 FROM ${q(table)}${live} GROUP BY ${list} HAVING count(*) > 1) d`,
        );
        if (n > 0) problems.push(`${table}: ${n} duplicated value(s) of (${cols.join(', ')})`);
      }
    };

    if (options.pre) {
      if (tables.has('user')) {
        const roles = await sql<{ role: string; n: number }[]>`
          SELECT coalesce(role, '<null>') AS role, count(*)::int AS n FROM "user"
          GROUP BY 1 ORDER BY coalesce(role, '<null>') COLLATE "C"`;
        notes.push(`user roles: ${roles.map((r) => `${r.role}=${r.n}`).join(', ') || 'none'}`);
        const lookalikes = await sql<{ email: string; role: string }[]>`
          SELECT email, role FROM "user"
          WHERE role ~* 'super[[:space:]_-]*admin'
            AND NOT ('superadmin' = ANY (string_to_array(replace(role, ' ', ''), ',')))
          ORDER BY email`;
        for (const u of lookalikes) {
          problems.push(
            `user ${u.email}: role "${u.role}" is not exactly "superadmin" and would not become a platform admin`,
          );
        }
        if (!tables.has('member')) {
          // 0001 copies user.role verbatim into member.role (empty becomes 'member').
          const unknownRoles = await sql<{ email: string; role: string }[]>`
            SELECT email, role FROM "user"
            WHERE coalesce(role, '') <> '' AND role NOT IN ${sql(BASE_ROLE_KEYS)}
            ORDER BY email`;
          for (const u of unknownRoles)
            problems.push(unknownRoleProblem(`user ${u.email}`, u.role));
        }
        const superadmins = await sql<{ email: string }[]>`
          SELECT email FROM "user"
          WHERE 'superadmin' = ANY (string_to_array(replace(coalesce(role, ''), ' ', ''), ','))
          ORDER BY email`;
        notes.push(`superadmins: ${superadmins.map((u) => u.email).join(', ') || 'none'}`);
        const listed = parsePlatformAdminEmails(options.platformAdminEmails);
        if (listed.length === 0) {
          notes.push(
            `platform admins after 0001 (no list given, every superadmin): ${superadmins.map((u) => u.email).join(', ') || 'none'}`,
          );
          notes.push(
            'To promote only some accounts: db:migrate ... --set mt.platform_admin_emails=<a@x,b@y> (check it first with --pre --platform-admin-emails=<a@x,b@y>)',
          );
        } else {
          const existing = await sql<{ email: string }[]>`
            SELECT lower(email) AS email FROM "user" WHERE lower(email) IN ${sql(listed)}`;
          const found = new Set(existing.map((u) => u.email));
          for (const email of listed) {
            if (!found.has(email))
              problems.push(`platform admin list: ${email} is not an existing user`);
          }
          notes.push(
            `platform admins after 0001 (from the list): ${[...found].sort().join(', ') || 'none'}`,
          );
        }
      }
      if (tables.has('member')) {
        const unknownRoles = await sql<{ email: string; role: string }[]>`
          SELECT u.email, m.role FROM member m JOIN "user" u ON u.id = m.user_id
          WHERE m.role_id IS NULL AND m.role NOT IN ${sql(BASE_ROLE_KEYS)}
          ORDER BY u.email`;
        for (const m of unknownRoles)
          problems.push(unknownRoleProblem(`member ${m.email}`, m.role));
      }
      if (tables.has('member') && tables.has('organization')) {
        // The roles migration gives the owner role only to legacy 'superadmin' members; tenants
        // created with their first admin as 'admin' would end up with nobody able to manage roles.
        const ownerless = await sql<{ slug: string }[]>`
          SELECT o.slug FROM organization o
          WHERE NOT EXISTS (
            SELECT 1 FROM member m WHERE m.organization_id = o.id AND m.role = 'superadmin')
          ORDER BY o.slug`;
        if (ownerless.length > 0) {
          notes.push(
            `WARNING: ${ownerless.length} organization(s) with no member whose role is "superadmin" will have no owner after the roles migration: ${ownerless.map((o) => o.slug).join(', ')}. After db:migrate, a platform admin selects each one and gives a member its owner role (users.update with the owner roleId).`,
          );
        }
      }
      if (tables.has('app_settings') && counts['app_settings'] === 0) {
        notes.push(
          'WARNING: app_settings has no row; config.get fails until settings are saved once',
        );
      }
      if (tables.has('organization')) {
        console.log('Note: the organization table exists, so 0001 seems to be applied already.');
      } else {
        const present = await sql<{ conname: string }[]>`
          SELECT conname FROM pg_constraint WHERE connamespace = 'public'::regnamespace`;
        const names = new Set(present.map((r) => r.conname));
        for (const [table, name] of LEGACY_CONSTRAINTS) {
          if (!names.has(name))
            problems.push(`${table}: expected legacy constraint ${name} is missing`);
        }
        if (tables.has('app_settings') && hasColumn('app_settings', 'id')) {
          const others = await count(`SELECT count(*)::int AS n FROM app_settings WHERE id <> 1`);
          if (others > 0)
            problems.push(`app_settings: ${others} row(s) other than the singleton id = 1`);
        }
      }
      await checkDuplicates();
      return { counts, problems, notes };
    }

    const [self] = await sql<{ rolname: string; bypasses: boolean }[]>`
      SELECT rolname, rolsuper OR rolbypassrls AS bypasses FROM pg_roles
      WHERE rolname = current_user`;
    if (!self?.bypasses) {
      problems.push(
        `connection role "${self?.rolname}" does not bypass RLS, so every count and check below ` +
          'misses the rows of other organizations; run mt:verify with DATABASE_PLATFORM_URL ' +
          '(the "platform" role)',
      );
    }
    if (options.appUrl) await checkApiRole(options.appUrl, problems);
    else notes.push('API role not checked: DATABASE_APP_URL is not set');

    const rlsTables = [
      ...new Set([
        ...TENANT_TABLES,
        'platform_access_log',
        ...columnRows.filter((r) => r.column_name === 'tenant_id').map((r) => r.table_name),
      ]),
    ]
      .filter((table) => tables.has(table) && !PLATFORM_MANAGED_TABLES.includes(table))
      .sort();
    await checkRowLevelSecurity(sql, rlsTables, problems);
    for (const table of PLATFORM_MANAGED_TABLES) {
      if (!tables.has(table)) problems.push(`${table}: missing table`);
    }
    await checkPlatformManagedTables(
      sql,
      PLATFORM_MANAGED_TABLES.filter((table) => tables.has(table)),
      problems,
    );

    if (tables.has('tenant_features')) await checkFeatureData(sql, problems);

    for (const table of TENANT_TABLES) {
      if (!tables.has(table) || !hasColumn(table, 'tenant_id')) {
        problems.push(`${table}: missing table or tenant_id column`);
        continue;
      }
      const missing = await count(
        `SELECT count(*)::int AS n FROM ${q(table)} WHERE tenant_id IS NULL OR tenant_id = ''`,
      );
      if (missing > 0) problems.push(`${table}: ${missing} row(s) without tenant_id`);
      const orphans = await count(
        `SELECT count(*)::int AS n FROM ${q(table)} t
         WHERE t.tenant_id <> '' AND NOT EXISTS (SELECT 1 FROM organization o WHERE o.id = t.tenant_id)`,
      );
      if (orphans > 0)
        problems.push(`${table}: ${orphans} row(s) whose tenant_id is not an organization`);
    }

    for (const [child, column, parent] of PARENT_LINKS) {
      // A database short of a later migration lacks the link; its missing table is reported above.
      if (!tables.has(child) || !tables.has(parent) || !hasColumn(child, column)) continue;
      const n = await count(
        `SELECT count(*)::int AS n FROM ${q(child)} c JOIN ${q(parent)} p ON p.id = c.${q(column)}
         WHERE c.tenant_id IS DISTINCT FROM p.tenant_id`,
      );
      if (n > 0)
        problems.push(`${child}: ${n} row(s) whose tenant differs from ${parent} (via ${column})`);
    }

    await checkDuplicates();
    const duplicatedMembers = await count(
      `SELECT count(*)::int AS n FROM (SELECT 1 FROM member GROUP BY organization_id, user_id
       HAVING count(*) > 1) d`,
    );
    if (duplicatedMembers > 0) {
      problems.push(`member: ${duplicatedMembers} duplicated (organization_id, user_id) pair(s)`);
    }

    const withoutRole = await count(`SELECT count(*)::int AS n FROM member WHERE role_id IS NULL`);
    if (withoutRole > 0) problems.push(`member: ${withoutRole} row(s) without role_id`);
    const foreignRole = await count(
      `SELECT count(*)::int AS n FROM member m JOIN role r ON r.id = m.role_id
       WHERE r.tenant_id <> m.organization_id`,
    );
    if (foreignRole > 0)
      problems.push(`member: ${foreignRole} row(s) whose role belongs to another organization`);
    const withoutOwner = await sql<{ slug: string }[]>`
      SELECT o.slug FROM organization o
      WHERE NOT EXISTS (
        SELECT 1 FROM role r JOIN member m ON m.role_id = r.id
        WHERE r.tenant_id = o.id AND r.is_owner AND m.organization_id = o.id
      ) ORDER BY o.slug`;
    if (withoutOwner.length > 0) {
      problems.push(
        `organization: ${withoutOwner.length} without an owner role that has a member (${withoutOwner.map((r) => r.slug).join(', ')})`,
      );
    }

    const withoutSettings = await sql<{ slug: string }[]>`
      SELECT o.slug FROM organization o
      WHERE NOT EXISTS (SELECT 1 FROM app_settings s WHERE s.tenant_id = o.id) ORDER BY o.slug`;
    if (withoutSettings.length > 0) {
      problems.push(
        `organization: ${withoutSettings.length} without app_settings (${withoutSettings.map((r) => r.slug).join(', ')})`,
      );
    }

    const nullFlags = await count(
      `SELECT count(*)::int AS n FROM "user" WHERE is_platform_admin IS NULL`,
    );
    if (nullFlags > 0) problems.push(`user: ${nullFlags} with a NULL is_platform_admin`);
    const platformAdmins = await count(
      `SELECT count(*)::int AS n FROM "user" WHERE is_platform_admin`,
    );
    notes.push(`platform admins: ${platformAdmins}`);
    // A different member role is legitimate for accounts shared by several tenants.
    const roleMismatches = await count(
      `SELECT count(*)::int AS n FROM member m JOIN "user" u ON u.id = m.user_id
       WHERE m.role IS DISTINCT FROM u.role`,
    );
    if (roleMismatches > 0)
      notes.push(`member rows whose role differs from user.role: ${roleMismatches}`);

    if ((counts['organization'] ?? 0) > 0) {
      const withoutMember = await sql<{ email: string }[]>`
        SELECT u.email FROM "user" u
        WHERE NOT coalesce(u.is_platform_admin, false)
          AND NOT EXISTS (SELECT 1 FROM member m WHERE m.user_id = u.id)
        ORDER BY u.email`;
      if (withoutMember.length > 0) {
        problems.push(
          `user: ${withoutMember.length} without membership (${withoutMember.map((r) => r.email).join(', ')})`,
        );
      }
      const sessions = await count(
        `SELECT count(*)::int AS n FROM session s JOIN "user" u ON u.id = s.user_id
         WHERE s.active_organization_id IS NULL AND NOT coalesce(u.is_platform_admin, false)`,
      );
      if (sessions > 0) problems.push(`session: ${sessions} without an active organization`);
    }

    return { counts, problems, notes };
  } finally {
    await sql.end();
  }
}

function printReport({ counts, problems, notes }: VerifyReport) {
  const tables = Object.keys(counts).sort();
  const width = Math.max(0, ...tables.map((t) => t.length));
  for (const t of tables) console.log(`${t.padEnd(width)}  ${counts[t]}`);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  console.log(`${'TOTAL'.padEnd(width)}  ${total} rows in ${tables.length} tables`);
  if (notes.length > 0) console.log('');
  for (const n of notes) console.log(n);
  if (problems.length === 0) {
    console.log('\nOK: no problems found.');
  } else {
    console.error(`\n${problems.length} problem(s):`);
    for (const p of problems) console.error(`  - ${p}`);
  }
}

async function main(args: string[]) {
  if (args.includes('--help')) {
    console.log(HELP);
    return 0;
  }
  const emailsFlag = '--platform-admin-emails=';
  const unknown = args.filter((a) => a !== '--pre' && !a.startsWith(emailsFlag));
  if (unknown.length > 0) {
    console.error(`Unknown argument(s): ${unknown.join(' ')}\n\n${HELP}`);
    return 1;
  }
  const url = requireDatabaseUrl('DATABASE_PLATFORM_URL');
  const appUrl = process.env['DATABASE_APP_URL']?.trim() || undefined;
  const platformAdminEmails = args.find((a) => a.startsWith(emailsFlag))?.slice(emailsFlag.length);
  const report = await verifyMultitenant(url, {
    pre: args.includes('--pre'),
    platformAdminEmails,
    appUrl,
  });
  printReport(report);
  return report.problems.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error('Verification failed:', error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}
