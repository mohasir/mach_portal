import { and, asc, eq, sql } from 'drizzle-orm';
import { QUOTE_STAGE } from '@repo/schemas';
import { InvoicesRepository } from '../../modules/invoices/invoices.repository';
import { db as defaultDb, type Executor } from '../index';
import { invoices, paymentMethods, quotePayments, quotes, user } from '../schema';

// Invoices go through the repository's emission, so numbers, the frozen copy and the number
// sequence are the ones the app produces. One invoice per state a quote can show: paid, partial,
// issued (nothing paid yet) and voided.
export async function seedInvoices(
  tenantId: string,
  creatorEmail: string,
  db: Executor = defaultDb,
) {
  console.log('🧾 Seeding facturas...');

  const [existing] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(eq(invoices.tenantId, tenantId))
    .limit(1);
  if (existing) {
    console.log('  ⏭️  ya hay facturas, salteando');
    return;
  }

  const [creator] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, creatorEmail))
    .limit(1);
  if (!creator) {
    console.log(`  ⏭️  usuario "${creatorEmail}" no existe, salteando facturas`);
    return;
  }

  const [method] = await db
    .select({ id: paymentMethods.id })
    .from(paymentMethods)
    .where(and(eq(paymentMethods.tenantId, tenantId), eq(paymentMethods.isActive, true)))
    .orderBy(asc(paymentMethods.sortOrder))
    .limit(1);

  const candidates = await db
    .select({
      id: quotes.id,
      total: quotes.total,
      paid: sql<number>`coalesce(sum(${quotePayments.amount}), 0)::int`,
    })
    .from(quotes)
    .leftJoin(quotePayments, eq(quotePayments.quoteId, quotes.id))
    .where(
      and(
        eq(quotes.tenantId, tenantId),
        eq(quotes.stageId, QUOTE_STAGE.CONFIRMED),
        sql`${quotes.total} > 0`,
      ),
    )
    .groupBy(quotes.id)
    .orderBy(quotes.seq);

  const paid = candidates.find((q) => q.paid >= q.total);
  const partial = candidates.find((q) => q.paid > 0 && q.paid < q.total);
  const unpaid = candidates.find((q) => q.paid === 0);
  const voided = candidates.find((q) => ![paid, partial, unpaid].includes(q));
  const picks = [paid, partial, unpaid, voided];
  if (picks.some((q) => !q)) {
    console.log('  ⏭️  faltan cotizaciones aprobadas para cubrir los estados, salteando facturas');
    return;
  }

  const repo = new InvoicesRepository(db, tenantId);
  for (const [index, quote] of picks.entries()) {
    const result = await repo.emit(quote!.id, {
      userId: creator.id,
      paymentMethodId: method?.id,
      includeDocument: true,
    });
    if (typeof result === 'string') throw new Error(`Seed invoice failed: ${result}`);
    if (index === 3) await repo.void(result.id, 'Emitida por error (demo)', creator.id);
    console.log(`  ✅ ${result.number}${index === 3 ? ' (anulada)' : ''}`);
  }
}
