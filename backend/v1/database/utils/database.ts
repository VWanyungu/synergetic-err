import { randomUUID } from 'crypto';
import db from '../dbSetup.js';

export interface Paginated<T> {
  users: T[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export interface ScopeRef {
  id: string;
  name: string;
}

export interface UserListItem {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  username: string | null;
  phone_number: string | null;
  status: 'active' | 'deactivated';
  must_reset_password: boolean;
  is_verified: boolean;
  last_login: Date | null;
  created_at: Date;
  /** Deprecated: the highest-priority role. Use `roles`. */
  global_role: RoleName | null;
  roles: RoleName[];
  /** Departments and divisions the user's role grants are scoped to. */
  departments: ScopeRef[];
  divisions: ScopeRef[];
  department_id: string | null;
  department: string | null;
  division_id: string | null;
  division: string | null;
}

export interface UserDetail {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string | null;
  status: 'active' | 'deactivated';
  must_reset_password: boolean;
  /** Deprecated: the highest-priority role. Use `role_names`. */
  global_role: RoleName | null;
  role_names: RoleName[];
  roles: RoleGrantRow[];
  departments: ScopeRef[];
  divisions: ScopeRef[];
  department_id: string | null;
  department: string | null;
  division_id: string | null;
  division: string | null;
  last_login: Date | null;
  created_at: Date;
}

export interface UpdateUserInput {
  email?: string;
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  /** Deprecated: single role. Use `globalRoles`. */
  globalRole?: RoleName | null;
  globalRoles?: RoleName[];
  departmentIds?: string[];
  divisionIds?: string[];
  /** Deprecated: one department. Use `departmentIds`. */
  departmentId?: string | null;
  /** Deprecated: one division. Use `divisionIds`. */
  divisionId?: string | null;
}

export interface AdminCreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  /** Deprecated: single role. Use `globalRoles`. */
  globalRole?: RoleName | null;
  globalRoles?: RoleName[];
  departmentIds?: string[];
  divisionIds?: string[];
  /** Deprecated: one department. Use `departmentIds`. */
  departmentId?: string | null;
  /** Deprecated: one division. Use `divisionIds`. */
  divisionId?: string | null;
}

export interface UserAuthView {
  userId: string | null;
  email: string | null;
  passwordHash: string | null;
  firstName: string | null;
  status: string | null;
  mustResetPassword: boolean;
}

export interface CreateUserInput {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  username: string;
  isVerified?: boolean;
}

export interface UpdatePasswordInput {
  userId: string;
  passwordHash: string;
}

/** The role set a request asks for: `globalRoles` wins, the deprecated `globalRole` is a one-item set (null clears), undefined means leave alone. */
export function wantedRoles(input: { globalRoles?: RoleName[]; globalRole?: RoleName | null }): RoleName[] | undefined {
  if (input.globalRoles !== undefined) return [...new Set(input.globalRoles)];
  if (input.globalRole !== undefined) return input.globalRole ? [input.globalRole] : [];
  return undefined;
}

type ScopeInput = { globalRoles?: RoleName[]; globalRole?: RoleName | null; departmentIds?: string[]; departmentId?: string | null; divisionIds?: string[]; divisionId?: string | null };

/** What a request asks for: roles, departments, divisions. undefined means leave that part alone. The deprecated single ids are one-item sets. */
export function wantedScopes(input: ScopeInput) {
  const one = (ids: string[] | undefined, id: string | null | undefined) => ids ?? (id === undefined ? undefined : id ? [id] : []);
  return { roles: wantedRoles(input), departmentIds: one(input.departmentIds, input.departmentId), divisionIds: one(input.divisionIds, input.divisionId) };
}

export const DEPARTMENT_ROLE_NAMES = ['Risk Champion', 'Department Lead'];

export interface GrantSpec {
  role: RoleName;
  departmentId: string | null;
  divisionId: string | null;
}

/** One grant per role, repeated per department (Champion, Department Lead) or per division (Division Lead). A scoped role with no scope keeps one null-scoped grant, which sees nothing. */
export function expandGrants(roles: RoleName[], departmentIds: string[], divisionIds: string[]): GrantSpec[] {
  return [...new Set(roles)].flatMap((role): GrantSpec[] => {
    if (DEPARTMENT_ROLE_NAMES.includes(role)) return (departmentIds.length ? departmentIds : [null]).map((departmentId) => ({ role, departmentId, divisionId: null }));
    if (role === 'Division Lead') return (divisionIds.length ? divisionIds : [null]).map((divisionId) => ({ role, departmentId: null, divisionId }));
    return [{ role, departmentId: null, divisionId: null }];
  });
}

/** Deprecated single-role view for old clients: the most privileged role held. */
const PRIORITY = ['Admin', 'Risk Officer', 'Department Lead', 'Risk Champion', 'Division Lead'];
export function primaryRole(roles: RoleName[]): RoleName | null {
  return [...roles].sort((a, b) => (PRIORITY.indexOf(a) + 1 || 99) - (PRIORITY.indexOf(b) + 1 || 99))[0] ?? null;
}

export class Users {
  static async getAllUsers({
    page = 1,
    limit = 10,
    search,
    globalRole,
    status,
  }: {
    page?: number;
    limit?: number;
    search?: string;
    globalRole?: RoleName;
    status?: 'active' | 'deactivated';
  }): Promise<Paginated<UserListItem> & { activeCount: number }> {
    const offset = (page - 1) * limit;
    const base = db('users');
    if (search) {
      const term = `%${search.toLowerCase()}%`;
      base.where((qb) => {
        qb.whereRaw('lower(first_name || \' \' || last_name) like ?', [term]).orWhereRaw('lower(email) like ?', [
          term,
        ]);
      });
    }
    if (status) base.where({ status });
    if (globalRole) {
      base.whereExists(
        db('roles')
          .whereRaw('roles.user_id = users.id')
          .andWhere({ role: globalRole, scope_type: 'global' })
          .whereNull('revoked_at'),
      );
    }

    const countRows = await base.clone().count<{ count: string }[]>('id as count');
    const total = Number(countRows[0]?.count ?? 0);
    const [activeRow] = await db('users').where({ status: 'active' }).count<{ count: string }[]>('id as count');
    const activeCount = activeRow?.count ?? '0';

    const rows = await base
      .clone()
      .select(
        'id',
        'first_name',
        'last_name',
        'email',
        'username',
        'phone_number',
        'status',
        'must_reset_password',
        'is_verified',
        'last_login',
        'created_at',
        'department_id',
        'division_id',
      )
      .limit(limit)
      .offset(offset)
      .orderBy('id');

    const ids = rows.map((r) => r.id);
    const roleRows = ids.length
      ? await db('roles')
          .select('user_id', 'role', 'department_id', 'division_id')
          .whereIn('user_id', ids)
          .andWhere({ scope_type: 'global' })
          .whereNull('revoked_at')
          .orderBy('granted_at')
      : [];

    const departments: { id: string; name: string }[] = await db('departments').select('id', 'name');
    const divisions: { id: string; name: string }[] = await db('divisions').select('id', 'name');
    const refs = (list: { id: string; name: string }[], wanted: (string | null)[]): ScopeRef[] =>
      [...new Set(wanted.filter((x): x is string => !!x))].flatMap((id) => list.filter((x) => x.id === id));
    const users: UserListItem[] = rows.map((row) => {
      const mine = roleRows.filter((r) => r.user_id === row.id);
      const names = [...new Set(mine.map((r) => r.role as RoleName))];
      return {
      ...row,
      roles: names,
      departments: refs(departments, mine.map((r) => r.department_id)),
      divisions: refs(divisions, mine.map((r) => r.division_id)),
      global_role: primaryRole(names),
      department: departments.find((d) => d.id === row.department_id)?.name ?? null,
      division: divisions.find((d) => d.id === row.division_id)?.name ?? null,
      };
    });

    return {
      users,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      activeCount: Number(activeCount ?? 0),
    };
  }

