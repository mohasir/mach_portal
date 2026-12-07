import { randomUUID } from 'node:crypto';
import type { TenantRunner, Tx } from '../../db';
import { runInBackground } from '../../lib/background';
import { AppError, ErrorCodes } from '../../lib/errors';
import { LogoTooLargeError, processLogo } from '../../lib/images/processLogo';
import { InvalidImageError } from '../../lib/images/processImage';
import { getStorageProvider } from '../../lib/storage';
import type { InvoicesRepository } from './invoices.repository';

const deleteInBackground = (key: string) =>
  runInBackground('storage delete failed', () => getStorageProvider().delete(key));

// The image is converted and uploaded with no transaction open; only the swap of keys runs in one.
export class InvoiceSignatureUploader {
  constructor(
    private runInTenant: TenantRunner,
    private repositoryFor: (tx: Tx) => InvoicesRepository,
    private tenantId: string,
  ) {}

  async set(input: Buffer) {
    // Same constraints as the brand logo: the PDF service reads both the same way.
    const png = await processLogo(input).catch((error: unknown) => {
      if (error instanceof InvalidImageError) {
        throw new AppError(ErrorCodes.invoice.SIGNATURE_INVALID_IMAGE);
      }
      if (error instanceof LogoTooLargeError) {
        throw new AppError(ErrorCodes.invoice.SIGNATURE_TOO_LARGE);
      }
      throw error;
    });
    // A new key per upload: the PDF service caches images by URL.
    const key = `tenant/${this.tenantId}/signature/${randomUUID()}.png`;
    const { url } = await getStorageProvider().upload({ key, body: png, contentType: 'image/png' });
    try {
      await this.replace({ url, key });
    } catch (error) {
      deleteInBackground(key);
      throw error;
    }
    return { signatureUrl: url };
  }

  async remove() {
    await this.replace(null);
    return { signatureUrl: null };
  }

  private async replace(signature: { url: string; key: string } | null) {
    const result = await this.runInTenant((tx) =>
      this.repositoryFor(tx).replaceSignature(signature),
    );
    if (result === 'not-found') throw new AppError(ErrorCodes.config.NOT_FOUND, undefined, 404);
    if (result.previousKey) deleteInBackground(result.previousKey);
  }
}
