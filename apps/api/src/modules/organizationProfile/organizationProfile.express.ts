import { Router, type Request, type Response } from 'express';
import { BRAND_LOGO_ALLOWED_MIME_TYPES, BRAND_LOGO_MAX_SIZE_BYTES } from '@repo/schemas';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { Database, TenantRunner } from '../../db';
import { AppError, ErrorCodes } from '../../lib/errors';
import { guardTenantSession } from '../../core/express/middleware/guardTenantSession';
import { createUploadMiddleware } from '../../core/express/middleware/upload';
import { createUploadErrorHandler } from '../../core/express/middleware/uploadErrorHandler';
import { organizationLogoModule } from './organizationProfile.module';

const upload = createUploadMiddleware({
  maxSizeBytes: BRAND_LOGO_MAX_SIZE_BYTES,
  allowedMimeTypes: BRAND_LOGO_ALLOWED_MIME_TYPES,
  invalidTypeError: new AppError(ErrorCodes.branding.INVALID_LOGO),
});

// Mounted behind guardTenantSession, which sets res.locals.tenantId and runInTenant.
function logoOf(res: Response) {
  const tenantId = res.locals['tenantId'] as string | undefined;
  const runInTenant = res.locals['runInTenant'] as TenantRunner | undefined;
  if (!tenantId || !runInTenant) throw new Error('logo routes require guardTenantSession');
  return organizationLogoModule(runInTenant, tenantId);
}

async function uploadLogo(req: Request, res: Response) {
  if (!req.file) throw new AppError(ErrorCodes.branding.INVALID_LOGO);
  res.status(201).json(await logoOf(res).set(req.file.buffer));
}

async function deleteLogo(_req: Request, res: Response) {
  res.status(200).json(await logoOf(res).remove());
}

export function createOrganizationLogoRouter(database?: Database) {
  const router = Router();
  const guard = guardTenantSession(
    { [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.UPDATE] },
    database,
  );

  router.post('/logo', guard, upload.single('file'), uploadLogo);
  router.delete('/logo', guard, deleteLogo);

  router.use(
    createUploadErrorHandler({
      tooLargeErrorCode: ErrorCodes.branding.LOGO_TOO_LARGE,
      uploadFailedErrorCode: ErrorCodes.branding.UPLOAD_FAILED,
    }),
  );

  return router;
}

export const organizationLogoRouter = createOrganizationLogoRouter();
