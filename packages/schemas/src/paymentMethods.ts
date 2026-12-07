import { z } from 'zod';
import { optionalText } from './fields';

export const PAYMENT_METHOD_TYPES = ['bank', 'wallet', 'cash', 'card', 'check'] as const;
export const paymentMethodTypeSchema = z.enum(PAYMENT_METHOD_TYPES);
export type PaymentMethodType = z.infer<typeof paymentMethodTypeSchema>;

export const PAYMENT_METHOD_NAME_MAX = 60;
export const PAYMENT_METHOD_FIELD_MAX = 120;
export const PAYMENT_METHOD_NOTES_MAX = 300;
const PAYMENT_METHOD_REORDER_MAX = 100;

export type PaymentMethodFieldKey =
  | 'bankName'
  | 'holder'
  | 'accountNumber'
  | 'accountType'
  | 'currency'
  | 'interbankCode'
  | 'iban'
  | 'swift'
  | 'service'
  | 'contact'
  | 'paymentLink'
  | 'payableTo';

export type PaymentMethodDetails = Partial<Record<PaymentMethodFieldKey, string>>;

export interface PaymentMethodField {
  key: PaymentMethodFieldKey;
  required: boolean;
}

const required = (key: PaymentMethodFieldKey): PaymentMethodField => ({ key, required: true });
const optional = (key: PaymentMethodFieldKey): PaymentMethodField => ({ key, required: false });

/** The data each type asks for, in the order it is shown. */
export const PAYMENT_METHOD_FIELDS: Record<PaymentMethodType, readonly PaymentMethodField[]> = {
  bank: [
    required('bankName'),
    required('holder'),
    required('accountNumber'),
    optional('accountType'),
    optional('currency'),
    optional('interbankCode'),
    optional('iban'),
    optional('swift'),
  ],
  wallet: [required('service'), required('holder'), required('contact')],
  cash: [],
  card: [optional('paymentLink')],
  check: [required('payableTo')],
};

const FIELD_REQUIRED = 'paymentMethods.validation.fieldRequired';

function detailsSchema(type: PaymentMethodType) {
  const shape = Object.fromEntries(
    PAYMENT_METHOD_FIELDS[type].map((field) => [
      field.key,
      field.required
        ? z.string(FIELD_REQUIRED).trim().min(1, FIELD_REQUIRED).max(PAYMENT_METHOD_FIELD_MAX)
        : optionalText(PAYMENT_METHOD_FIELD_MAX),
    ]),
  );
  return z
    .object(shape)
    .transform(
      (details) =>
        Object.fromEntries(
          Object.entries(details).filter(([, value]) => value !== undefined),
        ) as PaymentMethodDetails,
    );
}

const variant = <T extends PaymentMethodType>(type: T) =>
  z.object({
    type: z.literal(type),
    name: z
      .string()
      .trim()
      .min(1, 'paymentMethods.validation.nameRequired')
      .max(PAYMENT_METHOD_NAME_MAX),
    details: detailsSchema(type),
    notes: optionalText(PAYMENT_METHOD_NOTES_MAX),
  });

const paymentMethodSchemaByType = z.discriminatedUnion('type', [
  variant('bank'),
  variant('wallet'),
  variant('cash'),
  variant('card'),
  variant('check'),
]);

export const createPaymentMethodSchema = paymentMethodSchemaByType;
export const updatePaymentMethodSchema = paymentMethodSchemaByType;
export type CreatePaymentMethodInput = z.infer<typeof createPaymentMethodSchema>;
export type UpdatePaymentMethodInput = z.infer<typeof updatePaymentMethodSchema>;

export const reorderPaymentMethodsSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(PAYMENT_METHOD_REORDER_MAX),
});
export type ReorderPaymentMethodsInput = z.infer<typeof reorderPaymentMethodsSchema>;
