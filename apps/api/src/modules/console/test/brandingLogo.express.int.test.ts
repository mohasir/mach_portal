import type { Request, Response, Router } from 'express';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../../db';
import { tenantBranding } from '../../../db/schema';
import { createUserWithPassword, signInCookie } from '../../../test/authHelpers';
import { createTestTenant, resetDb } from '../../../test/db';

const storage = vi.hoisted(() => ({
  upload: vi.fn(async ({ key }: { key: string }) => ({ key, url: `http://r2/${key}` })),
  delete: vi.fn(async () => undefined),
}));
vi.mock('../../../lib/storage', () => ({ getStorageProvider: () => storage }));

const { createBrandingLogoRouter } = await import('../branding/branding.express');

type Reply = { status: number | null; body: unknown };
type UploadFile = { buffer: Buffer; mimetype: string; originalname: string; size: number };

let png: Buffer;
let noise: Buffer;
beforeAll(async () => {
  png = await sharp({
    create: { width: 40, height: 20, channels: 4, background: { r: 0, g: 160, b: 90, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const { randomBytes } = await import('node:crypto');
  noise = await sharp(randomBytes(800 * 800 * 4), { raw: { width: 800, height: 800, channels: 4 } })
    .webp({ quality: 30 })
    .toBuffer();
});

const asFile = (buffer: Buffer, mimetype = 'image/png'): UploadFile => ({
  buffer,
  mimetype,
  originalname: 'logo',
  size: buffer.length,
});

// Drives the real router (guard, multipart parser, handler and error handler) with a request
// that already carries the parsed file: the parser lets non-multipart requests through untouched.
function call(
  router: Router,
  method: 'POST' | 'DELETE',
  organizationId: string,
  cookie?: string,
  file?: UploadFile,
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const out: Reply = { status: 200, body: undefined };
    const path = `/${organizationId}/logo`;
    const req = {
      method,
      url: path,
      originalUrl: `/api/uploads/branding${path}`,
      baseUrl: '/api/uploads/branding',
      path,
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
    router(req, res, (err?: unknown) =>
      err ? reject(err) : reject(new Error('request fell through the router')),
    );
  });
}

describe('organization logo routes', () => {
  const router = createBrandingLogoRouter(db);
  let orgId: string;
  let cookie: string;

  beforeEach(async () => {
    await resetDb();
    storage.upload.mockClear();
    orgId = (await createTestTenant('route-org')).id;
    await createUserWithPassword('platform@test.local', { isPlatformAdmin: true });
    cookie = await signInCookie('platform@test.local');
  });

  it('uploads and removes the logo', async () => {
    const uploaded = await call(router, 'POST', orgId, cookie, asFile(png));
    expect(uploaded.status).toBe(201);
    expect(uploaded.body).not.toHaveProperty('logoKey');

    const removed = await call(router, 'DELETE', orgId, cookie);
    expect(removed.body).toMatchObject({ logoUrl: null });
  });

  it('answers 401 without a session and stores nothing', async () => {
    const reply = await call(router, 'POST', orgId, undefined, asFile(png));
    expect(reply.status).toBe(401);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(await db.select().from(tenantBranding)).toHaveLength(0);
  });

  it.each([
    ['without a file', undefined, 'BRANDING_INVALID_LOGO'],
    ['a file that is not an image', () => asFile(Buffer.from('nope')), 'BRANDING_INVALID_LOGO'],
    [
      'a logo too heavy once converted',
      () => asFile(noise, 'image/webp'),
      'BRANDING_LOGO_TOO_LARGE',
    ],
  ])('answers 400 to %s', async (_name, file, errorCode) => {
    const reply = await call(router, 'POST', orgId, cookie, file?.());
    expect(reply).toEqual({ status: 400, body: { errorCode } });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it.each(['POST', 'DELETE'] as const)(
    'answers 404 to a %s on an unknown organization',
    async (method) => {
      const reply = await call(router, method, 'nope', cookie, asFile(png));
      expect(reply).toEqual({ status: 404, body: { errorCode: 'TENANT_NOT_FOUND' } });
    },
  );
});
