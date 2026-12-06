import type { PaymentMethodType } from '@repo/schemas';

export type PaymentStatus = 'pending' | 'partial' | 'paid';

export const derivePaymentStatus = (total: number, totalPaid: number): PaymentStatus =>
  totalPaid <= 0 ? 'pending' : totalPaid >= total ? 'paid' : 'partial';

// Stored on the quote so lists and the board can read them without summing payments.
export const derivePaidFlags = (
  totalPaid: number,
  quote: { depositAmount: number; total: number },
) => ({
  depositPaid: totalPaid > 0 && totalPaid >= quote.depositAmount,
  balancePaid: totalPaid > 0 && totalPaid >= quote.total,
});

export type PaymentRow = {
  id: string;
  methodId: string | null;
  methodName: string;
  methodType: PaymentMethodType;
  amount: number;
  paidAt: string;
  reference: string | null;
  notes: string | null;
  createdByName: string | null;
  createdAt: Date;
};

export type PaymentAttachmentRow = {
  id: string;
  paymentId: string;
  key: string;
  url: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdByName: string | null;
  createdAt: Date;
};

export const paymentAttachmentResource = (row: PaymentAttachmentRow) => ({
  id: row.id,
  url: row.url,
  fileName: row.fileName,
  mimeType: row.mimeType,
  size: row.size,
  createdByName: row.createdByName,
  createdAt: row.createdAt,
});
export type PaymentAttachmentResource = ReturnType<typeof paymentAttachmentResource>;

export const quotePaymentsResource = (
  total: number,
  paymentRows: PaymentRow[],
  attachmentRows: PaymentAttachmentRow[],
) => {
  const totalPaid = paymentRows.reduce((sum, p) => sum + p.amount, 0);
  return {
    payments: paymentRows.map((payment) => ({
      ...payment,
      attachments: attachmentRows
        .filter((a) => a.paymentId === payment.id)
        .map(paymentAttachmentResource),
    })),
    totalPaid,
    total,
    paymentStatus: derivePaymentStatus(total, totalPaid),
  };
};
export type QuotePaymentsResource = ReturnType<typeof quotePaymentsResource>;

export type PaymentListRow = {
  id: string;
  quoteId: string;
  quoteNumber: string;
  eventId: string | null;
  eventDate: string | null;
  clientName: string;
  eventTypeName: string | null;
  methodId: string | null;
  methodName: string;
  methodType: PaymentMethodType;
  amount: number;
  paidAt: string;
  reference: string | null;
  createdByName: string | null;
};

export const paymentListItemResource = (row: PaymentListRow) => ({ ...row });
export const paymentCollectionResource = (rows: PaymentListRow[]) =>
  rows.map(paymentListItemResource);
export type PaymentListItemResource = ReturnType<typeof paymentListItemResource>;

export type PaymentIncomeRow = {
  period: string;
  totalAmount: number;
  count: number;
};

export const paymentIncomeItemResource = (row: PaymentIncomeRow) => ({ ...row });
export type PaymentIncomeItemResource = ReturnType<typeof paymentIncomeItemResource>;
