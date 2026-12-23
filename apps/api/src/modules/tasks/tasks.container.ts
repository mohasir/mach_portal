import { db } from '../../db';
import { env } from '../../env';
import { getStorageProvider } from '../../lib/storage';
import { EventsRepository } from '../events/events.repository';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

// Shared instance: the tasks router and the quotes service (auto-archive on cancel) use it.
export const tasksService = new TasksService(
  new TasksRepository(db),
  getStorageProvider(),
  { events: new EventsRepository(db) },
  env.R2_PUBLIC_URL,
);
