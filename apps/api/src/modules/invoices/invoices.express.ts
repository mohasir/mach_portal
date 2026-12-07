import { Router, type Request, type Response } from 'express';
import {
  INVOICE_SIGNATURE_ALLOWED_MIME_TYPES,
  INVOICE_SIGNATURE_MAX_SIZE_BYTES,
} from '@repo/schemas';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { Database, TenantRunner } from '../../db';
import { AppError, ErrorCodes } from '../../lib/errors';
import { guardTenantSession } from '../../core/express/middleware/guardTenantSession';
import { createUploadMiddleware } from '../../core/express/middleware/upload';
import { createUploadErrorHandler } from '../../core/express/middleware/uploadErrorHandler';
import { invoiceSignatureModule } from './invoices.module';

const upload = createUploadMiddleware({
  maxSizeBytes: INVOICE_SIGNATURE_MAX_SIZE_BYTES,
  allowedMimeTypes: INVOICE_SIGNATURE_ALLOWED_MIME_TYPES,
  invalidTypeError: new AppError(ErrorCodes.invoice.SIGNATURE_INVALID_IMAGE),
});

// Mounted behind guardTenantSession, which sets res.locals.tenantId and runInTenant.
function signatureOf(res: Response) {
  const tenantId = res.locals['tenantId'] as string | undefined;
  const runInTenant = res.locals['runInTenant'] as TenantRunner | undefined;
  if (!tenantId || !runInTenant) throw new Error('signature routes require guardTenantSession');
  return invoiceSignatureModule(runInTenant, tenantId);
}

async function uploadSignature(req: Request, res: Response) {
  if (!req.file) throw new AppError(ErrorCodes.invoice.SIGNATURE_INVALID_IMAGE);
  res.status(201).json(await signatureOf(res).set(req.file.buffer));
}

async function deleteSignature(_req: Request, res: Response) {
  res.status(200).json(await signatureOf(res).remove());
}

export function createInvoiceSignatureRouter(database?: Database) {
  const router = Router();
  const guard = guardTenantSession({ [RESOURCES.INVOICE_SETTINGS]: [ACTIONS.UPDATE] }, database);

  router.post('/signature', guard, upload.single('file'), uploadSignature);
  router.delete('/signature', guard, deleteSignature);

  router.use(
    createUploadErrorHandler({
      tooLargeErrorCode: ErrorCodes.invoice.SIGNATURE_TOO_LARGE,
      uploadFailedErrorCode: ErrorCodes.invoice.SIGNATURE_UPLOAD_FAILED,
    }),
  );

  return router;
}

export const invoiceSignatureRouter = createInvoiceSignatureRouter();
