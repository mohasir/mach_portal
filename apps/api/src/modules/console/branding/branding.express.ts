import { Router, type Request, type Response, type NextFunction } from 'express';
import { BRAND_LOGO_ALLOWED_MIME_TYPES, BRAND_LOGO_MAX_SIZE_BYTES } from '@repo/schemas';
import type { Database } from '../../../db';
import { AppError, ErrorCodes } from '../../../lib/errors';
import { guardPlatformSession } from '../../../core/express/middleware/guardPlatformSession';
import { createUploadMiddleware } from '../../../core/express/middleware/upload';
import { createUploadErrorHandler } from '../../../core/express/middleware/uploadErrorHandler';
import { consoleModule } from '../console.module';

const upload = createUploadMiddleware({
  maxSizeBytes: BRAND_LOGO_MAX_SIZE_BYTES,
  allowedMimeTypes: BRAND_LOGO_ALLOWED_MIME_TYPES,
  invalidTypeError: new AppError(ErrorCodes.branding.INVALID_LOGO),
});

// Mounted behind guardPlatformSession, which sets res.locals.platformUserId and platformDb.
function context(res: Response) {
  const userId = res.locals['platformUserId'] as string | undefined;
  const platformDb = res.locals['platformDb'] as Database | undefined;
  if (!userId || !platformDb) throw new Error('branding routes require guardPlatformSession');
  return { service: consoleModule({ platformDb }).branding, actor: { userId } };
}

async function uploadLogo(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw new AppError(ErrorCodes.branding.INVALID_LOGO);
    const { service, actor } = context(res);
    res
      .status(201)
      .json(await service.setLogo(String(req.params['organizationId']), req.file.buffer, actor));
  } catch (err) {
    next(err);
  }
}

async function deleteLogo(req: Request, res: Response, next: NextFunction) {
  try {
    const { service, actor } = context(res);
    res.json(await service.removeLogo(String(req.params['organizationId']), actor));
  } catch (err) {
    next(err);
  }
}

export function createBrandingLogoRouter(database?: Database) {
  const router = Router();
  const guard = guardPlatformSession(database);

  router.post('/:organizationId/logo', guard, upload.single('file'), uploadLogo);
  router.delete('/:organizationId/logo', guard, deleteLogo);

  router.use(
    createUploadErrorHandler({
      tooLargeErrorCode: ErrorCodes.branding.LOGO_TOO_LARGE,
      uploadFailedErrorCode: ErrorCodes.branding.UPLOAD_FAILED,
    }),
  );

  return router;
}

export const brandingLogoRouter = createBrandingLogoRouter();
