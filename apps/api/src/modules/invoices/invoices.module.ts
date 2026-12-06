import type { TenantCtx } from '../../core/trpc/tenantCtx';
import { paymentsModule } from '../payments/payments.module';
import { quotesModule } from '../quotes/quotes.module';
import { InvoicesRepository } from './invoices.repository';
import { InvoicesService } from './invoices.service';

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
