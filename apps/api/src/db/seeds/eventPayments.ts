import { and, asc, eq } from 'drizzle-orm';
import { db as defaultDb, type Executor } from '../index';
import {
  events,
  quotePaymentAttachments,
  quotePayments,
  paymentMethods,
  quotes,
  user,
} from '../schema';

function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Deposit ~45 days before the event (matches the real registration flow — clients pay the
// deposit well ahead of the date). Balance only gets seeded for events whose date has already
// passed "today", the same way a real client would only have paid the balance by then.
// Every deposit gets one attachment row with metadata only: the referenced object does not exist.
export async function seedEventPayments(
  tenantId: string,
  creatorEmail: string,
  db: Executor = defaultDb,
) {
  console.log('💵 Seeding pagos de eventos...');

  const [creator] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, creatorEmail))
    .limit(1);
  if (!creator) {
    console.log(`  ⏭️  usuario "${creatorEmail}" no existe, salteando pagos`);
    return;
  }

  const methods = await db
    .select({ id: paymentMethods.id, name: paymentMethods.name, type: paymentMethods.type })
    .from(paymentMethods)
    .where(and(eq(paymentMethods.tenantId, tenantId), eq(paymentMethods.isActive, true)))
    .orderBy(asc(paymentMethods.sortOrder));
  if (methods.length === 0) {
    console.log('  ⏭️  sin métodos de pago, salteando pagos');
    return;
  }

  const rows = await db
    .select({
      eventId: events.id,
      quoteId: events.quoteId,
      eventDate: events.eventDate,
      totalAmount: events.totalAmount,
      depositAmount: quotes.depositAmount,
      quoteNumber: quotes.number,
    })
    .from(events)
    .innerJoin(quotes, and(eq(events.quoteId, quotes.id), eq(quotes.tenantId, tenantId)))
    .where(eq(events.tenantId, tenantId))
    .orderBy(quotes.seq);

  const today = new Date().toISOString().slice(0, 10);
  let methodIndex = 0;
  const nextMethod = () => {
    const method = methods[methodIndex++ % methods.length]!;
    return { paymentMethodId: method.id, methodName: method.name, methodType: method.type };
  };

  // The latest approved quote has not received anything yet, so the demo also shows an approved
  // quote with an open balance and no payments.
  const unpaidQuoteId = rows.at(-1)?.quoteId;

  for (const row of rows) {
    if (!row.eventDate || row.quoteId === unpaidQuoteId) continue;

    const [existing] = await db
      .select({ id: quotePayments.id })
      .from(quotePayments)
      .where(and(eq(quotePayments.tenantId, tenantId), eq(quotePayments.quoteId, row.quoteId)))
      .limit(1);
    if (existing) {
      console.log(`  ⏭️  evento ${row.eventId} ya tiene pagos, salteando`);
      continue;
    }

    const isPast = row.eventDate < today;
    const balance = row.totalAmount - row.depositAmount;

    const paymentRows: (typeof quotePayments.$inferInsert)[] = [
      {
        quoteId: row.quoteId,
        ...nextMethod(),
        amount: row.depositAmount,
        paidAt: addDays(row.eventDate, -45),
        createdById: creator.id,
        tenantId,
      },
    ];
    if (isPast && balance > 0) {
      paymentRows.push({
        quoteId: row.quoteId,
        ...nextMethod(),
        amount: balance,
        paidAt: addDays(row.eventDate, -1),
        createdById: creator.id,
        tenantId,
      });
    }

    const inserted = await db
      .insert(quotePayments)
      .values(paymentRows)
      .returning({ id: quotePayments.id });
    const depositId = inserted[0]!.id;
    const fileName = `comprobante-${row.quoteNumber}.pdf`;
    const key = `tenant/${tenantId}/payments/${depositId}/${fileName}`;
    await db.insert(quotePaymentAttachments).values({
      paymentId: depositId,
      key,
      url: `https://demo.invalid/${key}`,
      fileName,
      mimeType: 'application/pdf',
      size: 48_213,
      createdById: creator.id,
      tenantId,
    });
    await db
      .update(quotes)
      .set({ depositPaid: true, balancePaid: isPast && balance > 0 })
      .where(and(eq(quotes.tenantId, tenantId), eq(quotes.id, row.quoteId)));

    console.log(
      `  ✅ evento ${row.eventId} — ${paymentRows.length} pago(s) (${isPast ? 'saldado' : 'depósito'})`,
    );
  }
}
