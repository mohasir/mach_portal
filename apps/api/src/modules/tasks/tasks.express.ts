import { Router } from 'express';
import { TASK_IMAGE_MAX_SIZE_BYTES, TASK_IMAGE_MIME_TYPES } from '@repo/schemas';
import { RESOURCES, ACTIONS } from '@repo/guards';
import { AppError, ErrorCodes } from '../../lib/errors';
import { guardSession } from '../../core/express/middleware/guardSession';
import { createUploadMiddleware } from '../../core/express/middleware/upload';
import { createUploadErrorHandler } from '../../core/express/middleware/uploadErrorHandler';
import { uploadTaskImage } from './tasks.controller';

const upload = createUploadMiddleware({
  maxSizeBytes: TASK_IMAGE_MAX_SIZE_BYTES,
  allowedMimeTypes: TASK_IMAGE_MIME_TYPES,
  invalidTypeError: new AppError(ErrorCodes.task.IMAGE_INVALID_TYPE),
});

export const taskImagesRouter = Router();

taskImagesRouter.post(
  '/',
  guardSession({ [RESOURCES.TASK]: [ACTIONS.UPDATE] }),
  upload.single('file'),
  uploadTaskImage,
);

taskImagesRouter.use(
  createUploadErrorHandler({
    tooLargeErrorCode: ErrorCodes.task.IMAGE_TOO_LARGE,
    uploadFailedErrorCode: ErrorCodes.task.IMAGE_UPLOAD_FAILED,
  }),
);
