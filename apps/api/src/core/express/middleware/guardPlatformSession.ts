import type { Request, RequestHandler } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { eq } from 'drizzle-orm';
import type { Database } from '../../../db';
import { platformDb } from '../../../db/platform';
import { user as userTable } from '../../../db/schema';
import { auth } from '../../../lib/auth';
import { ErrorCodes } from '../../../lib/errors';

// Mirrors platformProcedure for routes that cannot go through tRPC (multipart uploads).
export function guardPlatformSession(database?: Database): RequestHandler {
  return async (req: Request, res, next) => {
    try {
      const current = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
        query: { disableCookieCache: true },
      });
      if (!current) {
        res.status(401).json({ errorCode: 'UNAUTHORIZED' });
        return;
      }
      const client = database ?? platformDb();
      const [row] = await client
        .select({
          isPlatformAdmin: userTable.isPlatformAdmin,
          mustChangePassword: userTable.mustChangePassword,
        })
        .from(userTable)
        .where(eq(userTable.id, current.user.id));
      if (!row?.isPlatformAdmin) {
        res.status(403).json({ errorCode: 'FORBIDDEN' });
        return;
      }
      if (row.mustChangePassword) {
        res.status(403).json({ errorCode: ErrorCodes.user.MUST_CHANGE_PASSWORD });
        return;
      }
      res.locals['platformUserId'] = current.user.id;
      res.locals['platformDb'] = client;
      next();
    } catch (err) {
      console.error('guardPlatformSession failed', err);
      if (!res.headersSent) res.status(500).json({ errorCode: 'INTERNAL_ERROR' });
    }
  };
}
