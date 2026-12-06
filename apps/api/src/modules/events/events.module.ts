import type { TenantCtx } from '../../core/trpc/tenantCtx';
import { ConfigRepository } from '../config/config.repository';
import { NotificationsRepository } from '../notifications/notifications.repository';
import { QuotesRepository } from '../quotes/quotes.repository';
import { RescheduleReasonsRepository } from '../rescheduleReasons/rescheduleReasons.repository';
import { StaffRepository } from '../staff/staff.repository';
import { EventsRepository } from './events.repository';
import { EventsService } from './events.service';

// Event, staff, reason and catalog ids from `input` are resolved inside the
// tenant (EventsService and these repositories) before anything references them.
export function eventsModule(ctx: TenantCtx) {
  return new EventsService(
    new EventsRepository(ctx.db, ctx.tenantId),
    new QuotesRepository(ctx.db, ctx.tenantId),
    new ConfigRepository(ctx.db, ctx.tenantId),
    new RescheduleReasonsRepository(ctx.db, ctx.tenantId),
    new NotificationsRepository(ctx.db, ctx.tenantId),
    new StaffRepository(ctx.db, ctx.tenantId),
    ctx.afterCommit,
  );
}
