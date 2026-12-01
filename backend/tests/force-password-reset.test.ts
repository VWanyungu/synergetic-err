import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import db from '../v1/database/dbSetup.js';
import { Roles, Users } from '../v1/database/utils/database.js';
import requireAccess from '../v1/middlewares/requireAccess.js';
import hashPassword from '../v1/utils/hashPassword.js';

// Needs a migrated Postgres (see .github/workflows/test.yml).
describe('access gate', () => {
  const id = randomUUID();

  beforeAll(async () => {
    await db('users').insert({ id, first_name: 'Force', last_name: 'Reset', email: `${id}@test.local`, password_hash: await hashPassword('synthetic-pass-1'), username: id, status: 'active', is_verified: true, must_reset_password: true });
  });

  afterAll(async () => {
    await db('roles').where({ user_id: id }).del();
    await db('users').where({ id }).del();
  });

  /** Runs the gate for one request and reports whether it let it through or what it answered. */
  async function run(method: string, path: string) {
    let passed = false;
    let sent: { status: number; body: { code?: string } } | null = null;
    const res = { status: (status: number) => ({ json: (body: { code?: string }) => void (sent = { status, body }) }) } as unknown as Response;
    await requireAccess({ method, path, user: { userId: id } } as unknown as Request, res, () => void (passed = true));
    return { passed, sent: sent as { status: number; body: { code?: string } } | null };
  }

  test('a flagged user can reach only /me, /me/password and /logout', async () => {
    expect((await run('GET', '/me')).passed).toBe(true);
    expect((await run('POST', '/me/password')).passed).toBe(true);
    expect((await run('POST', '/logout')).passed).toBe(true);
    const blocked = await run('GET', '/risks');
    expect(blocked.passed).toBe(false);
    expect(blocked.sent?.status).toBe(403);
    expect(blocked.sent?.body.code).toBe('PASSWORD_RESET_REQUIRED');
  });

  test('with the flag cleared a user with no role is still blocked, and a role opens everything', async () => {
    await Users.setMustResetPassword(id, false);
    const noRole = await run('GET', '/risks');
    expect(noRole.passed).toBe(false);
    expect(noRole.sent?.body.code).toBe('NO_ROLE');
    expect((await run('GET', '/me')).passed).toBe(true);
    await Roles.setRoleGrants(id, ['Risk Officer'], [], [], id);
    expect((await run('GET', '/risks')).passed).toBe(true);
    await Users.setMustResetPassword(id, true);
    expect((await run('GET', '/risks')).passed).toBe(false);
  });

  test('setting a new password through the reset flow clears the flag', async () => {
    await Users.updateUserPassword({ userId: id, passwordHash: await hashPassword('synthetic-pass-2') });
    expect((await db('users').where({ id }).first('must_reset_password')).must_reset_password).toBe(false);
  });
});
