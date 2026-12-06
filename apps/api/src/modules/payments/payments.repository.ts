import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  QUOTE_STAGE,
  type PaymentsIncomeQuery,
  type PaymentsListQuery,
  type RegisterPaymentInput,
} from '@repo/schemas';
import type { Executor } from '../../db';
import {
  clients,
  eventHistory,
  events,
  eventTypes,
  quotePaymentAttachments,
  quotePayments,
  quotes,
  user,
} from '../../db/schema';
import { tenantEq } from '../../lib/tenancy/tenantEq';
import { resolvePagination } from '../../lib/utils/pagination';
import { containsPattern } from '../../lib/utils/search';
import { PaymentMethodsRepository } from '../paymentMethods/paymentMethods.repository';
import { derivePaidFlags } from './payments.resource';

type Tx = Pick<Executor, 'select' | 'insert' | 'update' | 'delete'>;
type AttachmentInsert = Omit<typeof quotePaymentAttachments.$inferInsert, 'tenantId'>;

const sortColumns = {
  paidAt: quotePayments.paidAt,
  amount: quotePayments.amount,
  createdAt: quotePayments.createdAt,
} as const;

export class PaymentsRepository {
  constructor(
    private db: Executor,
    readonly tenantId: string,
  ) {}

  // Every joined tenant table is matched inside its own ON clause: a payment whose quote or
  // client belongs to another tenant is dropped, and a foreign event reads as no event.
  private quoteJoin() {
    return and(eq(quotePayments.quoteId, quotes.id), tenantEq(quotes, this.tenantId));
  }

  private clientJoin() {
    return and(eq(quotes.clientId, clients.id), tenantEq(clients, this.tenantId));
  }

  private eventJoin() {
    return and(eq(events.quoteId, quotes.id), tenantEq(events, this.tenantId));
  }

  private ownerFilter(ownerId?: string): SQL | undefined {
    return ownerId
      ? or(eq(quotes.createdById, ownerId), eq(quotes.assignedToId, ownerId))
      : undefined;
  }

  private baseSelect() {
    return this.db
      .select({
        id: quotePayments.id,
        quoteId: quotes.id,
        quoteNumber: quotes.number,
        eventId: events.id,
        eventDate: events.eventDate,
        clientName: clients.fullName,
        eventTypeName: eventTypes.name,
        methodId: quotePayments.paymentMethodId,
        methodName: quotePayments.methodName,
        methodType: quotePayments.methodType,
        amount: quotePayments.amount,
        paidAt: quotePayments.paidAt,
        reference: quotePayments.reference,
        createdByName: user.name,
      })
      .from(quotePayments)
      .innerJoin(quotes, this.quoteJoin())
      .innerJoin(clients, this.clientJoin())
      .leftJoin(events, this.eventJoin())
      .leftJoin(
        eventTypes,
        and(eq(events.eventTypeId, eventTypes.id), tenantEq(eventTypes, this.tenantId)),
      )
      .leftJoin(user, eq(quotePayments.createdById, user.id));
  }

  async findPaginated(query: PaymentsListQuery, ownerId?: string) {
    const {
      search,
      sortBy,
      sortDir,
      dateFrom,
      dateTo,
      clientIds,
      eventTypeIds,
      methodIds,
      methodTypes,
    } = query;

    const where = and(
      tenantEq(quotePayments, this.tenantId),
      isNull(quotes.archivedAt),
      this.ownerFilter(ownerId),
      search ? ilike(clients.fullName, containsPattern(search)) : undefined,
      dateFrom ? gte(quotePayments.paidAt, dateFrom) : undefined,
      dateTo ? lte(quotePayments.paidAt, dateTo) : undefined,
      clientIds?.length ? inArray(quotes.clientId, clientIds) : undefined,
      eventTypeIds?.length ? inArray(events.eventTypeId, eventTypeIds) : undefined,
      or(
        methodIds?.length ? inArray(quotePayments.paymentMethodId, methodIds) : undefined,
        methodTypes?.length
          ? and(
              isNull(quotePayments.paymentMethodId),
              inArray(quotePayments.methodType, methodTypes),
            )
          : undefined,
      ),
    );
    const orderBy = (sortDir === 'asc' ? asc : desc)(sortColumns[sortBy]);
    const { limit, offset, paginate, page, pageSize } = resolvePagination(query);

    const items = await this.baseSelect().where(where).orderBy(orderBy).limit(limit).offset(offset);
    const total = paginate ? await this.countAll(where) : items.length;
    return { items, total, paginate, page, pageSize };
  }

  private async countAll(where: SQL | undefined) {
    const [row] = await this.db
      .select({ value: count() })
      .from(quotePayments)
      .innerJoin(quotes, this.quoteJoin())
      .innerJoin(clients, this.clientJoin())
      .leftJoin(events, this.eventJoin())
      .where(where);
    return row?.value ?? 0;
  }

