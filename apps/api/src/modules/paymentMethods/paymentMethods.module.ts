import type { TenantCtx } from '../../core/trpc/tenantCtx';
import { PaymentMethodsRepository } from './paymentMethods.repository';
import { PaymentMethodsService } from './paymentMethods.service';

export function paymentMethodsModule(ctx: TenantCtx) {
  return new PaymentMethodsService(new PaymentMethodsRepository(ctx.db, ctx.tenantId));
}
