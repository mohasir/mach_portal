import { randomUUID } from 'node:crypto';
import type { TenantRunner, Tx } from '../../db';
import { AppError, ErrorCodes } from '../../lib/errors';
import { getStorageProvider, type StorageProvider } from '../../lib/storage';
import { PaymentsRepository } from './payments.repository';
import { paymentAttachmentResource } from './payments.resource';

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

// Structural subset of Express.Multer.File — avoids leaking the multer/Express
// ambient namespace into this file's type surface (walked transitively by any
// consumer of `AppRouter`, which doesn't have `@types/multer` in scope).
export type UploadedPaymentAttachmentFile = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
};

// Holds no connection during the upload: the payment is resolved in one short tenant transaction,
// the file goes to storage outside any, and the row is saved in another.
export class PaymentAttachmentUploader {
  constructor(
    private runInTenant: TenantRunner,
    private repositoryFor: (tx: Tx) => PaymentsRepository,
    private storage: StorageProvider = getStorageProvider(),
  ) {}

  // Called only from the raw Express upload route (multipart) — throws a bare
  // AppError, not TRPCError, since that transport has no tRPC errorFormatter.
  async add(
    paymentId: string,
    file: UploadedPaymentAttachmentFile,
    uploadedById: string | null,
    ownerId?: string,
  ) {
    const tenantId = await this.runInTenant(async (tx) => {
      const repo = this.repositoryFor(tx);
      // Same answer for a payment outside the caller's scope as for a missing one.
      if (!(await repo.findPaymentById(paymentId, ownerId))) {
        throw new AppError(ErrorCodes.payment.NOT_FOUND, undefined, 404);
      }
      return repo.tenantId;
    });

    const ext = EXTENSION_BY_MIME[file.mimetype] ?? 'bin';
    // Older attachments keep the key they were stored with; every read and delete goes through
    // the stored key, never a rebuilt one.
    const key = `tenant/${tenantId}/payments/${randomUUID()}.${ext}`;
    const { url } = await this.storage.upload({
      key,
      body: file.buffer,
      contentType: file.mimetype,
    });

    let row: Awaited<ReturnType<PaymentsRepository['createAttachment']>>;
    try {
      row = await this.runInTenant((tx) =>
        this.repositoryFor(tx).createAttachment({
          paymentId,
          key,
          url,
          fileName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          createdById: uploadedById,
        }),
      );
    } catch (err) {
      // Best effort: without a row nothing references the object, so it would only leak space.
      await this.storage
        .delete(key)
        .catch((cleanupErr) => console.error('storage delete failed', cleanupErr));
      throw err;
    }
    // The returned row has no uploader name; the client refetches the payments right after.
    return paymentAttachmentResource({ ...row!, createdByName: null });
  }
}
