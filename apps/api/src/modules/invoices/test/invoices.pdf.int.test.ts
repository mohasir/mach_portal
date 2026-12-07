import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { Database } from '../../../db';
import * as schema from '../../../db/schema';
import { appSettings, invoices, tenantFeatures } from '../../../db/schema';
import type { InvoicePdfRequest } from '../../../lib/pdfService/types';
import { settleBackgroundTasks } from '../../../lib/background';
import { clearFeatureCache } from '../../../lib/features/cache';
import { addMemberWithGrants, createTestUser, resetDb, testDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { TEST_APP_ROLE, testAppDatabaseUrl } from '../../../test/roles';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant } from './invoices.setup';

const pdfService = vi.hoisted(() => ({ generateInvoicePdf: vi.fn(), generateQuotePdf: vi.fn() }));
vi.mock('../../../lib/pdfService/client', () => pdfService);

const notFound = { code: 'NOT_FOUND' };

const IDLE_IN_TX = sql`
  select count(*)::int as n from pg_stat_activity
  where usename = ${TEST_APP_ROLE} and state like 'idle in transaction%'`;

async function appConnectionsIdleInTx(): Promise<number> {
  const rows = (await testDb.execute(IDLE_IN_TX)) as unknown as { n: number }[];
  return rows[0]!.n;
}

let appClient: ReturnType<typeof postgres>;
let appDb: Database;

beforeAll(() => {
  appClient = postgres(testAppDatabaseUrl(), { max: 2 });
  appDb = drizzle(appClient, { schema }) as unknown as Database;
});
afterAll(async () => {
  await appClient?.end();
});

const pdfRow = async (id: string) =>
  (
    await testDb
      .select({
        pdfUrl: invoices.pdfUrl,
        pdfKey: invoices.pdfKey,
        pdfGeneratedAt: invoices.pdfGeneratedAt,
      })
      .from(invoices)
      .where(eq(invoices.id, id))
  )[0]!;

