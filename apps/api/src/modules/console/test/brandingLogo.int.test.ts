import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuditLog, tenantBranding } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { createTestTenant, createTestUser, resetDb, testDb } from '../../../test/db';
import { consoleModule } from '../console.module';

const storage = vi.hoisted(() => ({
  upload: vi.fn(async ({ key }: { key: string }) => ({ key, url: `http://r2/${key}` })),
  delete: vi.fn(async () => undefined),
}));
vi.mock('../../../lib/storage', () => ({ getStorageProvider: () => storage }));

let png: Buffer;
beforeAll(async () => {
  png = await sharp({
    create: { width: 100, height: 50, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 1 } },
  })
    .png()
    .toBuffer();
});

describe('organization logo', () => {
  let orgId: string;
  let actor: { userId: string };
  const service = () => consoleModule({ platformDb: testDb }).branding;
  const row = async () => (await testDb.select().from(tenantBranding))[0];
  const audit = (action: 'branding.logo.set' | 'branding.logo.remove') =>
    testDb.select().from(platformAuditLog).where(eq(platformAuditLog.action, action));

  beforeEach(async () => {
    await resetDb();
    storage.upload.mockClear();
    storage.delete.mockClear();
    orgId = (await createTestTenant('logo-org')).id;
    actor = { userId: (await createTestUser({ isPlatformAdmin: true })).id };
  });

  it('uploads a PNG under the organization prefix and leaves the rest at its defaults', async () => {
    const saved = await service().setLogo(orgId, png, actor);

    const [params] = storage.upload.mock.calls[0]! as unknown as [
      { key: string; contentType: string },
    ];
    expect(params.key).toMatch(new RegExp(`^tenant/${orgId}/brand/[0-9a-f-]{36}\\.png$`));
    expect(params.contentType).toBe('image/png');
    expect(saved).toMatchObject({ logoUrl: `http://r2/${params.key}`, locale: 'es', title: null });
    expect((await row())!.logoKey).toBe(params.key);
    expect(await audit('branding.logo.set')).toMatchObject([
      { tenantId: orgId, payload: { logoKey: params.key } },
    ]);
  });

  it('replaces the logo, deletes the old file and keeps the saved colors', async () => {
    await testDb.insert(tenantBranding).values({ tenantId: orgId, colorPrimary: '#112233' });
    await service().setLogo(orgId, png, actor);
    const first = (await row())!.logoKey!;
    await service().setLogo(orgId, png, actor);
    await settleBackgroundTasks();

    expect((await row())!.logoKey).not.toBe(first);
    expect((await row())!.colorPrimary).toBe('#112233');
    expect(storage.delete).toHaveBeenCalledWith(first);
  });

  it('removes the logo and its file', async () => {
    await service().setLogo(orgId, png, actor);
    const key = (await row())!.logoKey!;
    const saved = await service().removeLogo(orgId, actor);
    await settleBackgroundTasks();

    expect(saved.logoUrl).toBeNull();
    expect(storage.delete).toHaveBeenCalledWith(key);
    expect(await audit('branding.logo.remove')).toMatchObject([{ payload: { logoKey: key } }]);
  });

  it('deletes the uploaded file when the row cannot be saved', async () => {
    await expect(service().setLogo(orgId, png, { userId: 'missing-user' })).rejects.toThrow();
    await settleBackgroundTasks();

    const [params] = storage.upload.mock.calls[0]! as unknown as [{ key: string }];
    expect(storage.delete).toHaveBeenCalledWith(params.key);
    expect(await row()).toBeUndefined();
  });

  it('rejects a file that is not an image without uploading anything', async () => {
    await expect(service().setLogo(orgId, Buffer.from('nope'), actor)).rejects.toMatchObject({
      code: 'BRANDING_INVALID_LOGO',
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('rejects an unknown organization', async () => {
    await expect(service().setLogo('nope', png, actor)).rejects.toMatchObject({
      code: 'TENANT_NOT_FOUND',
      status: 404,
    });
  });
});
