import type { PaymentMethodType } from '@repo/schemas';
import type { PaymentsFilters } from './types';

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
