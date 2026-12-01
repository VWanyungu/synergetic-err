import { afterAll, describe, expect, test } from 'bun:test';
import { randomUUID } from 'crypto';
import db from '../v1/database/dbSetup.js';
import { Roles, primaryRole, wantedRoles } from '../v1/database/utils/database.js';
import { roleNeeds } from '../v1/routers/usersRouter.js';
import { divisionListScope } from '../v1/utils/scope.js';

describe('role helpers', () => {
  test('globalRoles wins, the deprecated globalRole is a one-item set, null clears, absent leaves alone', () => {
    expect(wantedRoles({ globalRoles: ['A', 'A', 'B'], globalRole: 'C' })).toEqual(['A', 'B']);
    expect(wantedRoles({ globalRole: 'C' })).toEqual(['C']);
    expect(wantedRoles({ globalRole: null })).toEqual([]);
    expect(wantedRoles({})).toBeUndefined();
  });

  test('primaryRole picks the most privileged', () => {
    expect(primaryRole(['Division Lead', 'Risk Champion', 'Admin'])).toBe('Admin');
    expect(primaryRole(['Division Lead', 'Risk Champion'])).toBe('Risk Champion');
    expect(primaryRole([])).toBeNull();
  });

  test('roleNeeds asks for each scope the role set requires', () => {
    expect(roleNeeds(['Risk Champion', 'Division Lead'], 'd', null)).toMatch(/division/i);
    expect(roleNeeds(['Risk Champion', 'Division Lead'], null, 'v')).toMatch(/department/i);
    expect(roleNeeds(['Risk Champion', 'Division Lead'], 'd', 'v')).toBeNull();
    expect(roleNeeds(['Risk Officer'], null, null)).toBeNull();
  });
});

// Needs a migrated Postgres (see .github/workflows/test.yml).
describe('Roles.setGlobalRoles', () => {
  const id = randomUUID();
  const active = () => db('roles').where({ user_id: id }).whereNull('revoked_at');

  afterAll(async () => {
    await db('roles').where({ user_id: id }).del();
    await db('users').where({ id }).del();
  });

  test('writes only the difference and keeps unchanged grants', async () => {
    await db('users').insert({ id, first_name: 'Multi', last_name: 'Role', email: `${id}@test.local`, password_hash: 'x', username: id, status: 'active', is_verified: true });
    await Roles.setGlobalRoles(id, ['Risk Champion', 'Division Lead'], id);
    const before = await active().where({ role: 'Risk Champion' }).first('attribute_id', 'granted_at');
    expect((await active().pluck('role')).sort()).toEqual(['Division Lead', 'Risk Champion']);

    await Roles.setGlobalRoles(id, ['Risk Champion', 'Risk Officer'], id);
    expect((await active().pluck('role')).sort()).toEqual(['Risk Champion', 'Risk Officer']);
    const after = await active().where({ role: 'Risk Champion' }).first('attribute_id', 'granted_at');
    expect(after).toEqual(before);

    await Roles.setGlobalRoles(id, [], id);
    expect(await active().pluck('role')).toEqual([]);
  });

  test('the same role cannot be active twice', async () => {
    await Roles.setGlobalRoles(id, ['Risk Officer'], id);
    expect(Roles.grant(id, 'Risk Officer', id)).rejects.toThrow();
  });

  test('division list: leads see only their own, department roles see none, managers see all', async () => {
    const [division] = await db('divisions').limit(1).pluck('id');
    await db('users').where({ id }).update({ division_id: division });
    const scope = async (roles: string[]) => (await Roles.setGlobalRoles(id, roles, id), divisionListScope(id));
    expect(await scope(['Risk Champion'])).toEqual({ none: true });
    expect(await scope(['Risk Champion', 'Division Lead'])).toEqual({ only: division });
    expect(await scope(['Division Lead'])).toEqual({ only: division });
    expect(await scope(['Division Lead', 'Risk Officer'])).toEqual({ all: true });
  });
});
