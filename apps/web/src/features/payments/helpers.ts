import { QUOTE_STAGE, type PaymentMethodType } from '@repo/schemas';
import type { PaymentsFilters, QuotePaymentStatus } from './types';

export const PAYMENT_STATUS_COLORS: Record<QuotePaymentStatus, string> = {
  pending: 'red',
  partial: 'gold',
  paid: 'green',
};

export const showsQuotePayments = ({
  stageId,
  paymentCount,
}: {
  stageId: number;
  paymentCount: number;
}) => stageId === QUOTE_STAGE.CONFIRMED || paymentCount > 0;

export const canRegisterPayment = ({
  stageId,
  isArchived,
  balance,
}: {
  stageId: number;
  isArchived: boolean;
  balance: number;
}) => stageId === QUOTE_STAGE.CONFIRMED && !isArchived && balance > 0;

// Catalog methods and types share one filter chip, so type values carry a prefix.
const TYPE_PREFIX = 'type:';

export const methodTypeChipValue = (type: PaymentMethodType) => `${TYPE_PREFIX}${type}`;

export const toMethodChipValue = ({
  methodIds = [],
  methodTypes = [],
}: Pick<PaymentsFilters, 'methodIds' | 'methodTypes'>) => [
  ...methodIds,
  ...methodTypes.map(methodTypeChipValue),
];

export function fromMethodChipValue(values: string[]) {
  const ids = values.filter((value) => !value.startsWith(TYPE_PREFIX));
  const types = values
    .filter((value) => value.startsWith(TYPE_PREFIX))
    .map((value) => value.slice(TYPE_PREFIX.length) as PaymentMethodType);
  return {
    methodIds: ids.length ? ids : undefined,
    methodTypes: types.length ? types : undefined,
  };
}
