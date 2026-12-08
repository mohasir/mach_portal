import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '../../../db/schema';
import { tenantBranding, tenantLocation } from '../../../db/schema';
import type { Database } from '../../../db';
import {
  addMember,
  addMemberWithGrants,
  createTestTenant,
  createTestUser,
  resetDb,
  testDb,
} from '../../../test/db';
import { testAppDatabaseUrl } from '../../../test/roles';
import { callerFor } from '../../../test/trpcCaller';

const input = {
  colorPrimary: '#112233',
  colorOnPrimary: null,
  colorTableRowBand: null,
  colorMutedText: null,
  title: 'Cotización',
  displayName: 'Acme',
  email: 'hola@acme.test',
  phone: '+12125550100',
  address: '1 Main St',
  legalName: 'Acme LLC',
  taxId: '12-3456789',
  social: '@acme',
  footerTitle: 'Gracias',
  footerSubtitle: null,
  footerContact: ['acme.test'],
  locale: 'en' as const,
};

// Every request runs as the restricted `app` role, so Row Level Security is part of what is tested.
let appClient: ReturnType<typeof postgres>;
let appDb: Database;

beforeAll(() => {
  appClient = postgres(testAppDatabaseUrl(), { max: 4 });
  appDb = drizzle(appClient, { schema }) as unknown as Database;
});

afterAll(async () => {
  await appClient?.end();
});

describe('organizationProfile', () => {
  let a: { id: string; slug: string };
  let b: { id: string; slug: string };

  const as = async (member: (userId: string) => Promise<unknown>, tenant = a) => {
    const user = await createTestUser();
    await member(user.id);
    return callerFor(tenant, user, appDb);
  };
  const owner = (tenant = a) => as((id) => addMember(id, tenant.id, 'superadmin'), tenant);
  const rows = () => testDb.select().from(tenantBranding);

  beforeEach(async () => {
    await resetDb();
    a = await createTestTenant('profile-a');
    b = await createTestTenant('profile-b');
  });

  it('lets the owner save and read back the branding', async () => {
    const caller = await owner();
    await caller.organizationProfile.update(input);
    const { branding, operatingCountry } = await caller.organizationProfile.get();
    expect(branding).toMatchObject(input);
    expect(branding).not.toHaveProperty('logoKey');
    expect(operatingCountry).toBeNull();
  });

  it('reports the country the organization operates in', async () => {
    await testDb.insert(tenantLocation).values({ tenantId: a.id, country: 'NI' });
    const { operatingCountry } = await (await owner()).organizationProfile.get();
    expect(operatingCountry).toBe('NI');
  });

  it('keeps the stored logo when saving the rest', async () => {
    await testDb
      .insert(tenantBranding)
      .values({ tenantId: a.id, logoUrl: 'http://r2/logo.png', logoKey: 'logo.png' });
    const saved = await (await owner()).organizationProfile.update(input);
    expect(saved.logoUrl).toBe('http://r2/logo.png');
    expect(await rows()).toMatchObject([{ logoKey: 'logo.png', title: 'Cotización' }]);
  });

  it('changes only the fields it receives', async () => {
    const caller = await owner();
    await caller.organizationProfile.update(input);
    await caller.organizationProfile.update({ phone: null, title: 'Presupuesto' });
    const { branding } = await caller.organizationProfile.get();
    expect(branding).toMatchObject({ ...input, phone: null, title: 'Presupuesto' });
  });

  it('reads and writes only the own organization', async () => {
    await testDb.insert(tenantBranding).values({ tenantId: b.id, title: 'B' });
    const caller = await owner();
    expect((await caller.organizationProfile.get()).branding.title).toBeNull();
    await caller.organizationProfile.update(input);
    expect((await rows()).map((r) => [r.tenantId, r.title]).sort()).toEqual(
      [
        [a.id, 'Cotización'],
        [b.id, 'B'],
      ].sort(),
    );
  });

  it('refuses an admin without the permission', async () => {
    const admin = await as((id) => addMember(id, a.id, 'admin'));
    await expect(admin.organizationProfile.get()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(admin.organizationProfile.update(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(await rows()).toEqual([]);
  });

  it('lets a view-only role read but not save', async () => {
    const viewer = await as((id) =>
      addMemberWithGrants(id, a.id, [['organization_profile', 'view', 'all']]),
    );
    await expect(viewer.organizationProfile.get()).resolves.toBeDefined();
    await expect(viewer.organizationProfile.update(input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
