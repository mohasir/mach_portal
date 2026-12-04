import { Banknote, CreditCard, Landmark, ReceiptText, Smartphone } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  createPaymentMethodSchema,
  type CreatePaymentMethodInput,
  type PaymentMethodFieldKey,
  type PaymentMethodType,
} from '@repo/schemas';
import type { PaymentMethodFormValues, PaymentMethodItem } from './types';

export const PAYMENT_METHOD_ICONS: Record<PaymentMethodType, LucideIcon> = {
  bank: Landmark,
  wallet: Smartphone,
  cash: Banknote,
  card: CreditCard,
  check: ReceiptText,
};

const MAIN_FIELD: Record<PaymentMethodType, PaymentMethodFieldKey | null> = {
  bank: 'accountNumber',
  wallet: 'contact',
  cash: null,
  card: 'paymentLink',
  check: 'payableTo',
};

export function mainDetail({ type, details }: Pick<PaymentMethodItem, 'type' | 'details'>): string {
  const key = MAIN_FIELD[type];
  return (key && details[key]) || '';
}

export function moveId(ids: readonly string[], id: string, offset: -1 | 1): string[] {
  const next = [...ids];
  const from = next.indexOf(id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export function toPaymentMethodFormValues(method?: PaymentMethodItem): PaymentMethodFormValues {
  if (!method) return { type: 'bank', details: {} };
  return {
    type: method.type,
    name: method.name,
    details: { ...method.details },
    notes: method.notes ?? undefined,
  };
}

export function toPaymentMethodInput(values: PaymentMethodFormValues): CreatePaymentMethodInput {
  return createPaymentMethodSchema.parse({ ...values, details: values.details ?? {} });
}
