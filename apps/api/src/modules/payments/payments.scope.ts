import { ACTIONS, RESOURCES, scopeFor, type AccessGrants, type ScopedAction } from '@repo/guards';
import { ownerIdFor, type ScopeCheck } from '../../lib/rbac/ownerScope';

// A payment belongs to whoever owns its quote. A role that also holds quote.read never reaches
// payments of quotes it cannot read: the stricter of the two scopes wins.
export function quotePaymentOwnerId(
  access: AccessGrants,
  userId: string,
  action: ScopedAction<typeof RESOURCES.PAYMENT>,
): string | undefined {
  const own: ScopeCheck = [RESOURCES.PAYMENT, action];
  return scopeFor(access, RESOURCES.QUOTE, ACTIONS.READ)
    ? ownerIdFor(access, userId, own, [RESOURCES.QUOTE, ACTIONS.READ])
    : ownerIdFor(access, userId, own);
}
