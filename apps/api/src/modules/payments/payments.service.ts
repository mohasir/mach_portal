import { TRPCError } from '@trpc/server';
import {
  paginationMeta,
  type PaymentsIncomeQuery,
  type PaymentsListQuery,
  type RegisterPaymentInput,
  type RemovePaymentAttachmentInput,
  type RemovePaymentInput,
} from '@repo/schemas';
import type { AfterCommit } from '../../core/trpc/tenantCtx';
import { runInBackground } from '../../lib/background';
import { AppError, ErrorCodes, type ErrorCode } from '../../lib/errors';
import { getStorageProvider, type StorageProvider } from '../../lib/storage';
import { PaymentsRepository } from './payments.repository';
import {
  paymentCollectionResource,
  paymentIncomeItemResource,
  quotePaymentsResource,
} from './payments.resource';

function notFound(code: ErrorCode) {
  return new TRPCError({ code: 'NOT_FOUND', cause: new AppError(code) });
}
function badRequest(code: ErrorCode) {
  return new TRPCError({ code: 'BAD_REQUEST', cause: new AppError(code) });
}

export class PaymentsService {
  constructor(
    private repo: PaymentsRepository,
    private afterCommit: AfterCommit,
    private storage: StorageProvider = getStorageProvider(),
  ) {}

  // The DB delete is the source of truth: the files go only once it has committed, so a rolled
  // back request never loses them, and a failed delete only leaves a harmless orphan, logged.
  private deleteFilesAfterCommit(keys: string[]) {
    this.afterCommit(() => {
      for (const key of keys) {
        runInBackground('storage delete failed', () => this.storage.delete(key));
      }
    });
  }

  /** The payments of a quote, or undefined when the quote is out of the caller's reach. */
  async findForQuote(quoteId: string, ownerId?: string) {
    const quote = await this.repo.findQuote(quoteId, ownerId);
    if (!quote) return undefined;
    const { paymentRows, attachmentRows } = await this.repo.findByQuote(quote.id);
    return {
      ...quotePaymentsResource(quote.total, paymentRows, attachmentRows),
      stageId: quote.stageId,
      isArchived: !!quote.archivedAt,
    };
  }

  async forQuote(quoteId: string, ownerId?: string) {
    const result = await this.findForQuote(quoteId, ownerId);
    if (!result) throw notFound(ErrorCodes.quote.NOT_FOUND);
    return result;
  }

  async canReadQuote(quoteId: string, ownerId?: string) {
    return !!(await this.repo.findQuote(quoteId, ownerId));
  }

  async register(quoteId: string, data: RegisterPaymentInput, userId: string, ownerId?: string) {
    const result = await this.repo.register(quoteId, data, userId, ownerId);
    if (result === 'not-found') throw notFound(ErrorCodes.quote.NOT_FOUND);
    if (result === 'quote-not-approved') throw badRequest(ErrorCodes.payment.QUOTE_NOT_APPROVED);
    if (result === 'method-not-found') throw notFound(ErrorCodes.paymentMethod.NOT_FOUND);
    if (result === 'method-inactive') throw badRequest(ErrorCodes.paymentMethod.INACTIVE);
    if (result === 'exceeds-balance') throw badRequest(ErrorCodes.payment.EXCEEDS_BALANCE);
    return { ok: true };
  }

  async remove(input: RemovePaymentInput, userId: string, ownerId?: string) {
    const result = await this.repo.remove(input.quoteId, input.paymentId, userId, ownerId);
    if (!result) throw notFound(ErrorCodes.payment.NOT_FOUND);
    this.deleteFilesAfterCommit(result.attachmentKeys);
    return { ok: true };
  }

  async removeAttachment(input: RemovePaymentAttachmentInput, ownerId?: string) {
    const deleted = await this.repo.deleteAttachment(input.quoteId, input.attachmentId, ownerId);
    if (!deleted) throw notFound(ErrorCodes.payment.ATTACHMENT_NOT_FOUND);
    this.deleteFilesAfterCommit([deleted.key]);
    return { ok: true };
  }

  // `ownerId` restricts to payments of quotes that user created or is assigned to.
  async list(query: PaymentsListQuery, ownerId?: string) {
    const { items, total, paginate, page, pageSize } = await this.repo.findPaginated(
      query,
      ownerId,
    );
    const resource = paymentCollectionResource(items);
    if (!paginate) return { items: resource };
    return { items: resource, pagination: paginationMeta(total, page, pageSize) };
  }

  async income(query: PaymentsIncomeQuery, ownerId?: string) {
    const rows = await this.repo.findIncome(query, ownerId);
    const items = rows.map(paymentIncomeItemResource);
    return { items, totalAmount: items.reduce((sum, r) => sum + r.totalAmount, 0) };
  }
}
