import { and, eq } from 'drizzle-orm';
import { createPaymentMethodSchema, type CreatePaymentMethodInput } from '@repo/schemas';
import { db } from '../index';
import type { Executor } from '../index';
import { paymentMethods } from '../schema';

export type SeedPaymentMethod = CreatePaymentMethodInput;

export const SEED_PAYMENT_METHODS: SeedPaymentMethod[] = [
  {
    type: 'bank',
    name: 'Transferencia',
    details: {
      bankName: 'Banco Demo',
      holder: 'Demo LLC',
      accountNumber: '000123456789',
      accountType: 'Checking',
      currency: 'USD',
    },
  },
  {
    type: 'wallet',
    name: 'Zelle',
    details: { service: 'Zelle', holder: 'Demo LLC', contact: 'pagos@example.org' },
  },
  { type: 'cash', name: 'Efectivo', details: {} },
  { type: 'card', name: 'Tarjeta', details: { paymentLink: 'https://example.org/pagar' } },
  { type: 'check', name: 'Cheque', details: { payableTo: 'Demo LLC' } },
].map((method) => createPaymentMethodSchema.parse(method));

// Idempotent by name: an existing method of the tenant is left as it is.
export async function seedPaymentMethods(
  tenantId: string,
  methods: SeedPaymentMethod[] = SEED_PAYMENT_METHODS,
  x: Executor = db,
) {
  console.log('🏦 Seeding métodos de pago...');
  for (const [sortOrder, method] of methods.entries()) {
    const [existing] = await x
      .select({ id: paymentMethods.id })
      .from(paymentMethods)
      .where(and(eq(paymentMethods.tenantId, tenantId), eq(paymentMethods.name, method.name)))
      .limit(1);
    if (existing) continue;
    await x.insert(paymentMethods).values({ ...method, sortOrder, tenantId });
  }
}
