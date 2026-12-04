import { paymentMethods } from '../../db/schema';

export const publicPaymentMethodColumns = {
  id: paymentMethods.id,
  type: paymentMethods.type,
  name: paymentMethods.name,
  details: paymentMethods.details,
  notes: paymentMethods.notes,
  isActive: paymentMethods.isActive,
  sortOrder: paymentMethods.sortOrder,
} as const;

export type PublicPaymentMethod = Pick<
  typeof paymentMethods.$inferSelect,
  keyof typeof publicPaymentMethodColumns
>;

export const paymentMethodResource = (row: PublicPaymentMethod) => ({
  id: row.id,
  type: row.type,
  name: row.name,
  details: row.details,
  notes: row.notes,
  isActive: row.isActive,
  sortOrder: row.sortOrder,
});

export const paymentMethodCollectionResource = (rows: PublicPaymentMethod[]) =>
  rows.map(paymentMethodResource);

export type PaymentMethodResource = ReturnType<typeof paymentMethodResource>;
