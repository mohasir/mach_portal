import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  QUOTE_STAGE,
  type InvoiceSettlement,
  type InvoicesListQuery,
  type UpdateInvoiceSettingsInput,
} from '@repo/schemas';
import type { Executor } from '../../db';
import {
  appSettings,
  clients,
  documentSequences,
  invoiceLines,
  invoices,
  products,
  quoteCharges,
  quoteLines,
  quotePayments,
  quotes,
  unitsOfMeasure,
} from '../../db/schema';
import { tenantEq } from '../../lib/tenancy/tenantEq';
import { resolvePagination } from '../../lib/utils/pagination';
import { containsPattern } from '../../lib/utils/search';
import { PaymentMethodsRepository } from '../paymentMethods/paymentMethods.repository';

const INVOICE_TYPE = 'invoice';
export const DEFAULT_INVOICE_PREFIX = 'INV';

const sortColumns = {
  issuedAt: invoices.issuedAt,
  total: invoices.total,
  number: invoices.number,
} as const;

export interface EmitOptions {
  userId: string;
  paymentMethodId?: string;
  // Restricts the quote to those created by or assigned to this user.
  ownerId?: string;
  // The tax document of the client is only copied while the client tax data add-on is on.
  includeDocument: boolean;
}

export class InvoicesRepository {
  constructor(
    private db: Executor,
    readonly tenantId: string,
  ) {}

  private ownerFilter(ownerId?: string): SQL | undefined {
    return ownerId
      ? or(eq(quotes.createdById, ownerId), eq(quotes.assignedToId, ownerId))
      : undefined;
  }

  // Takes the next number of the tenant inside the caller's transaction. The upsert locks the
  // sequence row until commit, so numbers are handed out one at a time and a rollback gives its
  // number back.
  private async nextNumber(tx: Pick<Executor, 'insert'>) {
    const [row] = await tx
      .insert(documentSequences)
      .values({
        tenantId: this.tenantId,
        documentType: INVOICE_TYPE,
        prefix: DEFAULT_INVOICE_PREFIX,
        nextValue: 2,
      })
      .onConflictDoUpdate({
        target: [documentSequences.tenantId, documentSequences.documentType],
        set: { nextValue: sql`${documentSequences.nextValue} + 1` },
        setWhere: tenantEq(documentSequences, this.tenantId),
      })
      .returning({ nextValue: documentSequences.nextValue, prefix: documentSequences.prefix });
    const seq = row!.nextValue - 1;
    return { seq, prefix: row!.prefix, number: `${row!.prefix}-${String(seq).padStart(6, '0')}` };
  }

  // What the quote has been paid, summed per invoice row so lists can filter by the derived status.
  private paidExpr() {
    return sql<number>`(select coalesce(sum(${quotePayments.amount}), 0)::int from ${quotePayments}
      where ${quotePayments.quoteId} = ${invoices.quoteId}
        and ${quotePayments.tenantId} = ${this.tenantId})`;
  }

  private statusExpr() {
    const paid = this.paidExpr();
    return sql<string>`case
      when ${invoices.status} = 'voided' then 'voided'
      when ${paid} > 0 and ${paid} >= ${invoices.total} then 'paid'
      when ${paid} > 0 then 'partial'
      else 'issued' end`;
  }

  private quoteJoin() {
    return and(eq(invoices.quoteId, quotes.id), tenantEq(quotes, this.tenantId));
  }

  private clientJoin() {
    return and(eq(quotes.clientId, clients.id), tenantEq(clients, this.tenantId));
  }

