import { z } from 'zod';
import { optionalText, pastOrTodayDate } from './fields';
import { listQuerySchema } from './pagination';
import { paymentMethodTypeSchema } from './paymentMethods';

export const paymentsListQuerySchema = listQuerySchema.extend({
  sortBy: z.enum(['paidAt', 'amount', 'createdAt']).default('paidAt'),
  dateFrom: z.iso.date().optional(),
  dateTo: z.iso.date().optional(),
  // Each list matches any of its values; capped so a crafted request can't build a huge IN (...).
  clientIds: z.array(z.uuid()).max(100).optional(),
  eventTypeIds: z.array(z.uuid()).max(100).optional(),
  methodIds: z.array(z.uuid()).max(100).optional(),
  // Payments recorded without a catalog method keep only a type.
  methodTypes: z.array(paymentMethodTypeSchema).max(100).optional(),
});
export type PaymentsListQuery = z.infer<typeof paymentsListQuerySchema>;

export const paymentsIncomeGroupBySchema = z.enum(['week', 'month', 'year']);
export type PaymentsIncomeGroupBy = z.infer<typeof paymentsIncomeGroupBySchema>;

export const paymentsIncomeQuerySchema = z.object({
  dateFrom: z.iso.date().optional(),
  dateTo: z.iso.date().optional(),
  groupBy: paymentsIncomeGroupBySchema.default('month'),
});
export type PaymentsIncomeQuery = z.infer<typeof paymentsIncomeQuerySchema>;

export const registerPaymentSchema = z.object({
  paymentMethodId: z.uuid(),
  amount: z.number().int().positive('events.validation.amountRequired'),
  // A payment records money already received, so it can't be dated in the future.
  paidAt: pastOrTodayDate('events.validation.paidAtFuture'),
  reference: optionalText(120),
  notes: optionalText(500),
});
export type RegisterPaymentInput = z.infer<typeof registerPaymentSchema>;

export const removePaymentSchema = z.object({
  quoteId: z.uuid(),
  paymentId: z.uuid(),
});
export type RemovePaymentInput = z.infer<typeof removePaymentSchema>;

export const removePaymentAttachmentSchema = z.object({
  quoteId: z.uuid(),
  attachmentId: z.uuid(),
});
export type RemovePaymentAttachmentInput = z.infer<typeof removePaymentAttachmentSchema>;