  static async getUserById(id: string): Promise<UserDetail | null> {
    const user = await db('users')
      .select('id', 'first_name', 'last_name', 'email', 'phone_number', 'status', 'must_reset_password', 'department_id', 'division_id', 'last_login', 'created_at')
      .where({ id })
      .first();
    if (!user) return null;
    const department = user.department_id ? ((await db('departments').where({ id: user.department_id }).first('name'))?.name ?? null) : null;
    const division = user.division_id ? ((await db('divisions').where({ id: user.division_id }).first('name'))?.name ?? null) : null;

    const roles = await db('roles')
      .select('attribute_id', 'user_id', 'role', 'scope_type', 'program_id', 'project_id', 'department_id', 'division_id', 'granted_by', 'granted_at')
      .orderBy('granted_at')
      .where({ user_id: id })
      .whereNull('revoked_at');

    const names = [...new Set(roles.filter((r) => r.scope_type === 'global').map((r) => r.role as RoleName))];
    const scoped = async (table: 'departments' | 'divisions', ids: (string | null)[]): Promise<ScopeRef[]> => {
      const want = [...new Set(ids.filter((x): x is string => !!x))];
      const found: ScopeRef[] = want.length ? await db(table).whereIn('id', want).select('id', 'name') : [];
      return want.flatMap((w) => found.filter((f) => f.id === w));
    };
    const [departments, divisions] = await Promise.all([scoped('departments', roles.map((r) => r.department_id)), scoped('divisions', roles.map((r) => r.division_id))]);
    return { ...user, department, division, global_role: primaryRole(names), role_names: names, roles, departments, divisions };
  }

