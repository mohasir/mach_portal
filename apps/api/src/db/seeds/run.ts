import { db as defaultDb, type Executor } from '../index';
import { organization } from '../schema';
import { seedDemoIntoTenant, seedDemoLocal } from './demo';
import { assertDemoAllowed } from './demoGuard';
import { seedProdPlatform } from './prod';

export type SeedOptions = {
  demo: 'prod' | 'local';
  tenant?: string;
  adminEmail?: string;
  adminName?: string;
};

export async function runSeed(
  { demo, tenant, adminEmail, adminName }: SeedOptions,
  db: Executor = defaultDb,
) {
  if (demo === 'prod') {
    if (tenant) throw new Error('--demo=prod takes no --tenant: it creates no organization data.');
    if (!/^[^\s@]+@[^\s@]+$/.test(adminEmail?.trim() ?? '')) {
      throw new Error('--demo=prod requires a valid --admin-email=<email>.');
    }
    return seedProdPlatform({ adminEmail: adminEmail!, adminName }, db);
  }

  const organizations = (await db.select({ slug: organization.slug }).from(organization)).map(
    (o) => o.slug,
  );
  assertDemoAllowed({ env: process.env.NODE_ENV, organizations, tenantFlag: tenant });

  if (!tenant) return seedDemoLocal(db);
  console.warn(
    `⚠️  Demo accounts with known passwords will be added to tenant "${tenant}". ` +
      'Do not do this on a real tenant.',
  );
  return seedDemoIntoTenant(tenant, db);
}
