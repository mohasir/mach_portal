import { TRPCError } from '@trpc/server';
import type { TenantRunner, Tx } from '../../db';
import { AppError, ErrorCodes } from '../../lib/errors';
import { generateInvoicePdf } from '../../lib/pdfService/client';
import type { InvoicesRepository } from './invoices.repository';
import { buildInvoicePdfPayload } from './invoices.pdf';
import type { InvoicePdfContextRepository } from './invoices.pdfContext';
import { invoiceDetailResource } from './invoices.resource';

export type InvoicePdfRepositories = {
  invoices: InvoicesRepository;
  context: InvoicePdfContextRepository;
};

const notFound = () =>
  new TRPCError({ code: 'NOT_FOUND', cause: new AppError(ErrorCodes.invoice.NOT_FOUND) });
const notAllowed = () =>
  new TRPCError({ code: 'BAD_REQUEST', cause: new AppError(ErrorCodes.invoice.PDF_NOT_ALLOWED) });

// Holds no connection while the PDF service works: the reads and the final write each run in a
// short tenant transaction of their own, with repositories built on that transaction.
export class InvoicePdfGenerator {
  constructor(
    private runInTenant: TenantRunner,
    private repositoriesFor: (tx: Tx) => InvoicePdfRepositories,
  ) {}

  async generate(
    id: string,
    ownerId?: string,
    options: { force?: boolean } = {},
  ): Promise<ReturnType<typeof invoiceDetailResource>> {
    const source = await this.runInTenant(async (tx) => {
      const repos = this.repositoriesFor(tx);
      const found = await repos.invoices.findById(id, ownerId);
      if (!found) throw notFound();
      if (found.row.storedStatus === 'voided') throw notAllowed();
      if (found.row.pdfUrl && !options.force) {
        return { kind: 'stored', detail: invoiceDetailResource(found.row, found.lines) } as const;
      }
      const context = await repos.context.load();
      return {
        kind: 'build',
        payload: buildInvoicePdfPayload(found.row, found.lines, context),
      } as const;
    });
    if (source.kind === 'stored') return source.detail;

    let pdf: { url: string; key: string };
    try {
      pdf = await generateInvoicePdf(source.payload);
    } catch (err) {
      console.error('invoice pdf generation failed', err);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        cause: new AppError(ErrorCodes.invoice.PDF_GENERATION_FAILED),
      });
    }

    return this.runInTenant(async (tx) => {
      const repos = this.repositoriesFor(tx);
      if (!(await repos.invoices.setPdfInfo(id, pdf))) throw notAllowed();
      const found = await repos.invoices.findById(id, ownerId);
      if (!found) throw notFound();
      return invoiceDetailResource(found.row, found.lines);
    });
  }
}
