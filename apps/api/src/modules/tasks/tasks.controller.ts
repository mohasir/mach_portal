import type { Request, Response } from 'express';
import { ErrorCodes } from '../../lib/errors';
import { tasksService } from './tasks.container';

export async function uploadTaskImage(req: Request, res: Response) {
  if (!req.file) {
    res.status(400).json({ errorCode: ErrorCodes.task.IMAGE_INVALID_TYPE });
    return;
  }
  const result = await tasksService.uploadImage(req.file, res.locals['userId'] as string);
  res.status(201).json(result);
}