  static async updateUser(id: string, input: UpdateUserInput, actorId: string): Promise<UserDetail | null> {
    const current = await Users.getUserById(id);
    if (!current) return null;
    const want = wantedScopes(input);
    const patch: Record<string, unknown> = {};
    if (input.email !== undefined) patch.email = input.email;
    if (input.firstName !== undefined) patch.first_name = input.firstName;
    if (input.lastName !== undefined) patch.last_name = input.lastName;
    if (input.phone !== undefined) patch.phone_number = input.phone;
    if (input.departmentId !== undefined) patch.department_id = input.departmentId;
    if (input.divisionId !== undefined) patch.division_id = input.divisionId;
    // The user's home department/division is display only; keep it inside their scope when they have one.
    if (want.departmentIds?.length && !want.departmentIds.includes(current.department_id ?? '')) patch.department_id = want.departmentIds[0];
    if (want.divisionIds?.length && !want.divisionIds.includes(current.division_id ?? '')) patch.division_id = want.divisionIds[0];
    if (Object.keys(patch).length) {
      patch.updated_at = db.fn.now();
      await db('users').where({ id }).update(patch);
    }
    if (want.roles !== undefined || want.departmentIds !== undefined || want.divisionIds !== undefined) {
      await Roles.setRoleGrants(
        id,
        want.roles ?? current.role_names,
        want.departmentIds ?? current.departments.map((d) => d.id),
        want.divisionIds ?? current.divisions.map((d) => d.id),
        actorId,
      );
    }
    return Users.getUserById(id);
  }

  static async setStatus(id: string, status: 'active' | 'deactivated'): Promise<UserDetail | null> {
    const affected = await db('users').where({ id }).update({ status, updated_at: db.fn.now() });
    if (!affected) return null;
    return Users.getUserById(id);
  }

  static async setMustResetPassword(id: string, value: boolean): Promise<UserDetail | null> {
    const affected = await db('users').where({ id }).update({ must_reset_password: value, updated_at: db.fn.now() });
    if (!affected) return null;
    return Users.getUserById(id);
  }

