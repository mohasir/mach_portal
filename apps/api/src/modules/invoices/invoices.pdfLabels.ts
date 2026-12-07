import type { BrandLocale, PaymentMethodFieldKey } from '@repo/schemas';

// Names of the payment method data as the client reads them on the invoice.
export const PAYMENT_FIELD_LABELS: Record<BrandLocale, Record<PaymentMethodFieldKey, string>> = {
  en: {
    bankName: 'Bank',
    holder: 'Account holder',
    accountNumber: 'Account number',
    accountType: 'Account type',
    currency: 'Currency',
    interbankCode: 'Interbank code',
    iban: 'IBAN',
    swift: 'SWIFT / BIC',
    service: 'Service',
    contact: 'Phone or email',
    paymentLink: 'Payment link',
    payableTo: 'Payable to',
  },
  es: {
    bankName: 'Banco',
    holder: 'Titular',
    accountNumber: 'Número de cuenta',
    accountType: 'Tipo de cuenta',
    currency: 'Moneda',
    interbankCode: 'Código interbancario',
    iban: 'IBAN',
    swift: 'SWIFT / BIC',
    service: 'Servicio',
    contact: 'Teléfono o correo',
    paymentLink: 'Enlace de pago',
    payableTo: 'A nombre de',
  },
};
