import { ACTIONS, RESOURCES, scopeFor, type AccessGrants, type ScopedAction } from '@repo/guards';
import { ownerIdFor, type ScopeCheck } from '../../lib/rbac/ownerScope';

// An invoice belongs to whoever owns its quote. A role that also holds quote.read never reaches
// invoices of quotes it cannot read: the stricter of the two scopes wins.
export function invoiceOwnerId(
  access: AccessGrants,
  userId: string,
  action: ScopedAction<typeof RESOURCES.INVOICE>,
): string | undefined {
  const own: ScopeCheck = [RESOURCES.INVOICE, action];
  return scopeFor(access, RESOURCES.QUOTE, ACTIONS.READ)
    ? ownerIdFor(access, userId, own, [RESOURCES.QUOTE, ACTIONS.READ])
    : ownerIdFor(access, userId, own);
}
