import { authQueryClient, queryClient } from '../index';
import { closePlatformDb, platformDb } from '../platform';
import { DEMO_PLATFORM_ADMIN_EMAIL, DEMO_SHARED_USER_EMAIL, DEMO_TENANTS } from './demo';
import { runSeed, type SeedOptions } from './run';

const demoUsersHelp = DEMO_TENANTS.map(
  (t) =>
    `  ${t.slug} ("${t.name}"):\n` +
    t.users.map((u) => `    ${u.email.padEnd(26)} ${u.role}`).join('\n') +
    `\n    ${DEMO_SHARED_USER_EMAIL.padEnd(26)} ${t.sharedUserRole} (shared account)`,
).join('\n');

const HELP = `Usage: pnpm db:seed --demo=prod --admin-email=<email> [--admin-name=<name>]
       pnpm db:seed --demo=local [--tenant=<slug>]

Flags:
  --demo=prod --admin-email=<email>
                                Prepare an empty production database: the global quote stages and
                                one platform admin, with a password setup link for a new account.
                                Creates no organization (do that from the console). Refused for
                                the email of an organization member. --admin-name is optional.
  --demo=local                  Create the demo tenants below with complete demo data.
                                Refused when NODE_ENV=production, or when the database already
                                has tenants other than the demo ones.
  --demo=local --tenant=<slug>  Seed the full demo data set into an existing tenant
                                (users get emails <role>@<slug>.demo). Adds accounts with known
                                passwords to that tenant (a warning is printed); refused when
                                NODE_ENV=production.
  --help                        Show this help.

All runs are idempotent. Demo passwords come from SEED_PASSWORD (or the built-in default).
Writes through DATABASE_PLATFORM_URL (the "platform" role, it seeds several organizations); new
accounts go through Better Auth, which uses DATABASE_APP_URL.

Demo users (--demo=local):
${demoUsersHelp}
  ${DEMO_PLATFORM_ADMIN_EMAIL.padEnd(28)} platform admin (isPlatformAdmin, no membership)
`;

function flagValue(name: string): string | undefined {
  const flag = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!flag) return undefined;
  return flag.includes('=') ? flag.split('=')[1] : process.argv[process.argv.indexOf(flag) + 1];
}

function parseArgs(): SeedOptions {
  const demo = flagValue('demo');
  if (demo !== 'prod' && demo !== 'local') {
    throw new Error(
      `Missing or invalid --demo=<prod|local> (got: ${demo ?? 'nothing'}). Run with --help.`,
    );
  }
  return {
    demo,
    tenant: flagValue('tenant'),
    adminEmail: flagValue('admin-email'),
    adminName: flagValue('admin-name'),
  };
}

async function closeClients() {
  await Promise.all([closePlatformDb(), queryClient.end(), authQueryClient.end()]);
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log(HELP);
    await closeClients();
    return;
  }

  try {
    const options = parseArgs();
    const { demo, tenant } = options;
    const database = platformDb();
    console.log(`🌱 Iniciando seeding (--demo=${demo}${tenant ? ` --tenant=${tenant}` : ''})...`);
    await runSeed(options, database);
    console.log('✅ Seeding completado.');
  } catch (error) {
    console.error('❌ Seeding falló:', error);
    await closeClients();
    process.exit(1);
  }

  await closeClients();
  process.exit(0);
}

main();
