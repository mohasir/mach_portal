import type { Request, Response, Router } from 'express';
import sharp from 'sharp';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { appSettings, tenantFeatures } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { clearFeatureCache } from '../../../lib/features/cache';
import type { InvoicePdfRequest } from '../../../lib/pdfService/types';
import { createUserWithPassword, signInCookie } from '../../../test/authHelpers';
import {
  addMember,
  addMemberWithGrants,
  createTestTenant,
  resetDb,
  testDb,
} from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant } from './invoices.setup';

const storage = vi.hoisted(() => ({
  upload: vi.fn(async ({ key }: { key: string }) => ({ key, url: `http://r2/${key}` })),
  delete: vi.fn(async () => undefined),
}));
vi.mock('../../../lib/storage', () => ({ getStorageProvider: () => storage }));

const pdfService = vi.hoisted(() => ({ generateInvoicePdf: vi.fn(), generateQuotePdf: vi.fn() }));
vi.mock('../../../lib/pdfService/client', () => pdfService);

const { invoiceSignatureRouter } = await import('../invoices.express');

type Reply = { status: number | null; body: unknown };
type UploadFile = { buffer: Buffer; mimetype: string; originalname: string; size: number };

let png: Buffer;
beforeAll(async () => {
  png = await sharp({
    create: { width: 320, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
});

const fileOf = (buffer: Buffer): UploadFile => ({
  buffer,
  mimetype: 'image/png',
  originalname: 'signature.png',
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
    const out: Reply = { status: null, body: undefined };
    const req = {
      method,
      url: '/signature',
      originalUrl: '/api/uploads/invoices/signature',
      baseUrl: '/api/uploads/invoices',
      path: '/signature',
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
    (invoiceSignatureRouter as Router)(req, res, (err?: unknown) =>
      err ? reject(err) : reject(new Error('request fell through the router')),
    );
  });
}

const signatureRow = async (tenantId: string) =>
  (
    await testDb
      .select({ url: appSettings.invoiceSignatureUrl, key: appSettings.invoiceSignatureKey })
      .from(appSettings)
      .where(eq(appSettings.tenantId, tenantId))
  )[0]!;

async function memberCookie(
  tenantId: string,
  email: string,
  grants?: Parameters<typeof addMemberWithGrants>[2],
) {
  const userId = await createUserWithPassword(email);
  if (grants) await addMemberWithGrants(userId, tenantId, grants);
  else await addMember(userId, tenantId, 'admin');
  return signInCookie(email);
}

describe('invoice signature', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
    clearFeatureCache();
    storage.upload.mockClear();
    storage.delete.mockClear();
    pdfService.generateInvoicePdf.mockReset();
    pdfService.generateInvoicePdf.mockResolvedValue({ url: 'http://pdf/i.pdf', key: 'i.pdf' });
  });
  afterEach(async () => {
    await settleBackgroundTasks();
  });

  it('stores the image under the tenant and shows it in the settings', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const cookie = await memberCookie(tenant.id, 'admin@test.local');

    const reply = await send('POST', cookie);

    const stored = await signatureRow(tenant.id);
    expect(stored.key).toMatch(new RegExp(`^tenant/${tenant.id}/signature/[0-9a-f-]+\\.png$`));
    expect(reply).toEqual({ status: 201, body: { signatureUrl: stored.url } });
    const api = callerFor(tenant, { id: tenant.userId });
    expect((await api.invoices.settings()).signatureUrl).toBe(stored.url);
  });

  it('deletes the previous file when it is replaced or removed', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const cookie = await memberCookie(tenant.id, 'admin@test.local');

    await send('POST', cookie);
    const first = await signatureRow(tenant.id);
    await send('POST', cookie);
    const second = await signatureRow(tenant.id);
    await settleBackgroundTasks();
    expect(storage.delete).toHaveBeenLastCalledWith(first.key);

    expect(await send('DELETE', cookie)).toEqual({ status: 200, body: { signatureUrl: null } });
    await settleBackgroundTasks();
    expect(storage.delete).toHaveBeenLastCalledWith(second.key);
    expect(await signatureRow(tenant.id)).toEqual({ url: null, key: null });
  });

  it('rejects a file that is not an image and stores nothing', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const cookie = await memberCookie(tenant.id, 'admin@test.local');

    expect(await send('POST', cookie, fileOf(Buffer.from('not an image')))).toEqual({
      status: 400,
      body: { errorCode: 'INVOICE_SIGNATURE_INVALID_IMAGE' },
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('needs invoice_settings.update', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const cookie = await memberCookie(tenant.id, 'viewer@test.local', [
      [RESOURCES.INVOICE_SETTINGS, ACTIONS.VIEW, 'all'],
    ]);
    const forbidden = { status: 403, body: { errorCode: 'FORBIDDEN' } };

    expect(await send('POST')).toEqual({ status: 401, body: { errorCode: 'UNAUTHORIZED' } });
    expect(await send('POST', cookie)).toEqual(forbidden);
    expect(await send('DELETE', cookie)).toEqual(forbidden);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('is blocked while the invoicing module is off', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const cookie = await memberCookie(tenant.id, 'admin@test.local');
    await testDb
      .delete(tenantFeatures)
      .where(
        and(eq(tenantFeatures.tenantId, tenant.id), eq(tenantFeatures.featureKey, 'invoicing')),
      );
    clearFeatureCache();

    expect(await send('POST', cookie)).toEqual({
      status: 403,
      body: { errorCode: 'FEATURE_NOT_ENABLED' },
    });
  });

  it('saves the signer name and title, and prints them with the image on the invoice', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const other = await createTestTenant('tenant-b');
    const cookie = await memberCookie(tenant.id, 'admin@test.local');
    await send('POST', cookie);
    const api = callerFor(tenant, { id: tenant.userId });
    await api.invoices.updateSettings({
      prefix: 'INV',
      settlement: 'ask',
      signatureName: ' Ana Ruiz ',
      signatureTitle: 'Manager',
    });
    expect(await api.invoices.settings()).toMatchObject({
      signatureName: 'Ana Ruiz',
      signatureTitle: 'Manager',
    });

    const { id } = await api.invoices.create({ quoteId: seed.quoteId });
    await api.invoices.generatePdf({ id });

    const payload = pdfService.generateInvoicePdf.mock.calls[0]![0] as InvoicePdfRequest;
    expect(payload.signature).toEqual({
      url: (await signatureRow(tenant.id)).url,
      name: 'Ana Ruiz',
      title: 'Manager',
    });
    expect((await signatureRow(other.id))?.url ?? null).toBeNull();
  });
});