  /** Marks every access token issued before now as invalid (checked against the token's
   *  `iat` in authenticateToken). Returns the cutoff so the caller can seed the cache
   *  immediately, or null if the user doesn't exist. */
  static async invalidateSessions(id: string): Promise<Date | null> {
    const [row] = await db('users')
      .where({ id })
      .update({ tokens_invalidated_at: db.fn.now(), updated_at: db.fn.now() })
      .returning<{ tokens_invalidated_at: Date }[]>('tokens_invalidated_at');
    return row ? row.tokens_invalidated_at : null;
  }

  static async getTokensInvalidatedAt(id: string): Promise<Date | null> {
    const row = await db('users').select('tokens_invalidated_at').where({ id }).first();
    return row?.tokens_invalidated_at ?? null;
  }

  static async createUserAdmin(
    input: AdminCreateUserInput,
    passwordHash: string,
    actorId: string,
  ): Promise<UserDetail | null> {
    const id = randomUUID();
    const want = wantedScopes(input);
    await db('users').insert({
      id,
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
      password_hash: passwordHash,
      username: input.email.split('@')[0],
      phone_number: input.phone ?? null,
      department_id: want.departmentIds?.[0] ?? null,
      division_id: want.divisionIds?.[0] ?? null,
      status: 'active',
      must_reset_password: true,
      is_verified: false,
    });
    if (want.roles?.length) await Roles.setRoleGrants(id, want.roles, want.departmentIds ?? [], want.divisionIds ?? [], actorId);
    return Users.getUserById(id);
  }

  static async getSingleUserByEmail(email: string): Promise<UserAuthView> {
    const [user] = await db('users')
      .select<{ id: string; email: string; password_hash: string; first_name: string; status: string; must_reset_password: boolean }[]>(
        'id',
        'email',
        'password_hash',
        'first_name',
        'status',
        'must_reset_password',
      )
      .where('email', email);

    if (!user) return { userId: null, email: null, passwordHash: null, firstName: null, status: null, mustResetPassword: false };

    return { userId: user.id, email: user.email, passwordHash: user.password_hash, firstName: user.first_name, status: user.status, mustResetPassword: user.must_reset_password };
  }

  static async createUser(input: CreateUserInput): Promise<{ userId: string; email: string }> {
    const [user] = await db('users')
      .insert({
        id: input.id,
        first_name: input.firstName,
        last_name: input.lastName,
        email: input.email,
        password_hash: input.passwordHash,
        username: input.username,
        is_verified: input.isVerified ?? false,
      })
      .returning<{ id: string; email: string }[]>(['id', 'email']);

    if (!user) throw new Error('Failed to create user');
    return { userId: user.id, email: user.email };
  }

  static async updateUserPassword(
    input: UpdatePasswordInput,
  ): Promise<{ status: 'success' | 'fail'; error: string | null }> {
    try {
      const affected = await db('users')
        .where('id', input.userId)
        .update({ password_hash: input.passwordHash, must_reset_password: false });

      if (affected === 0) return { status: 'fail', error: 'User not found' };
      return { status: 'success', error: null };
    } catch (err) {
      return { status: 'fail', error: err instanceof Error ? err.message : 'Unknown error' };
    }
  }
}

export class Tokens {
  static async getRefreshToken(token: string): Promise<{ refreshToken: string | null }> {
    const [row] = await db('refreshTokens').select('refresh_token').where('refresh_token', token);
    return { refreshToken: row ? row.refresh_token : null };
  }

  static async storeRefreshToken(userId: string, token: string): Promise<void> {
    await db('refreshTokens').insert({ user_id: userId, refresh_token: token });
  }

