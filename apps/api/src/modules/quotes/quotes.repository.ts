import { randomUUID } from 'node:crypto';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  not,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  QUOTE_STAGE,
  type CreateClientInput,
  type QuoteLineInput,
  type QuoteStageId,
  type QuotesBoardQuery,
  type QuotesFilters,
  type QuotesViewOptions,
  type QuotesListQuery,
} from '@repo/schemas';
import type { Database } from '../../db';
import {
  quotes,
  quoteLines,
  quoteLineOptions,
  quoteStageHistory,
  quoteAssignmentHistory,
  clients,
  eventTypes,
  events,
  eventPayments,
  products,
  productPriceTiers,
  optionGroups,
  options,
  user,
} from '../../db/schema';
import { resolvePagination } from '../../lib/utils/pagination';
import { todayInBusinessTimezone } from '../../lib/utils/date';
import { containsPattern } from '../../lib/utils/search';
import {
  publicQuoteColumns,
  publicQuoteLineColumns,
  publicQuoteLineOptionColumns,
} from './quotes.resource';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

const sortColumns = {
  number: quotes.number,
  eventDate: quotes.eventDate,
  total: quotes.total,
  stage: quotes.stageId,
  createdAt: quotes.createdAt,
} as const;

// Same rules as the web's isQuoteExpired/isQuotePastDue tags (day granularity), on the business
// calendar day rather than the DB's (UTC) `current_date`, which flips hours early in the US.
// Archived quotes are out of the flow, so they never count as stale. Wrapped in coalesce: a
// missing event date/validity makes the comparison NULL, and NOT NULL would wrongly drop the row
// when stale quotes are hidden.
const staleCondition = () => {
  const today = todayInBusinessTimezone();
  return sql<boolean>`coalesce(${and(
    isNull(quotes.archivedAt),
    or(
      and(
        inArray(quotes.stageId, [QUOTE_STAGE.PENDING, QUOTE_STAGE.QUOTED]),
        lt(quotes.eventDate, today),
      ),
      and(eq(quotes.stageId, QUOTE_STAGE.QUOTED), lt(quotes.validUntil, today)),
    ),
  )}, false)`;
};

const assignedToUser = alias(user, 'assigned_to_user');
const assignmentFromUser = alias(user, 'assignment_from_user');
const assignmentToUser = alias(user, 'assignment_to_user');
const assignmentChangedByUser = alias(user, 'assignment_changed_by_user');

export class QuotesRepository {
  constructor(private db: Database) {}

  // 'own' scope (resolveResourceScope) = created it OR it's assigned to me.
  private ownerFilter(ownerId?: string): SQL | undefined {
    return ownerId
      ? or(eq(quotes.createdById, ownerId), eq(quotes.assignedToId, ownerId))
      : undefined;
  }

  async findPaginated(query: QuotesListQuery, ownerId?: string) {
    const { sortBy, sortDir, month, year, stageId, clientId } = query;
    const where = and(
      this.archivedWhere(query),
      this.filtersWhere(query),
      month ? sql`extract(month from ${quotes.eventDate}) = ${month}` : undefined,
      year ? sql`extract(year from ${quotes.eventDate}) = ${year}` : undefined,
      stageId ? eq(quotes.stageId, stageId) : undefined,
      clientId ? eq(quotes.clientId, clientId) : undefined,
      this.ownerFilter(ownerId),
    );
    const orderBy = (sortDir === 'asc' ? asc : desc)(sortColumns[sortBy]);
    const { limit, offset, paginate, page, pageSize } = resolvePagination(query);

    const items = await this.db
      .select({
        ...publicQuoteColumns,
        clientName: clients.name,
        eventTypeName: eventTypes.name,
        createdByName: user.name,
        assignedToName: assignedToUser.name,
        eventId: events.id,
      })
      .from(quotes)
      .innerJoin(clients, eq(quotes.clientId, clients.id))
      .leftJoin(eventTypes, eq(quotes.eventTypeId, eventTypes.id))
      .leftJoin(user, eq(quotes.createdById, user.id))
      .leftJoin(assignedToUser, eq(quotes.assignedToId, assignedToUser.id))
      .leftJoin(events, eq(events.quoteId, quotes.id))
      .where(where)
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);

    const lineCounts = await this.countLinesByQuote(items.map((r) => r.id));
    const itemsWithLines = items.map((row) => ({
      ...row,
      linesCount: lineCounts.get(row.id) ?? 0,
    }));