describe('invoice PDF', () => {
  let idleInTxDuringPdf: number[];
  let generated: number;

  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
    idleInTxDuringPdf = [];
    generated = 0;
    pdfService.generateInvoicePdf.mockReset();
    pdfService.generateInvoicePdf.mockImplementation(
      async (payload: { document_number: string }) => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        idleInTxDuringPdf.push(await appConnectionsIdleInTx());
        generated += 1;
        const key = `invoices/${payload.document_number}-${generated}.pdf`;
        return { url: `http://pdf/${key}`, key };
      },
    );
  });
  afterEach(async () => {
    await settleBackgroundTasks();
    vi.restoreAllMocks();
  });

  async function invoiced(slug = 'tenant-a') {
    const { tenant, seed } = await seedInvoicingTenant(slug);
    const api = callerFor(tenant, { id: tenant.userId }, appDb);
    const created = await api.invoices.create({ quoteId: seed.quoteId });
    return { tenant, seed, api, id: created.id, number: created.number };
  }

  it('generates the pdf without holding a transaction, stores it and returns it on the detail', async () => {
    const { api, id, number } = await invoiced();
    await testDb.update(appSettings).set({ invoiceNotes: 'Not a tax document' });

    const detail = await api.invoices.generatePdf({ id });

    expect(pdfService.generateInvoicePdf).toHaveBeenCalledOnce();
    expect(idleInTxDuringPdf).toEqual([0]);
    const [payload] = pdfService.generateInvoicePdf.mock.calls[0]! as [InvoicePdfRequest];
    expect(payload).toMatchObject({
      template: 'invoice',
      document_number: number,
      notes: 'Not a tax document',
    });
    expect(detail.pdfUrl).toBe(`http://pdf/invoices/${number}-1.pdf`);
    expect(await pdfRow(id)).toMatchObject({
      pdfUrl: `http://pdf/invoices/${number}-1.pdf`,
      pdfKey: `invoices/${number}-1.pdf`,
    });
    expect((await pdfRow(id)).pdfGeneratedAt).toBeInstanceOf(Date);
  });

  it('reuses the stored pdf, and regenerating replaces it', async () => {
    const { api, id, number } = await invoiced();
    await api.invoices.generatePdf({ id });
    const again = await api.invoices.generatePdf({ id });
    expect(pdfService.generateInvoicePdf).toHaveBeenCalledOnce();
    expect(again.pdfUrl).toBe(`http://pdf/invoices/${number}-1.pdf`);

    const regenerated = await api.invoices.regeneratePdf({ id });
    expect(pdfService.generateInvoicePdf).toHaveBeenCalledTimes(2);
    expect(regenerated.pdfUrl).toBe(`http://pdf/invoices/${number}-2.pdf`);
    expect((await pdfRow(id)).pdfKey).toBe(`invoices/${number}-2.pdf`);
  });

  it('refuses a voided invoice, even one that already has a pdf, and never exposes its file', async () => {
    const { api, id } = await invoiced();
    await api.invoices.generatePdf({ id });
    await api.invoices.void({ id, reason: 'x' });
    pdfService.generateInvoicePdf.mockClear();

    for (const call of [api.invoices.generatePdf, api.invoices.regeneratePdf])
      await expect(call({ id })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        cause: { code: 'INVOICE_PDF_NOT_ALLOWED' },
      });
    expect(pdfService.generateInvoicePdf).not.toHaveBeenCalled();
    expect((await api.invoices.getById({ id })).pdfUrl).toBeNull();
  });

  it('leaves the invoice untouched when the pdf service fails, and lets the user retry', async () => {
    const { api, id } = await invoiced();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    pdfService.generateInvoicePdf.mockRejectedValueOnce(new Error('pdf down'));

    await expect(api.invoices.generatePdf({ id })).rejects.toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      cause: { code: 'INVOICE_PDF_GENERATION_FAILED' },
    });
    expect(await pdfRow(id)).toEqual({ pdfUrl: null, pdfKey: null, pdfGeneratedAt: null });

    await expect(api.invoices.generatePdf({ id })).resolves.toMatchObject({ id });
    expect((await pdfRow(id)).pdfUrl).not.toBeNull();
  });

  it('does not reach an invoice of another organization', async () => {
    const { api } = await invoiced('tenant-a');
    const { id: foreignId } = await invoiced('tenant-b');
    await expect(api.invoices.generatePdf({ id: foreignId })).rejects.toMatchObject(notFound);
    await expect(api.invoices.regeneratePdf({ id: foreignId })).rejects.toMatchObject(notFound);
    expect(pdfService.generateInvoicePdf).not.toHaveBeenCalled();
    expect((await pdfRow(foreignId)).pdfUrl).toBeNull();
  });

  it('limits an own-scope reader to their invoices, and regenerating needs its own permission', async () => {
    const { tenant, id } = await invoiced();
    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [
      [RESOURCES.QUOTE, ACTIONS.READ, 'own'],
      [RESOURCES.INVOICE, ACTIONS.READ, 'own'],
    ]);
    const mine = callerFor(tenant, me, appDb).invoices;
    await expect(mine.generatePdf({ id })).rejects.toMatchObject(notFound);
    await expect(mine.regeneratePdf({ id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(pdfService.generateInvoicePdf).not.toHaveBeenCalled();
  });

  it('does not let regenerating reach more invoices than reading does', async () => {
    const { tenant, id } = await invoiced();
    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [
      [RESOURCES.INVOICE, ACTIONS.READ, 'own'],
      [RESOURCES.INVOICE, ACTIONS.REGENERATE_PDF, 'all'],
    ]);
    await expect(callerFor(tenant, me, appDb).invoices.regeneratePdf({ id })).rejects.toMatchObject(
      notFound,
    );
    expect(pdfService.generateInvoicePdf).not.toHaveBeenCalled();
  });

  it('is rejected while the invoicing module is off', async () => {
    const { tenant, api, id } = await invoiced();
    await testDb
      .update(tenantFeatures)
      .set({ enabled: false })
      .where(
        and(eq(tenantFeatures.tenantId, tenant.id), eq(tenantFeatures.featureKey, 'invoicing')),
      );
    clearFeatureCache(tenant.id);
    await expect(api.invoices.generatePdf({ id })).rejects.toMatchObject({
      cause: { code: 'FEATURE_NOT_ENABLED' },
    });
    expect(pdfService.generateInvoicePdf).not.toHaveBeenCalled();
  });
});
