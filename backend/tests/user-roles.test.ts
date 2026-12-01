import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { randomUUID } from 'crypto';
import db from '../v1/database/dbSetup.js';
import { Roles, expandGrants, primaryRole, wantedRoles, wantedScopes } from '../v1/database/utils/database.js';
import { roleNeeds } from '../v1/routers/usersRouter.js';
import { divisionListScope, pickDepartments, scopedDepartment, scopedDivision, scopes } from '../v1/utils/scope.js';

describe('role helpers', () => {
  test('globalRoles wins, the deprecated globalRole is a one-item set, null clears, absent leaves alone', () => {
    expect(wantedRoles({ globalRoles: ['A', 'A', 'B'], globalRole: 'C' })).toEqual(['A', 'B']);
    expect(wantedRoles({ globalRole: 'C' })).toEqual(['C']);
    expect(wantedRoles({ globalRole: null })).toEqual([]);
    expect(wantedRoles({})).toBeUndefined();
  });

  test('deprecated single department/division are one-item sets', () => {
    expect(wantedScopes({ departmentId: 'd', divisionId: null })).toMatchObject({ departmentIds: ['d'], divisionIds: [] });
    expect(wantedScopes({ departmentIds: ['a', 'b'], departmentId: 'x' }).departmentIds).toEqual(['a', 'b']);
    expect(wantedScopes({}).departmentIds).toBeUndefined();
  });

  test('primaryRole picks the most privileged', () => {
    expect(primaryRole(['Division Lead', 'Risk Champion', 'Admin'])).toBe('Admin');
    expect(primaryRole(['Division Lead', 'Risk Champion'])).toBe('Risk Champion');
    expect(primaryRole([])).toBeNull();
  });

  test('roleNeeds asks for each scope the role set requires', () => {
    expect(roleNeeds(['Risk Champion', 'Division Lead'], ['d'], [])).toMatch(/division/i);
    expect(roleNeeds(['Risk Champion', 'Division Lead'], [], ['v'])).toMatch(/department/i);
    expect(roleNeeds(['Risk Champion', 'Division Lead'], ['d'], ['v'])).toBeNull();
    expect(roleNeeds(['Risk Officer'], [], [])).toBeNull();
  });

  test('expandGrants repeats scoped roles per scope and keeps a scopeless one', () => {
    const g = expandGrants(['Risk Champion', 'Division Lead', 'Risk Officer'], ['d1', 'd2'], ['v1']);
    expect(g.map((x) => `${x.role}:${x.departmentId ?? ''}:${x.divisionId ?? ''}`).sort()).toEqual(['Division Lead::v1', 'Risk Champion:d1:', 'Risk Champion:d2:', 'Risk Officer::']);
    expect(expandGrants(['Risk Champion'], [], [])).toEqual([{ role: 'Risk Champion', departmentId: null, divisionId: null }]);
  });

  test('pickDepartments narrows a restricted user to the one they asked for only if it is theirs', () => {
    expect(pickDepartments(['a', 'b'], undefined)).toEqual(['a', 'b']);
    expect(pickDepartments(['a', 'b'], 'b')).toEqual(['b']);
    expect(pickDepartments(['a', 'b'], 'x')).toEqual(['a', 'b']);
    expect(pickDepartments([], 'x')).toEqual([]);
    expect(pickDepartments(null, 'x')).toEqual(['x']);
    expect(pickDepartments(null, undefined)).toBeUndefined();
  });
});

// Needs a migrated Postgres (see .github/workflows/test.yml).
describe('scoped role grants', () => {
  const id = randomUUID();
  let d: string[] = [];
  let v: string[] = [];
  const active = () => db('roles').where({ user_id: id }).whereNull('revoked_at');
  const set = (roles: string[], depts: string[] = [], divs: string[] = []) => Roles.setRoleGrants(id, roles, depts, divs, id);

  beforeAll(async () => {
    d = await db('departments').limit(2).pluck('id');
    v = await db('divisions').limit(2).pluck('id');
    await db('users').insert({ id, first_name: 'Multi', last_name: 'Role', email: `${id}@test.local`, password_hash: 'x', username: id, status: 'active', is_verified: true });
  });

  afterAll(async () => {
    await db('roles').where({ user_id: id }).del();
    await db('users').where({ id }).del();
  });

  test('writes only the difference and keeps unchanged grants', async () => {
    await set(['Risk Champion', 'Division Lead'], [d[0]!], [v[0]!]);
    const before = await active().where({ role: 'Risk Champion' }).first('attribute_id', 'granted_at');
    await set(['Risk Champion', 'Risk Officer'], [d[0]!], []);
    expect((await active().pluck('role')).sort()).toEqual(['Risk Champion', 'Risk Officer']);
    expect(await active().where({ role: 'Risk Champion' }).first('attribute_id', 'granted_at')).toEqual(before);
    await set([]);
    expect(await active().pluck('role')).toEqual([]);
  });

  test('one role can be held for two departments, and only one can be dropped', async () => {
    await set(['Risk Champion'], d);
    expect(await active().where({ role: 'Risk Champion' }).pluck('department_id')).toHaveLength(2);
    expect((await scopedDepartment(id))?.sort()).toEqual([...d].sort());
    await set(['Risk Champion'], [d[1]!]);
    expect(await scopedDepartment(id)).toEqual([d[1]!]);
  });

  test('the same grant cannot be active twice', async () => {
    await set(['Risk Champion'], [d[0]!]);
    const dup = async () => void (await db('roles').insert({ attribute_id: randomUUID(), user_id: id, role: 'Risk Champion', scope_type: 'global', department_id: d[0], granted_by: id }));
    expect(dup()).rejects.toThrow();
  });

  test('a department role with no department sees nothing, not everything', async () => {
    await set(['Risk Champion']);
    expect(await scopedDepartment(id)).toEqual([]);
  });

  test('Champion + Division Lead: department set plus the division union; pure Division Lead only divisions', async () => {
    await set(['Risk Champion', 'Division Lead'], d, v);
    const s = await scopes(id);
    expect(s.departments?.sort()).toEqual([...d].sort());
    expect(s.alsoDivisions?.sort()).toEqual([...v].sort());
    expect(s.divisions).toBeNull();
    expect(await scopedDivision(id)).toBeNull();

    await set(['Division Lead'], [], v);
    expect((await scopedDivision(id))?.sort()).toEqual([...v].sort());
    expect(await scopedDepartment(id)).toBeNull();
  });

  test('division list: leads see only their own, department roles see none, managers see all', async () => {
    await set(['Risk Champion'], d);
    expect(await divisionListScope(id)).toEqual({ none: true });
    await set(['Risk Champion', 'Division Lead'], d, [v[0]!]);
    expect(await divisionListScope(id)).toEqual({ only: [v[0]!] });
    await set(['Division Lead', 'Risk Officer'], [], v);
    expect(await divisionListScope(id)).toEqual({ all: true });
    expect(await scopedDepartment(id)).toBeNull();
  });
});
