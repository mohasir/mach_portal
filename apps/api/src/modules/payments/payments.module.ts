import type { TenantCtx } from '../../core/trpc/tenantCtx';
import type { TenantRunner } from '../../db';
import { PaymentAttachmentUploader } from './payments.attachments.service';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';

// Quote, payment, attachment and method ids from `input` are resolved inside the tenant by
// PaymentsRepository before anything references them.
export function paymentsModule(ctx: TenantCtx) {
  return new PaymentsService(new PaymentsRepository(ctx.db, ctx.tenantId), ctx.afterCommit);
}

// No request transaction: each phase of the upload opens its own short one through `runInTenant`.
export function paymentAttachmentsModule(runInTenant: TenantRunner, tenantId: string) {
  return new PaymentAttachmentUploader(runInTenant, (tx) => new PaymentsRepository(tx, tenantId));
}