  findIncome(query: PaymentsIncomeQuery, ownerId?: string) {
    const { dateFrom, dateTo, groupBy } = query;

    const where = and(
      tenantEq(quotePayments, this.tenantId),
      isNull(quotes.archivedAt),
      this.ownerFilter(ownerId),
      dateFrom ? gte(quotePayments.paidAt, dateFrom) : undefined,
      dateTo ? lte(quotePayments.paidAt, dateTo) : undefined,
    );

    return this.db
      .select({
        period:
          sql<string>`to_char(date_trunc(${groupBy}::text, ${quotePayments.paidAt}), 'YYYY-MM-DD')`
            .mapWith(String)
            .as('period'),
        totalAmount: sql<number>`coalesce(sum(${quotePayments.amount}), 0)::int`,
        count: count(),
      })
      .from(quotePayments)
      .innerJoin(quotes, this.quoteJoin())
      .where(where)
      .groupBy(sql`period`)
      .orderBy(sql`period`);
  }

  private quoteWhere(quoteId: string, ownerId?: string) {
    return and(eq(quotes.id, quoteId), tenantEq(quotes, this.tenantId), this.ownerFilter(ownerId));
  }

  private paymentsOfQuote(quoteId: string) {
    return and(eq(quotePayments.quoteId, quoteId), tenantEq(quotePayments, this.tenantId));
  }

  async findQuote(quoteId: string, ownerId?: string) {
    const [row] = await this.db
      .select({
        id: quotes.id,
        total: quotes.total,
        stageId: quotes.stageId,
        archivedAt: quotes.archivedAt,
      })
      .from(quotes)
      .where(this.quoteWhere(quoteId, ownerId))
      .limit(1);
    return row;
  }

  async findByQuote(quoteId: string) {
    const paymentRows = await this.db
      .select({
        id: quotePayments.id,
        methodId: quotePayments.paymentMethodId,
        methodName: quotePayments.methodName,
        methodType: quotePayments.methodType,
        amount: quotePayments.amount,
        paidAt: quotePayments.paidAt,
        reference: quotePayments.reference,
        notes: quotePayments.notes,
        createdByName: user.name,
        createdAt: quotePayments.createdAt,
      })
      .from(quotePayments)
      .leftJoin(user, eq(quotePayments.createdById, user.id))
      .where(this.paymentsOfQuote(quoteId))
      .orderBy(desc(quotePayments.paidAt), desc(quotePayments.createdAt));
    const attachmentRows = paymentRows.length
      ? await this.findAttachments(paymentRows.map((p) => p.id))
      : [];
    return { paymentRows, attachmentRows };
  }

  private findAttachments(paymentIds: string[]) {
    return this.db
      .select({
        id: quotePaymentAttachments.id,
        paymentId: quotePaymentAttachments.paymentId,
        key: quotePaymentAttachments.key,
        url: quotePaymentAttachments.url,
        fileName: quotePaymentAttachments.fileName,
        mimeType: quotePaymentAttachments.mimeType,
        size: quotePaymentAttachments.size,
        createdByName: user.name,
        createdAt: quotePaymentAttachments.createdAt,
      })
      .from(quotePaymentAttachments)
      .leftJoin(user, eq(quotePaymentAttachments.createdById, user.id))
      .where(
        and(
          inArray(quotePaymentAttachments.paymentId, paymentIds),
          tenantEq(quotePaymentAttachments, this.tenantId),
        ),
      )
      .orderBy(desc(quotePaymentAttachments.createdAt));
  }

