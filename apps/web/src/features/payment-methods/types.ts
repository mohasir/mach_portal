import type { PaymentMethodDetails, PaymentMethodType } from '@repo/schemas';
import type { RouterOutputs } from '@/lib/trpc/types';

/** Payment method inferred from the tRPC router output. */
export type PaymentMethodItem = RouterOutputs['paymentMethods']['list'][number];

export interface PaymentMethodFormValues {
  type: PaymentMethodType;
  name?: string;
  details?: PaymentMethodDetails;
  notes?: string;
}
