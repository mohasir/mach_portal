import type { ShortTxCtx, TenantCtx } from '../../core/trpc/tenantCtx';
import type { TenantRunner } from '../../db';
import { paymentsModule } from '../payments/payments.module';
import { quotesModule } from '../quotes/quotes.module';
import { InvoicesRepository } from './invoices.repository';
import { InvoicePdfContextRepository } from './invoices.pdfContext';
import { InvoicePdfGenerator } from './invoices.pdfGenerator';
import { InvoicesService } from './invoices.service';
import { InvoiceSignatureUploader } from './invoices.signature';

// Quote, invoice and payment method ids from `input` are resolved inside the tenant by
// InvoicesRepository before anything references them.
export function invoicesModule(ctx: TenantCtx) {
  return new InvoicesService(
    new InvoicesRepository(ctx.db, ctx.tenantId),
    ctx.features.has('clientTaxData'),
    quotesModule(ctx),
    paymentsModule(ctx),
  );
}

// For guardedShortTxProcedure: no request transaction, every read and write opens its own short
// one. The tenant always comes from the session, never from the input.
export function invoicesPdfModule(ctx: ShortTxCtx) {
  return new InvoicePdfGenerator(ctx.runInTenant, (tx) => ({
    invoices: new InvoicesRepository(tx, ctx.tenantId),
    context: new InvoicePdfContextRepository(tx, ctx.tenantId),
  }));
}

// For the signature upload route, which runs behind guardTenantSession.
export function invoiceSignatureModule(runInTenant: TenantRunner, tenantId: string) {
  return new InvoiceSignatureUploader(
    runInTenant,
    (tx) => new InvoicesRepository(tx, tenantId),
    tenantId,
  );
}