  // Row lock: payments of one quote are summed and written one at a time, and its total or stage
  // cannot change in between.
  private async lockQuote(tx: Tx, quoteId: string, ownerId?: string) {
    const [quote] = await tx
      .select({
        total: quotes.total,
        depositAmount: quotes.depositAmount,
        stageId: quotes.stageId,
        archivedAt: quotes.archivedAt,
      })
      .from(quotes)
      .where(this.quoteWhere(quoteId, ownerId))
      .for('update');
    if (!quote) return undefined;
    const [event] = await tx
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.quoteId, quoteId), tenantEq(events, this.tenantId)))
      .limit(1);
    return { ...quote, eventId: event?.id };
  }

  private async sumPaid(tx: Pick<Executor, 'select'>, quoteId: string) {
    const [row] = await tx
      .select({ value: sql<number>`coalesce(sum(${quotePayments.amount}), 0)::int` })
      .from(quotePayments)
      .where(this.paymentsOfQuote(quoteId));
    return row?.value ?? 0;
  }

  // Paying is not editing the quote: keeping `updatedAt` leaves its PDF up to date.
  private savePaidFlags(
    tx: Tx,
    quoteId: string,
    totalPaid: number,
    quote: { total: number; depositAmount: number },
  ) {
    return tx
      .update(quotes)
      .set({ ...derivePaidFlags(totalPaid, quote), updatedAt: sql`${quotes.updatedAt}` })
      .where(this.quoteWhere(quoteId));
  }

  register(quoteId: string, data: RegisterPaymentInput, createdById: string, ownerId?: string) {
    return this.db.transaction(async (tx) => {
      const quote = await this.lockQuote(tx, quoteId, ownerId);
      if (!quote) return 'not-found' as const;
      if (quote.archivedAt || quote.stageId !== QUOTE_STAGE.CONFIRMED) {
        return 'quote-not-approved' as const;
      }

      const method = await new PaymentMethodsRepository(tx, this.tenantId).findById(
        data.paymentMethodId,
      );
      if (!method) return 'method-not-found' as const;
      if (!method.isActive) return 'method-inactive' as const;

      const totalPaid = (await this.sumPaid(tx, quoteId)) + data.amount;
      if (totalPaid > quote.total) return 'exceeds-balance' as const;

      const [inserted] = await tx
        .insert(quotePayments)
        .values({
          ...data,
          quoteId,
          methodName: method.name,
          methodType: method.type,
          createdById,
          tenantId: this.tenantId,
        })
        .returning({ id: quotePayments.id });
      await this.savePaidFlags(tx, quoteId, totalPaid, quote);
      if (quote.eventId) {
        await tx.insert(eventHistory).values({
          eventId: quote.eventId,
          type: 'payment_registered',
          data: {
            paymentId: inserted!.id,
            amount: data.amount,
            methodId: method.id,
            methodName: method.name,
          },
          changedById: createdById,
          tenantId: this.tenantId,
        });
      }
      return 'ok' as const;
    });
  }

  // Attachment rows cascade with the payment; their files do not, so the keys are returned.
  remove(quoteId: string, paymentId: string, changedById: string, ownerId?: string) {
    return this.db.transaction(async (tx) => {
      const quote = await this.lockQuote(tx, quoteId, ownerId);
      if (!quote || quote.archivedAt) return undefined;

      const [payment] = await tx
        .select({
          id: quotePayments.id,
          amount: quotePayments.amount,
          methodId: quotePayments.paymentMethodId,
          methodName: quotePayments.methodName,
        })
        .from(quotePayments)
        .where(and(eq(quotePayments.id, paymentId), this.paymentsOfQuote(quoteId)))
        .limit(1);
      if (!payment) return undefined;

      const attachments = await tx
        .select({ key: quotePaymentAttachments.key })
        .from(quotePaymentAttachments)
        .where(
          and(
            eq(quotePaymentAttachments.paymentId, paymentId),
            tenantEq(quotePaymentAttachments, this.tenantId),
          ),
        );
      await tx
        .delete(quotePayments)
        .where(and(eq(quotePayments.id, paymentId), tenantEq(quotePayments, this.tenantId)));
      await this.savePaidFlags(tx, quoteId, await this.sumPaid(tx, quoteId), quote);

      if (quote.eventId) {
        await tx.insert(eventHistory).values({
          eventId: quote.eventId,
          type: 'payment_removed',
          data: {
            paymentId: payment.id,
            amount: payment.amount,
            methodId: payment.methodId,
            methodName: payment.methodName,
          },
          changedById,
          tenantId: this.tenantId,
        });
      }
      return { payment, attachmentKeys: attachments.map((a) => a.key) };
    });
  }

  /** A payment of a quote that is not archived and, with `ownerId`, belongs to that user. */
  async findPaymentById(paymentId: string, ownerId?: string) {
    const [row] = await this.db
      .select({ id: quotePayments.id, quoteId: quotePayments.quoteId })
      .from(quotePayments)
      .innerJoin(quotes, and(eq(quotePayments.quoteId, quotes.id), tenantEq(quotes, this.tenantId)))
      .where(
        and(
          eq(quotePayments.id, paymentId),
          tenantEq(quotePayments, this.tenantId),
          isNull(quotes.archivedAt),
          this.ownerFilter(ownerId),
        ),
      )
      .limit(1);
    return row;
  }

  createAttachment(data: AttachmentInsert) {
    return this.db
      .insert(quotePaymentAttachments)
      .values({ ...data, tenantId: this.tenantId })
      .returning()
      .then((r) => r[0]);
  }

  async deleteAttachment(quoteId: string, attachmentId: string, ownerId?: string) {
    const [row] = await this.db
      .select({ key: quotePaymentAttachments.key, paymentId: quotePaymentAttachments.paymentId })
      .from(quotePaymentAttachments)
      .where(
        and(
          eq(quotePaymentAttachments.id, attachmentId),
          tenantEq(quotePaymentAttachments, this.tenantId),
        ),
      )
      .limit(1);
    if (!row) return undefined;
    const payment = await this.findPaymentById(row.paymentId, ownerId);
    if (payment?.quoteId !== quoteId) return undefined;
    await this.db
      .delete(quotePaymentAttachments)
      .where(
        and(
          eq(quotePaymentAttachments.id, attachmentId),
          tenantEq(quotePaymentAttachments, this.tenantId),
        ),
      );
    return { key: row.key };
  }
}