  async findPaginated(query: InvoicesListQuery, ownerId?: string) {
    const { search, sortBy, sortDir, status, dateFrom, dateTo, clientIds } = query;
    const where = and(
      tenantEq(invoices, this.tenantId),
      this.ownerFilter(ownerId),
      status ? sql`${this.statusExpr()} = ${status}` : undefined,
      dateFrom ? gte(invoices.issuedAt, new Date(`${dateFrom}T00:00:00`)) : undefined,
      dateTo ? lt(invoices.issuedAt, nextDay(dateTo)) : undefined,
      clientIds?.length ? inArray(quotes.clientId, clientIds) : undefined,
      search
        ? or(
            ilike(invoices.number, containsPattern(search)),
            ilike(invoices.clientName, containsPattern(search)),
          )
        : undefined,
    );
    const orderBy = (sortDir === 'asc' ? asc : desc)(sortColumns[sortBy]);
    const { limit, offset, paginate, page, pageSize } = resolvePagination(query);

    const items = await this.db
      .select({
        id: invoices.id,
        number: invoices.number,
        quoteId: invoices.quoteId,
        quoteNumber: quotes.number,
        clientName: invoices.clientName,
        issuedAt: invoices.issuedAt,
        total: invoices.total,
        storedStatus: invoices.status,
        totalPaid: this.paidExpr(),
      })
      .from(invoices)
      .innerJoin(quotes, this.quoteJoin())
      .where(where)
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);
    let total = items.length;
    if (paginate) {
      const [row] = await this.db
        .select({ value: count() })
        .from(invoices)
        .innerJoin(quotes, this.quoteJoin())
        .where(where);
      total = row?.value ?? 0;
    }
    return { items, total, paginate, page, pageSize };
  }

  async findById(id: string, ownerId?: string) {
    const [row] = await this.db
      .select({
        id: invoices.id,
        number: invoices.number,
        quoteId: invoices.quoteId,
        quoteNumber: quotes.number,
        clientName: invoices.clientName,
        issuedAt: invoices.issuedAt,
        total: invoices.total,
        storedStatus: invoices.status,
        totalPaid: this.paidExpr(),
        subtotal: invoices.subtotal,
        discountAmount: invoices.discountAmount,
        taxAmount: invoices.taxAmount,
        clientType: invoices.clientType,
        documentType: invoices.documentType,
        documentNumber: invoices.documentNumber,
        clientEmail: invoices.clientEmail,
        clientPhone: invoices.clientPhone,
        clientAddress: invoices.clientAddress,
        paymentMethodName: invoices.paymentMethodName,
        paymentMethodType: invoices.paymentMethodType,
        paymentMethodDetails: invoices.paymentMethodDetails,
        voidedAt: invoices.voidedAt,
        voidReason: invoices.voidReason,
        pdfUrl: invoices.pdfUrl,
        pdfKey: invoices.pdfKey,
        pdfGeneratedAt: invoices.pdfGeneratedAt,
      })
      .from(invoices)
      .innerJoin(quotes, this.quoteJoin())
      .where(and(eq(invoices.id, id), tenantEq(invoices, this.tenantId), this.ownerFilter(ownerId)))
      .limit(1);
    if (!row) return undefined;
    const lines = await this.db
      .select({
        kind: invoiceLines.kind,
        name: invoiceLines.name,
        unitName: invoiceLines.unitName,
        quantity: invoiceLines.quantity,
        amount: invoiceLines.amount,
        taxRate: invoiceLines.taxRate,
        taxAmount: invoiceLines.taxAmount,
        periodType: invoiceLines.periodType,
        periodStart: invoiceLines.periodStart,
      })
      .from(invoiceLines)
      .where(and(eq(invoiceLines.invoiceId, id), tenantEq(invoiceLines, this.tenantId)))
      .orderBy(asc(invoiceLines.sortOrder));
    return { row, lines };
  }

  // Never writes to a voided invoice: its file is not handed out any more.
  async setPdfInfo(id: string, { url, key }: { url: string; key: string }) {
    const updated = await this.db
      .update(invoices)
      .set({ pdfUrl: url, pdfKey: key, pdfGeneratedAt: new Date() })
      .where(
        and(eq(invoices.id, id), tenantEq(invoices, this.tenantId), ne(invoices.status, 'voided')),
      )
      .returning({ id: invoices.id });
    return updated.length > 0;
  }

  async findActiveByQuote(quoteId: string, ownerId?: string) {
    const [row] = await this.db
      .select({ id: invoices.id, number: invoices.number })
      .from(invoices)
      .innerJoin(quotes, this.quoteJoin())
      .where(
        and(
          eq(invoices.quoteId, quoteId),
          tenantEq(invoices, this.tenantId),
          ne(invoices.status, 'voided'),
          this.ownerFilter(ownerId),
        ),
      )
      .limit(1);
    return row;
  }

  /** Resolves a payment method of the tenant before anything is written that depends on it. */
  async paymentMethodState(id: string) {
    const method = await new PaymentMethodsRepository(this.db, this.tenantId).findById(id);
    if (!method) return 'not-found' as const;
    return method.isActive ? ('ok' as const) : ('inactive' as const);
  }

  async findSettings() {
    const [[sequence], [app]] = await Promise.all([
      this.db
        .select({ prefix: documentSequences.prefix })
        .from(documentSequences)
        .where(
          and(
            tenantEq(documentSequences, this.tenantId),
            eq(documentSequences.documentType, INVOICE_TYPE),
          ),
        )
        .limit(1),
      this.db
        .select({
          settlement: appSettings.invoiceSettlement,
          notes: appSettings.invoiceNotes,
          signatureUrl: appSettings.invoiceSignatureUrl,
          signatureName: appSettings.invoiceSignatureName,
          signatureTitle: appSettings.invoiceSignatureTitle,
        })
        .from(appSettings)
        .where(tenantEq(appSettings, this.tenantId))
        .limit(1),
    ]);
    return {
      prefix: sequence?.prefix ?? DEFAULT_INVOICE_PREFIX,
      settlement: (app?.settlement ?? 'ask') as InvoiceSettlement,
      notes: app?.notes ?? '',
      signatureUrl: app?.signatureUrl ?? null,
      signatureName: app?.signatureName ?? '',
      signatureTitle: app?.signatureTitle ?? '',
    };
  }

  // Returns the key of the file it replaced, so the caller can delete it once this commits.
  async replaceSignature(signature: { url: string; key: string } | null) {
    const [current] = await this.db
      .select({ key: appSettings.invoiceSignatureKey })
      .from(appSettings)
      .where(tenantEq(appSettings, this.tenantId))
      .for('update');
    if (!current) return 'not-found' as const;
    await this.db
      .update(appSettings)
      .set({
        invoiceSignatureUrl: signature?.url ?? null,
        invoiceSignatureKey: signature?.key ?? null,
      })
      .where(tenantEq(appSettings, this.tenantId));
    return { previousKey: current.key };
  }

  updateSettings({ prefix, settlement, notes, ...signer }: UpdateInvoiceSettingsInput) {
    return this.db.transaction(async (tx) => {
      const updated = await tx
        .update(appSettings)
        .set({
          invoiceSettlement: settlement,
          invoiceNotes: notes || null,
          invoiceSignatureName: signer.signatureName || null,
          invoiceSignatureTitle: signer.signatureTitle || null,
        })
        .where(tenantEq(appSettings, this.tenantId))
        .returning({ tenantId: appSettings.tenantId });
      if (updated.length === 0) return 'not-found' as const;
      await tx
        .insert(documentSequences)
        .values({ tenantId: this.tenantId, documentType: INVOICE_TYPE, prefix, nextValue: 1 })
        .onConflictDoUpdate({
          target: [documentSequences.tenantId, documentSequences.documentType],
          set: { prefix },
          setWhere: tenantEq(documentSequences, this.tenantId),
        });
      return 'ok' as const;
    });
  }

  emit(quoteId: string, options: EmitOptions) {
    return this.db.transaction(async (tx) => {
      // Locked so a cancellation or another emission of the same quote waits for this one.
      const [quote] = await tx
        .select({
          id: quotes.id,
          clientId: quotes.clientId,
          stageId: quotes.stageId,
          archivedAt: quotes.archivedAt,
          subtotal: quotes.subtotal,
          discountAmount: quotes.discountAmount,
          taxAmount: quotes.taxAmount,
          total: quotes.total,
        })
        .from(quotes)
        .where(
          and(
            eq(quotes.id, quoteId),
            tenantEq(quotes, this.tenantId),
            this.ownerFilter(options.ownerId),
          ),
        )
        .for('update');
      if (!quote) return 'not-found' as const;
      if (quote.archivedAt || quote.stageId !== QUOTE_STAGE.CONFIRMED) {
        return 'quote-not-approved' as const;
      }

      const [active] = await tx
        .select({ id: invoices.id })
        .from(invoices)
        .where(
          and(
            eq(invoices.quoteId, quoteId),
            tenantEq(invoices, this.tenantId),
            ne(invoices.status, 'voided'),
          ),
        )
        .limit(1);
      if (active) return 'already-invoiced' as const;

      let method;
      if (options.paymentMethodId) {
        method = await new PaymentMethodsRepository(tx, this.tenantId).findById(
          options.paymentMethodId,
        );
        if (!method) return 'method-not-found' as const;
        if (!method.isActive) return 'method-inactive' as const;
      }

      const [client] = await tx
        .select({
          name: clients.fullName,
          type: clients.clientType,
          documentType: clients.documentType,
          documentNumber: clients.documentNumber,
          email: clients.email,
          phone: clients.phone,
          address: clients.address,
        })
        .from(clients)
        .where(and(eq(clients.id, quote.clientId), tenantEq(clients, this.tenantId)))
        .limit(1);
      const lines = await tx
        .select({
          name: products.name,
          unitName: unitsOfMeasure.code,
          quantity: quoteLines.quantity,
          amount: quoteLines.subtotal,
          taxRate: quoteLines.taxRate,
          taxAmount: quoteLines.taxAmount,
          periodType: quoteLines.periodType,
          periodStart: quoteLines.periodStart,
        })
        .from(quoteLines)
        .innerJoin(
          products,
          and(eq(quoteLines.productId, products.id), tenantEq(products, this.tenantId)),
        )
        .innerJoin(
          unitsOfMeasure,
          and(eq(quoteLines.uomId, unitsOfMeasure.id), tenantEq(unitsOfMeasure, this.tenantId)),
        )
        .where(and(eq(quoteLines.quoteId, quoteId), tenantEq(quoteLines, this.tenantId)))
        .orderBy(asc(quoteLines.sortOrder));
      const charges = await tx
        .select({ name: quoteCharges.name, amount: quoteCharges.amount })
        .from(quoteCharges)
        .where(and(eq(quoteCharges.quoteId, quoteId), tenantEq(quoteCharges, this.tenantId)))
        .orderBy(asc(quoteCharges.sortOrder));

      const { seq, number } = await this.nextNumber(tx);
      const [invoice] = await tx
        .insert(invoices)
        .values({
          tenantId: this.tenantId,
          quoteId,
          seq,
          number,
          subtotal: quote.subtotal,
          discountAmount: quote.discountAmount,
          taxAmount: quote.taxAmount,
          total: quote.total,
          clientName: client!.name,
          clientType: client!.type,
          documentType: options.includeDocument ? client!.documentType : null,
          documentNumber: options.includeDocument ? client!.documentNumber : null,
          clientEmail: client!.email,
          clientPhone: client!.phone,
          clientAddress: client!.address,
          paymentMethodName: method?.name ?? null,
          paymentMethodType: method?.type ?? null,
          paymentMethodDetails: method?.details ?? null,
          createdById: options.userId,
        })
        .returning({ id: invoices.id, number: invoices.number });

      const rows = [
        ...lines.map((l, i) => ({
          kind: 'line',
          name: l.name,
          unitName: l.unitName,
          quantity: l.quantity,
          amount: l.amount,
          taxRate: l.taxRate,
          taxAmount: l.taxAmount,
          periodType: l.periodType,
          periodStart: l.periodStart,
          sortOrder: i,
        })),
        ...charges.map((c, i) => ({
          kind: 'charge',
          name: c.name,
          amount: c.amount,
          sortOrder: lines.length + i,
        })),
      ];
      if (rows.length > 0) {
        await tx
          .insert(invoiceLines)
          .values(rows.map((r) => ({ ...r, tenantId: this.tenantId, invoiceId: invoice!.id })));
      }
      return invoice!;
    });
  }

  void(id: string, reason: string, userId: string, ownerId?: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ id: invoices.id, status: invoices.status })
        .from(invoices)
        .innerJoin(quotes, and(eq(invoices.quoteId, quotes.id), tenantEq(quotes, this.tenantId)))
        .where(
          and(eq(invoices.id, id), tenantEq(invoices, this.tenantId), this.ownerFilter(ownerId)),
        )
        .for('update', { of: invoices });
      if (!row) return 'not-found' as const;
      if (row.status === 'voided') return 'already-voided' as const;
      await tx
        .update(invoices)
        .set({ status: 'voided', voidedAt: new Date(), voidedById: userId, voidReason: reason })
        .where(and(eq(invoices.id, id), tenantEq(invoices, this.tenantId)));
      return 'ok' as const;
    });
  }
}

function nextDay(isoDate: string) {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return d;
}