  static async deleteRefreshToken(token: string): Promise<{ deletedToken: string | null }> {
    const [deleted] = await db('refreshTokens')
      .where('refresh_token', token)
      .del()
      .returning<{ refresh_token: string }[]>('refresh_token');
    return { deletedToken: deleted ? deleted.refresh_token : null };
  }

  static async deleteAllRefreshTokensForUser(userId: string): Promise<void> {
    await db('refreshTokens').where({ user_id: userId }).del();
  }

  static async blacklistToken(token: string): Promise<void> {
    await db('tokens').insert({ token }).onConflict('token').ignore();
  }

  static async checkBlacklistToken(token: string): Promise<boolean> {
    const row = await db('tokens').select('id').where('token', token).first();
    return !!row;
  }
}

/** Role names are DB-driven (see `access_role`), not a hardcoded union — any string the
 *  catalog accepts is valid. `scope_type`/`program_id`/`project_id` exist on the schema for
 *  forward compatibility, but this app has no programs/projects, so the app only ever grants
 *  and checks `global` roles. */
export type RoleName = string;
export type ScopeType = 'global' | 'program' | 'project';

export interface RoleGrant {
  role: RoleName;
  scope_type: ScopeType;
  program_id: number | null;
  project_id: string | null;
}

export interface RoleGrantRow extends RoleGrant {
  department_id?: string | null;
  division_id?: string | null;
  attribute_id: string;
  user_id: string;
  granted_by: string;
  granted_at: Date;
}

export class Roles {
  /**
   * Makes the user's active grants exactly the roles expanded over their departments and divisions. Only the difference is
   * written, so a grant that stays keeps its original date and grantor.
   */
  static async setRoleGrants(userId: string, roles: RoleName[], departmentIds: string[], divisionIds: string[], actorId: string): Promise<void> {
    const key = (g: { role: string; departmentId: string | null; divisionId: string | null }) => `${g.role}|${g.departmentId ?? ''}|${g.divisionId ?? ''}`;
    const wanted = expandGrants(roles, departmentIds, divisionIds);
    await db.transaction(async (trx) => {
      const held: { attribute_id: string; role: string; department_id: string | null; division_id: string | null }[] = await trx('roles')
        .where({ user_id: userId, scope_type: 'global' })
        .whereNull('revoked_at')
        .select('attribute_id', 'role', 'department_id', 'division_id');
      const heldKeys = new Set(held.map((h) => key({ role: h.role, departmentId: h.department_id, divisionId: h.division_id })));
      const wantedKeys = new Set(wanted.map(key));
      const removed = held.filter((h) => !wantedKeys.has(key({ role: h.role, departmentId: h.department_id, divisionId: h.division_id }))).map((h) => h.attribute_id);
      const added = wanted.filter((g) => !heldKeys.has(key(g)));
      if (removed.length) {
        await trx('roles')
          .whereIn('attribute_id', removed)
          .update({ revoked_by: actorId, revoked_at: trx.fn.now(), revoke_reason: 'Removed via admin role change' });
      }
      if (added.length) {
        await trx('roles').insert(
          added.map((g) => ({ attribute_id: randomUUID(), user_id: userId, role: g.role, scope_type: 'global', program_id: null, project_id: null, department_id: g.departmentId, division_id: g.divisionId, granted_by: actorId })),
        );
      }
    });
  }

  static async getRoles(userId: string): Promise<RoleGrant[]> {
    return db('roles')
      .select('role', 'scope_type', 'program_id', 'project_id')
      .where({ user_id: userId })
      .whereNull('revoked_at');
  }

  static async grant(userId: string, role: RoleName, grantedBy: string): Promise<string> {
    const attributeId = randomUUID();
    await db('roles').insert({
      attribute_id: attributeId,
      user_id: userId,
      role,
      scope_type: 'global',
      program_id: null,
      project_id: null,
      granted_by: grantedBy,
    });
    return attributeId;
  }