    const total = paginate ? await this.countAll(where) : items.length;
    return { items: itemsWithLines, total, paginate, page, pageSize };
  }

  private async countAll(where: SQL | undefined) {
    const [row] = await this.db
      .select({ value: count() })
      .from(quotes)
      .innerJoin(clients, eq(quotes.clientId, clients.id))
      .where(where);
    return row?.value ?? 0;
  }

  async findById(id: string, ownerId?: string, includeArchived = false) {
    const [quoteRow] = await this.db
      .select({
        ...publicQuoteColumns,
        clientName: clients.name,
        eventTypeName: eventTypes.name,
        createdByName: user.name,
        assignedToName: assignedToUser.name,
        eventId: events.id,
      })
      .from(quotes)
      .innerJoin(clients, eq(quotes.clientId, clients.id))
      .leftJoin(eventTypes, eq(quotes.eventTypeId, eventTypes.id))
      .leftJoin(user, eq(quotes.createdById, user.id))
      .leftJoin(assignedToUser, eq(quotes.assignedToId, assignedToUser.id))
      .leftJoin(events, eq(events.quoteId, quotes.id))
      .where(
        and(
          eq(quotes.id, id),
          includeArchived ? undefined : isNull(quotes.archivedAt),
          this.ownerFilter(ownerId),
        ),
      )
      .limit(1);
    if (!quoteRow) return undefined;

    const lineRows = await this.db
      .select(publicQuoteLineColumns)
      .from(quoteLines)
      .where(eq(quoteLines.quoteId, id));

    const lineIds = lineRows.map((l) => l.id);
    const optionRows = lineIds.length
      ? await this.db
          .select(publicQuoteLineOptionColumns)
          .from(quoteLineOptions)
          .where(inArray(quoteLineOptions.quoteLineId, lineIds))
      : [];

    const historyRows = await this.findStageHistory(id);
    const assignmentHistoryRows = await this.findAssignmentHistory(id);

    return { quoteRow, lineRows, optionRows, historyRows, assignmentHistoryRows };
  }

  findStageHistory(quoteId: string) {
    return this.db
      .select({
        fromStageId: quoteStageHistory.fromStageId,
        toStageId: quoteStageHistory.toStageId,
        changedByName: user.name,
        changedAt: quoteStageHistory.changedAt,
      })
      .from(quoteStageHistory)
      .leftJoin(user, eq(quoteStageHistory.changedById, user.id))
      .where(eq(quoteStageHistory.quoteId, quoteId))
      .orderBy(asc(quoteStageHistory.changedAt));
  }

  findAssignmentHistory(quoteId: string) {
    return this.db
      .select({
        fromUserName: assignmentFromUser.name,
        toUserName: assignmentToUser.name,
        changedByName: assignmentChangedByUser.name,
        changedAt: quoteAssignmentHistory.changedAt,
      })
      .from(quoteAssignmentHistory)
      .leftJoin(assignmentFromUser, eq(quoteAssignmentHistory.fromUserId, assignmentFromUser.id))
      .leftJoin(assignmentToUser, eq(quoteAssignmentHistory.toUserId, assignmentToUser.id))
      .leftJoin(
        assignmentChangedByUser,
        eq(quoteAssignmentHistory.changedById, assignmentChangedByUser.id),
      )
      .where(eq(quoteAssignmentHistory.quoteId, quoteId))
      .orderBy(asc(quoteAssignmentHistory.changedAt));
  }

  setPdfInfo(id: string, { url, key }: { url: string; key: string }) {
    return this.db
      .update(quotes)
      .set({ pdfUrl: url, pdfKey: key, pdfGeneratedAt: new Date() })
      .where(eq(quotes.id, id))
      .returning(publicQuoteColumns)
      .then((r) => r[0]);
  }

  // Only while the quote is still pending with the rates the caller read: a concurrent send or
  // edit in between must not be repriced (sent quotes keep their rates). No row means it changed.
  updateRates(
    id: string,
    expected: { taxRate: number; cardSurchargeRate: number },
    values: Partial<Omit<typeof quotes.$inferInsert, 'id' | 'seq' | 'number'>>,
    ownerId?: string,
  ) {
    return this.db
      .update(quotes)
      .set(values)
      .where(
        and(
          eq(quotes.id, id),
          eq(quotes.stageId, QUOTE_STAGE.PENDING),
          eq(quotes.taxRate, expected.taxRate),
          eq(quotes.cardSurchargeRate, expected.cardSurchargeRate),
          isNull(quotes.archivedAt),
          this.ownerFilter(ownerId),
        ),
      )
      .returning(publicQuoteColumns)
      .then((r) => r[0]);
  }

  async findEventIdByQuoteId(quoteId: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ id: events.id })
      .from(events)
      .where(eq(events.quoteId, quoteId))
      .limit(1);
    return row?.id;
  }

  findQuoteRow(id: string, ownerId?: string) {
    return this.db
      .select(publicQuoteColumns)
      .from(quotes)
      .where(and(eq(quotes.id, id), isNull(quotes.archivedAt), this.ownerFilter(ownerId)))
      .limit(1)
      .then((r) => r[0]);
  }

  // Archiving is blocked once real money has been recorded against the quote's event —
  // that history has to stay visible/counted, so the correct action there is cancel, not
  // archive. Scoped by ownerId to avoid leaking a payment's existence on a quote the
  // caller doesn't own (archiveById's own 404 handles that).
  async hasEventPayments(quoteId: string, ownerId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: eventPayments.id })
      .from(eventPayments)
      .innerJoin(events, eq(eventPayments.eventId, events.id))
      .innerJoin(quotes, eq(events.quoteId, quotes.id))
      .where(and(eq(events.quoteId, quoteId), this.ownerFilter(ownerId)))
      .limit(1);
    return !!row;
  }

  archiveById(id: string, archivedById: string, ownerId?: string) {
    return this.db
      .update(quotes)
      .set({ archivedAt: new Date(), archivedById })
      .where(and(eq(quotes.id, id), isNull(quotes.archivedAt), this.ownerFilter(ownerId)))
      .returning({ id: quotes.id })
      .then((r) => r[0]);
  }

  assignById(id: string, assignedToId: string | null, changedById: string) {
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select({ assignedToId: quotes.assignedToId })
        .from(quotes)
        .where(and(eq(quotes.id, id), isNull(quotes.archivedAt)))
        .limit(1);
      if (!current) return undefined;

      const [updated] = await tx
        .update(quotes)
        .set({ assignedToId })
        .where(and(eq(quotes.id, id), isNull(quotes.archivedAt)))
        .returning(publicQuoteColumns);
      if (!updated) return undefined;

      await tx.insert(quoteAssignmentHistory).values({
        quoteId: id,
        fromUserId: current.assignedToId,
        toUserId: assignedToId,
        changedById,
      });

      return updated;
    });
  }

  countLines(quoteId: string) {
    return this.db
      .select({ value: count() })
      .from(quoteLines)
      .where(eq(quoteLines.quoteId, quoteId))
      .then((r) => r[0]?.value ?? 0);
  }

  async findBoard(query: QuotesBoardQuery, ownerId?: string) {
    const baseSelect = () =>
      this.db
        .select({
          ...publicQuoteColumns,
          clientName: clients.name,
          eventTypeName: eventTypes.name,
          createdByName: user.name,
          assignedToName: assignedToUser.name,
          eventId: events.id,
          depositPaid: events.depositPaid,
        })
        .from(quotes)
        .innerJoin(clients, eq(quotes.clientId, clients.id))
        .leftJoin(eventTypes, eq(quotes.eventTypeId, eventTypes.id))
        .leftJoin(events, eq(events.quoteId, quotes.id))
        .leftJoin(user, eq(quotes.createdById, user.id))
        .leftJoin(assignedToUser, eq(quotes.assignedToId, assignedToUser.id));

    const ownerWhere = this.ownerFilter(ownerId);
    const filtersWhere = this.filtersWhere(query);
    // Archived quotes get their own column instead of their stage's.
    const [activeRows, archivedRows] = await Promise.all([
      baseSelect()
        .where(and(isNull(quotes.archivedAt), filtersWhere, ownerWhere))
        .orderBy(desc(quotes.createdAt)),
      query.includeArchived
        ? baseSelect()
            .where(and(isNotNull(quotes.archivedAt), filtersWhere, ownerWhere))
            .orderBy(desc(quotes.archivedAt))
        : [],
    ]);

    const rows = [...activeRows, ...archivedRows];
    const lineCounts = await this.countLinesByQuote(rows.map((r) => r.id));
    return rows.map((row) => ({ ...row, linesCount: lineCounts.get(row.id) ?? 0 }));
  }

  // Both the list and the board join `clients`, which the search matches against.
  private archivedWhere({ includeArchived, archived }: QuotesFilters & QuotesViewOptions) {
    if (!includeArchived) return isNull(quotes.archivedAt);
    return archived ? isNotNull(quotes.archivedAt) : undefined;
  }

  private filtersWhere({
    search,
    states,
    assignedToIds,
    eventTypeIds,
    isDraft,
    stale,
    hideStale,
  }: QuotesFilters & QuotesViewOptions) {
    return and(
      search
        ? or(
            ilike(quotes.number, containsPattern(search)),
            ilike(clients.name, containsPattern(search)),
          )
        : undefined,
      states?.length ? inArray(quotes.state, states) : undefined,
      assignedToIds?.length ? inArray(quotes.assignedToId, assignedToIds) : undefined,
      eventTypeIds?.length ? inArray(quotes.eventTypeId, eventTypeIds) : undefined,
      isDraft !== undefined ? eq(quotes.isDraft, isDraft) : undefined,
      stale ? staleCondition() : undefined,
      hideStale && !search && !stale ? not(staleCondition()) : undefined,
    );
  }

  private async countLinesByQuote(quoteIds: string[]) {
    if (quoteIds.length === 0) return new Map<string, number>();
    const rows = await this.db
      .select({ quoteId: quoteLines.quoteId, value: count() })
      .from(quoteLines)
      .where(inArray(quoteLines.quoteId, quoteIds))
      .groupBy(quoteLines.quoteId);
    return new Map(rows.map((r) => [r.quoteId, r.value]));
  }

  // Advisory availability check (quotes.service.ts checkAvailability) — deliberately not
  // scoped by ownerFilter: the whole point is surfacing OTHER people's bookings too.
  findByDateTime(eventDate: string, eventTime: string, excludeQuoteId?: string) {
    return this.findBookings(eventDate, eventTime, excludeQuoteId);
  }

  findByDate(eventDate: string, excludeQuoteId?: string) {
    return this.findBookings(eventDate, undefined, excludeQuoteId);
  }

  private findBookings(eventDate: string, eventTime?: string, excludeQuoteId?: string) {
    return this.db
      .select({
        id: quotes.id,
        number: quotes.number,
        clientName: clients.name,
        eventTypeName: eventTypes.name,
      })
      .from(quotes)
      .innerJoin(clients, eq(quotes.clientId, clients.id))
      .leftJoin(eventTypes, eq(quotes.eventTypeId, eventTypes.id))
      .where(
        and(
          eq(quotes.eventDate, eventDate),
          eventTime ? eq(quotes.eventTime, eventTime) : undefined,
          ne(quotes.stageId, QUOTE_STAGE.CANCELLED),
          isNull(quotes.archivedAt),
          excludeQuoteId ? ne(quotes.id, excludeQuoteId) : undefined,
        ),
      );
  }

  async getMaxSeq(): Promise<number> {
    const [row] = await this.db
      .select({ value: sql<number>`coalesce(max(${quotes.seq}), 0)` })
      .from(quotes);
    return row?.value ?? 0;
  }

  // Used by events.service.ts (updateSelections) to know which productId each quoteLineId
  // belongs to, and to confirm a given line actually belongs to this quote.
  findLinesByQuoteId(quoteId: string) {
    return this.db
      .select({ id: quoteLines.id, productId: quoteLines.productId })
      .from(quoteLines)
      .where(eq(quoteLines.quoteId, quoteId));
  }

  async loadCatalogContext(productIds: string[]) {
    const uniqueIds = [...new Set(productIds)];
    if (uniqueIds.length === 0) return { products: [], tiers: [], groups: [], options: [] };

    const [productRows, tierRows, groupRows] = await Promise.all([
      this.db
        .select({ id: products.id, isActive: products.isActive })
        .from(products)
        .where(inArray(products.id, uniqueIds)),
      this.db
        .select({
          productId: productPriceTiers.productId,
          numPersons: productPriceTiers.numPersons,
          price: productPriceTiers.price,
        })
        .from(productPriceTiers)
        .where(inArray(productPriceTiers.productId, uniqueIds)),
      this.db
        .select({
          id: optionGroups.id,
          productId: optionGroups.productId,
          selectionType: optionGroups.selectionType,
          maxSelect: optionGroups.maxSelect,
          isActive: optionGroups.isActive,
        })
        .from(optionGroups)
        .where(inArray(optionGroups.productId, uniqueIds)),
    ]);

    const groupIds = groupRows.map((g) => g.id);
    const optionRows = groupIds.length
      ? await this.db
          .select({
            id: options.id,
            optionGroupId: options.optionGroupId,
            isActive: options.isActive,
          })
          .from(options)
          .where(inArray(options.optionGroupId, groupIds))
      : [];

    return { products: productRows, tiers: tierRows, groups: groupRows, options: optionRows };
  }

  private buildLineRows(quoteId: string, lines: QuoteLineInput[]) {
    return lines.map((line, index) => ({
      id: randomUUID(),
      quoteId,
      productId: line.productId,
      numPersons: line.numPersons,
      subtotal: line.subtotal,
      sortOrder: index,
    }));
  }

  private buildOptionRows(lineRows: { id: string }[], lines: QuoteLineInput[]) {
    return lines.flatMap((line, index) =>
      line.selections.flatMap((selection) =>
        [...new Set(selection.optionIds)].map((optionId) => ({
          quoteLineId: lineRows[index]!.id,
          optionId,
          optionGroupId: selection.optionGroupId,
        })),
      ),
    );
  }

  private async insertLines(tx: Tx, quoteId: string, lines: QuoteLineInput[]) {
    const lineRows = this.buildLineRows(quoteId, lines);
    if (lineRows.length === 0) return;
    await tx.insert(quoteLines).values(lineRows);
    const optionRows = this.buildOptionRows(lineRows, lines);
    if (optionRows.length > 0) await tx.insert(quoteLineOptions).values(optionRows);
  }

  private async resolveClientId(
    tx: Tx,
    clientId: string | undefined,
    newClient?: CreateClientInput,
  ) {
    if (!newClient) return clientId!;
    const [created] = await tx.insert(clients).values(newClient).returning({ id: clients.id });
    return created!.id;
  }

  async insertFull(
    quoteData: Omit<typeof quotes.$inferInsert, 'clientId'> & { clientId?: string },
    lines: QuoteLineInput[],
    newClient?: CreateClientInput,
  ) {
    return this.db.transaction(async (tx) => {
      const clientId = await this.resolveClientId(tx, quoteData.clientId, newClient);
      const [quote] = await tx
        .insert(quotes)
        .values({ ...quoteData, clientId })
        .returning(publicQuoteColumns);
      await tx.insert(quoteStageHistory).values({
        quoteId: quote!.id,
        fromStageId: null,
        toStageId: quote!.stageId,
        changedById: quoteData.createdById ?? null,
      });
      await this.insertLines(tx, quote!.id, lines);
      return quote!;
    });
  }

  async replaceLines(
    id: string,
    quoteData: Omit<Partial<typeof quotes.$inferInsert>, 'clientId'> & { clientId?: string },
    lines: QuoteLineInput[],
    newClient?: CreateClientInput,
  ) {
    return this.db.transaction(async (tx) => {
      const clientId = await this.resolveClientId(tx, quoteData.clientId, newClient);
      const [quote] = await tx
        .update(quotes)
        .set({ ...quoteData, clientId })
        .where(eq(quotes.id, id))
        .returning(publicQuoteColumns);
      if (!quote) return undefined;
      await tx.delete(quoteLines).where(eq(quoteLines.quoteId, id));
      await this.insertLines(tx, id, lines);
      return quote;
    });
  }

  updateStage(id: string, fromStageId: QuoteStageId, toStageId: QuoteStageId, userId: string) {
    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(quotes)
        .set({ stageId: toStageId, isDraft: false })
        .where(eq(quotes.id, id))
        .returning(publicQuoteColumns);
      if (!updated) return undefined;
      await tx
        .insert(quoteStageHistory)
        .values({ quoteId: id, fromStageId, toStageId, changedById: userId });
      return updated;
    });
  }

  // Approve → create the derived event, atomically (mach-bar-domain.md §11). The transition
  // matrix (no CONFIRMED→CONFIRMED edge) is what keeps this idempotent in practice — a second
  // approve on an already-confirmed quote never reaches here.
  approveWithEvent(
    id: string,
    fromStageId: QuoteStageId,
    userId: string,
    eventData: Omit<typeof events.$inferInsert, 'quoteId'>,
  ) {
    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(quotes)
        .set({ stageId: QUOTE_STAGE.CONFIRMED })
        .where(eq(quotes.id, id))
        .returning(publicQuoteColumns);
      if (!updated) return undefined;
      await tx.insert(quoteStageHistory).values({
        quoteId: id,
        fromStageId,
        toStageId: QUOTE_STAGE.CONFIRMED,
        changedById: userId,
      });
      await tx.insert(events).values({ ...eventData, quoteId: id });
      return updated;
    });
  }
}
