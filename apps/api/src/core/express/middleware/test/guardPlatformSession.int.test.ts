import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createUserWithPassword, signInCookie } from '../../../../test/authHelpers';
import { addMember, createTestTenant, resetDb, testDb } from '../../../../test/db';
import { guardPlatformSession } from '../guardPlatformSession';

async function run(cookie: string) {
  const out: { status: number | null; body: unknown; locals: Record<string, unknown> } = {
    status: null,
    body: undefined,
    locals: {},
  };
  const next = vi.fn<NextFunction>();
  const res = {
    locals: out.locals,
    status(code: number) {
      out.status = code;
      return this;
    },
    json(body: unknown) {
      out.body = body;
      return this;
    },
  } as unknown as Response;
  await guardPlatformSession(testDb)(
    { headers: { cookie } } as unknown as Request,
    res,
    next as unknown as NextFunction,
  );
  return { ...out, next };
}

async function cookieFor(opts: { isPlatformAdmin?: boolean; mustChangePassword?: boolean }) {
  const id = await createUserWithPassword('who@test.local', opts);
  return { id, cookie: await signInCookie('who@test.local') };
}

describe('guardPlatformSession', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('answers 401 without a session', async () => {
    const r = await run('');
    expect(r.status).toBe(401);
    expect(r.next).not.toHaveBeenCalled();
  });

  it('answers 403 to a user without the platform flag', async () => {
    // Sign-in requires a membership for anyone who is not a platform administrator.
    const id = await createUserWithPassword('member@test.local');
    await addMember(id, (await createTestTenant('guard-org')).id, 'superadmin');
    const r = await run(await signInCookie('member@test.local'));
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ errorCode: 'FORBIDDEN' });
  });

  it('answers 403 while the password must be changed', async () => {
    const r = await run(
      (await cookieFor({ isPlatformAdmin: true, mustChangePassword: true })).cookie,
    );
    expect(r.body).toEqual({ errorCode: 'USER_MUST_CHANGE_PASSWORD' });
  });

  it('lets a platform administrator through', async () => {
    const { id, cookie } = await cookieFor({ isPlatformAdmin: true });
    const r = await run(cookie);
    expect(r.next).toHaveBeenCalledTimes(1);
    expect(r.locals['platformUserId']).toBe(id);
  });
});
