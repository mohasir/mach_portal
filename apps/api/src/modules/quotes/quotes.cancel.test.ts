import { describe, expect, it, vi } from 'vitest';
import { QUOTE_STAGE } from '@repo/schemas';
import type { ConfigRepository } from '../config/config.repository';
import type { NotificationsRepository } from '../notifications/notifications.repository';
import type { ProductsRepository } from '../products/products.repository';
import type { TemplatesRepository } from '../templates/templates.repository';
import type { QuotesRepository } from './quotes.repository';
import { QuotesService } from './quotes.service';

const QUOTE_ID = '00000000-0000-4000-8000-000000000001';
const EVENT_ID = '00000000-0000-4000-8000-000000000002';
const ACTOR = { name: 'Ana Admin', image: null };

function makeFakes(eventId: string | undefined) {
  const repo = {
    findQuoteRow: vi.fn().mockResolvedValue({ id: QUOTE_ID, stageId: QUOTE_STAGE.CONFIRMED }),
    updateStage: vi.fn().mockResolvedValue({ id: QUOTE_ID, number: 'Q-0001' }),
    findEventIdByQuoteId: vi.fn().mockResolvedValue(eventId),
  };
  const notificationsRepo = { create: vi.fn().mockResolvedValue(undefined) };
  const taskArchiver = { archiveBySubject: vi.fn().mockResolvedValue(undefined) };
  const service = new QuotesService(
    repo as unknown as QuotesRepository,
    {} as ConfigRepository,
    {} as ProductsRepository,
    {} as TemplatesRepository,
    notificationsRepo as unknown as NotificationsRepository,
    taskArchiver,
  );
  return { service, repo, taskArchiver, notificationsRepo };
}

describe('QuotesService.cancel', () => {
  it("archives the event's tasks after the stage update", async () => {
    const { service, taskArchiver } = makeFakes(EVENT_ID);
    await service.cancel(QUOTE_ID, 'user-1', ACTOR);
    expect(taskArchiver.archiveBySubject).toHaveBeenCalledWith('event', EVENT_ID, 'user-1');
  });

  it('does not touch tasks when the quote never became an event', async () => {
    const { service, taskArchiver } = makeFakes(undefined);
    await service.cancel(QUOTE_ID, 'user-1', ACTOR);
    expect(taskArchiver.archiveBySubject).not.toHaveBeenCalled();
  });

  it('still cancels and notifies when archiving the tasks fails', async () => {
    const { service, taskArchiver, notificationsRepo } = makeFakes(EVENT_ID);
    taskArchiver.archiveBySubject.mockRejectedValue(new Error('db down'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(service.cancel(QUOTE_ID, 'user-1', ACTOR)).resolves.toBeDefined();
    expect(notificationsRepo.create).toHaveBeenCalled();
    spy.mockRestore();
  });
});
