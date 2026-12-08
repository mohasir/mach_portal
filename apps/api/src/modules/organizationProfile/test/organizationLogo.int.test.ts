import { randomBytes } from 'node:crypto';
import type { Request, Response, Router } from 'express';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tenantBranding } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { createUserWithPassword, signInCookie } from '../../../test/authHelpers';
import {
  addMember,
  addMemberWithGrants,
  createTestTenant,
  resetDb,
  testDb,
} from '../../../test/db';

const storage = vi.hoisted(() => ({
  upload: vi.fn(async ({ key }: { key: string }) => ({ key, url: `http://r2/${key}` })),
  delete: vi.fn(async () => undefined),
}));
vi.mock('../../../lib/storage', () => ({ getStorageProvider: () => storage }));

const { organizationLogoRouter } = await import('../organizationProfile.express');

type Reply = { status: number | null; body: unknown };
type UploadFile = { buffer: Buffer; mimetype: string; originalname: string; size: number };

let png: Buffer;
beforeAll(async () => {
  png = await sharp({
    create: { width: 40, height: 20, channels: 4, background: { r: 0, g: 160, b: 90, alpha: 1 } },
  })
    .png()
    .toBuffer();
});

const fileOf = (buffer: Buffer): UploadFile => ({
  buffer,
  mimetype: 'image/png',
  originalname: 'logo.png',
  size: buffer.length,
});

// Drives the real router with a request that already carries the parsed file: the multipart
// parser lets non-multipart requests through untouched.
function send(
  method: 'POST' | 'DELETE',
  cookie?: string,
  file: UploadFile = fileOf(png),
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const out: Reply = { status: 200, body: undefined };
    const req = {
      method,
      url: '/logo',
      originalUrl: '/api/uploads/organization/logo',
      baseUrl: '/api/uploads/organization',
      path: '/logo',
      headers: cookie ? { cookie } : {},
      file,
    } as unknown as Request;
    const res = {
      locals: {},
      headersSent: false,
      status(code: number) {
        out.status = code;
        return this;
      },
      json(body: unknown) {
        out.body = body;
        resolve(out);
        return this;
      },
    } as unknown as Response;
    (organizationLogoRouter as Router)(req, res, (err?: unknown) =>
      err ? reject(err) : reject(new Error('request fell through the router')),
    );
  });
}

describe('organization logo', () => {
  let tenant: { id: string; slug: string };

  const cookieFor = async (email: string, join: (userId: string) => Promise<unknown>) => {
    await join(await createUserWithPassword(email));
    return signInCookie(email);
  };
  const ownerCookie = () =>
    cookieFor('owner@logo.test', (id) => addMember(id, tenant.id, 'superadmin'));
  const rows = () => testDb.select().from(tenantBranding);

  beforeEach(async () => {
    await resetDb();
    storage.upload.mockClear();
    storage.delete.mockClear();
    tenant = await createTestTenant('logo-org');
  });

  it('stores the logo of an organization that has no branding row yet', async () => {
    const reply = await send('POST', await ownerCookie());
    expect(reply.status).toBe(201);
    expect(reply.body).not.toHaveProperty('logoKey');
    const [row] = await rows();
    expect(row!.tenantId).toBe(tenant.id);
    expect(row!.logoKey).toMatch(new RegExp(`^tenant/${tenant.id}/brand/.+\\.png$`));
    expect(row!.locale).toBe('es');
  });

  it('deletes the previous file when replacing or removing', async () => {
    await testDb.insert(tenantBranding).values({
      tenantId: tenant.id,
      logoUrl: 'http://r2/old.png',
      logoKey: 'old.png',
      title: 'Kept',
    });
    const cookie = await ownerCookie();

    await send('POST', cookie);
    await settleBackgroundTasks();
    expect(storage.delete).toHaveBeenCalledWith('old.png');
    const [replaced] = await rows();

    expect((await send('DELETE', cookie)).status).toBe(200);
    await settleBackgroundTasks();
    expect(storage.delete).toHaveBeenCalledWith(replaced!.logoKey);
    expect(await rows()).toMatchObject([{ logoUrl: null, logoKey: null, title: 'Kept' }]);
  });

  it('rejects a file that is not an image', async () => {
    const reply = await send('POST', await ownerCookie(), fileOf(Buffer.from('not an image')));
    expect(reply.status).toBe(400);
    expect(reply.body).toMatchObject({ errorCode: 'BRANDING_INVALID_LOGO' });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('rejects a file over the size limit once converted', async () => {
    const noise = await sharp(randomBytes(800 * 800 * 4), {
      raw: { width: 800, height: 800, channels: 4 },
    })
      .webp({ quality: 30 })
      .toBuffer();
    const reply = await send('POST', await ownerCookie(), {
      ...fileOf(noise),
      mimetype: 'image/webp',
    });
    expect(reply.body).toMatchObject({ errorCode: 'BRANDING_LOGO_TOO_LARGE' });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('refuses anonymous, an admin without the permission and a view-only role', async () => {
    expect((await send('POST')).status).toBe(401);
    const admin = await cookieFor('admin@logo.test', (id) => addMember(id, tenant.id, 'admin'));
    expect((await send('POST', admin)).status).toBe(403);
    const viewer = await cookieFor('viewer@logo.test', (id) =>
      addMemberWithGrants(id, tenant.id, [['organization_profile', 'view', 'all']]),
    );
    expect((await send('DELETE', viewer)).status).toBe(403);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
  });
});
