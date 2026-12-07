import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { platformAuditLog, tenantBranding, tenantLocation } from '../../../db/schema';
import { createTestTenant, createTestUser, resetDb, testDb } from '../../../test/db';
import { consoleCallerFor } from '../../../test/trpcCaller';

const input = {
  colorPrimary: '#112233',
  colorOnPrimary: null,
  colorTableRowBand: null,
  colorMutedText: null,
  title: 'Cotización',
  displayName: null,
  email: 'hola@example.com',
  phone: null,
  address: null,
  legalName: 'Acme S.A.',
  taxId: 'J031',
  social: null,
  footerTitle: 'Gracias',
  footerSubtitle: null,
  footerContact: ['acme.test', '@acme'],
  locale: 'en' as const,
};

describe('console.branding', () => {
  let admin: ReturnType<typeof consoleCallerFor>;
  let adminId: string;
  let orgId: string;

  beforeEach(async () => {
    await resetDb();
    const user = await createTestUser({ isPlatformAdmin: true });
    adminId = user.id;
    admin = consoleCallerFor(user);
    orgId = (await createTestTenant('brand-org')).id;
  });

  const auditRows = () =>
    testDb.select().from(platformAuditLog).where(eq(platformAuditLog.action, 'branding.set'));

  it('returns the defaults without a row and never the storage key', async () => {
    const branding = await admin.console.branding.get({ organizationId: orgId });
    expect(branding).toMatchObject({ logoUrl: null, title: null, footerContact: [], locale: 'es' });
    expect(branding).not.toHaveProperty('logoKey');
  });

  it('saves the branding and audits it', async () => {
    await admin.console.branding.update({ organizationId: orgId, ...input });
    expect(await admin.console.branding.get({ organizationId: orgId })).toMatchObject(input);
    expect(await auditRows()).toMatchObject([{ userId: adminId, tenantId: orgId, payload: input }]);
  });

  it('keeps the logo when saving the rest', async () => {
    await testDb
      .insert(tenantBranding)
      .values({ tenantId: orgId, logoUrl: 'http://r2/logo.png', logoKey: 'logo.png' });
    const saved = await admin.console.branding.update({ organizationId: orgId, ...input });
    expect(saved.logoUrl).toBe('http://r2/logo.png');
    const [row] = await testDb.select().from(tenantBranding);
    expect(row!.logoKey).toBe('logo.png');
  });

  it('tells the country the organization operates in, if it has one', async () => {
    const country = () => admin.console.branding.operatingCountry({ organizationId: orgId });
    expect(await country()).toEqual({ country: null });
    await testDb.insert(tenantLocation).values({ tenantId: orgId, country: 'NI' });
    const other = (await createTestTenant('other-org')).id;
    await testDb.insert(tenantLocation).values({ tenantId: other, country: 'US' });
    expect(await country()).toEqual({ country: 'NI' });
  });

  it('rejects an unknown organization', async () => {
    await expect(admin.console.branding.get({ organizationId: 'nope' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      cause: { code: 'TENANT_NOT_FOUND' },
    });
    await expect(
      admin.console.branding.update({ organizationId: 'nope', ...input }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('forbids a user without the platform flag', async () => {
    const user = await createTestUser();
    const caller = consoleCallerFor({ id: user.id, isPlatformAdmin: true });
    await expect(caller.console.branding.get({ organizationId: orgId })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      caller.console.branding.update({ organizationId: orgId, ...input }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
