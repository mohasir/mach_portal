import { TRPCError } from '@trpc/server';
import { ACTIONS, RESOURCES, hasPermission } from '@repo/guards';

export function assertCanViewArchived(role: string | null | undefined, archived?: boolean) {
  if (archived && !hasPermission(role, { [RESOURCES.TASK]: [ACTIONS.VIEW_ARCHIVED] })) {
    throw new TRPCError({ code: 'FORBIDDEN' });
  }
}
