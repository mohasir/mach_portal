import { randomBytes, randomUUID } from 'node:crypto';
import { and, eq, like } from 'drizzle-orm';
import type { Executor } from '../../db';
import { user, verification } from '../../db/schema';
import { env } from '../../env';

const PASSWORD_SETUP_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

// Replaces any pending link of the account with a new one that is valid for 24 hours.
export async function issuePasswordSetupLink(userId: string, x: Executor): Promise<string> {
  await x.update(user).set({ mustChangePassword: true }).where(eq(user.id, userId));
  await x
    .delete(verification)
    .where(and(eq(verification.value, userId), like(verification.identifier, 'reset-password:%')));
  // Same `reset-password:<token>` identifier Better Auth's /reset-password consumes.
  const token = randomBytes(24).toString('hex');
  await x.insert(verification).values({
    id: randomUUID(),
    identifier: `reset-password:${token}`,
    value: userId,
    expiresAt: new Date(Date.now() + PASSWORD_SETUP_TOKEN_TTL_MS),
  });
  return `${env.WEB_APP_URL}/set-password?token=${token}&reason=create`;
}