  static async revoke(attributeId: string, revokedBy: string, reason: string | null): Promise<RoleGrantRow | null> {
    const [row] = await db('roles')
      .where({ attribute_id: attributeId })
      .whereNull('revoked_at')
      .update({ revoked_by: revokedBy, revoked_at: db.fn.now(), revoke_reason: reason })
      .returning(['attribute_id', 'user_id', 'role', 'scope_type', 'program_id', 'project_id', 'granted_by', 'granted_at']);
    return row ?? null;
  }

  static async list({
    userId,
    page = 1,
    limit = 10,
  }: { userId?: string; page?: number; limit?: number }): Promise<{
    roles: (RoleGrantRow & { first_name: string; last_name: string; email: string })[];
    pagination: { page: number; limit: number; total: number; pages: number };
  }> {
    const base = db('roles').whereNull('revoked_at');
    if (userId) base.where({ user_id: userId });

    const countRows = await base.clone().count<{ count: string }[]>('attribute_id as count');
    const total = Number(countRows[0]?.count ?? 0);

    const roles = await base
      .clone()
      .join('users', 'users.id', 'roles.user_id')
      .select(
        'roles.attribute_id',
        'roles.user_id',
        'roles.role',
        'roles.scope_type',
        'roles.program_id',
        'roles.project_id',
        'roles.granted_by',
        'roles.granted_at',
        'users.first_name',
        'users.last_name',
        'users.email',
      )
      .orderBy('roles.granted_at', 'desc')
      .limit(limit)
      .offset((page - 1) * limit);

    return { roles, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
  }

  static async getById(attributeId: string): Promise<RoleGrantRow | null> {
    const row = await db('roles')
      .select('attribute_id', 'user_id', 'role', 'scope_type', 'program_id', 'project_id', 'granted_by', 'granted_at')
      .where({ attribute_id: attributeId })
      .whereNull('revoked_at')
      .first();
    return row ?? null;
  }
}

export interface AccessRoleRow {
  access_role_id: number;
  name: string;
  is_system: boolean;
  sort_order: number;
  is_active: boolean;
}

export interface AccessRoleCreateInput {
  name: string;
  sort_order: number;
  is_active?: boolean;
}

export interface AccessRoleUpdateInput {
  name?: string;
  sort_order?: number;
  is_active?: boolean;
}

/** Catalog of grantable role names backing the `roles` grant table's FK. */
export class AccessRoles {
  static async list({ includeInactive = false }: { includeInactive?: boolean } = {}): Promise<AccessRoleRow[]> {
    const base = db('access_role');
    if (!includeInactive) base.where({ is_active: true });
    return base.select('access_role_id', 'name', 'is_system', 'sort_order', 'is_active').orderBy('sort_order', 'asc');
  }

  static async getById(id: number): Promise<AccessRoleRow | null> {
    const row = await db('access_role').where({ access_role_id: id }).first();
    return row ?? null;
  }

  static async getByName(name: string): Promise<AccessRoleRow | null> {
    const row = await db('access_role').where({ name }).first();
    return row ?? null;
  }

  static async create(input: AccessRoleCreateInput): Promise<AccessRoleRow> {
    const [row] = await db('access_role')
      .insert({ ...input, is_active: input.is_active ?? true })
      .returning(['access_role_id', 'name', 'is_system', 'sort_order', 'is_active']);
    return row;
  }

  static async update(id: number, input: AccessRoleUpdateInput): Promise<AccessRoleRow | null> {
    const [row] = await db('access_role')
      .where({ access_role_id: id })
      .update(input)
      .returning(['access_role_id', 'name', 'is_system', 'sort_order', 'is_active']);
    return row ?? null;
  }

  static async deactivate(id: number): Promise<AccessRoleRow | null> {
    const [row] = await db('access_role')
      .where({ access_role_id: id })
      .update({ is_active: false })
      .returning(['access_role_id', 'name', 'is_system', 'sort_order', 'is_active']);
    return row ?? null;
  }
}
