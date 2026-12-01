import db from '../database/dbSetup.js';

/** Roles that work inside departments. A Department Lead has exactly a Risk Champion's permissions. */
export const DEPARTMENT_ROLES = ['Risk Champion', 'Department Lead'];

/** What a user's active role grants add up to. Department roles scope to departments, Division Lead to divisions. */
async function load(userId: string) {
  const rows: { role: string; department_id: string | null; division_id: string | null }[] = await db('roles')
    .where({ user_id: userId })
    .whereNull('revoked_at')
    .select('role', 'department_id', 'division_id');
  const has = (names: string[]) => rows.some((r) => names.includes(r.role));
  const ids = (names: string[], col: 'department_id' | 'division_id') => [...new Set(rows.filter((r) => names.includes(r.role)).map((r) => r[col]).filter((x): x is string => !!x))];
  return {
    unrestricted: has(['Admin', 'Risk Officer']),
    departmentRole: has(DEPARTMENT_ROLES),
    divisionLead: has(['Division Lead']),
    departments: ids(DEPARTMENT_ROLES, 'department_id'),
    divisions: ids(['Division Lead'], 'division_id'),
  };
}

/**
 * The departments a user is limited to, or null for everyone else. Admin and Risk Officer see every department; a Risk Champion or
 * Department Lead only the ones they hold a grant for. An empty list means a department role with no department: it sees nothing.
 */
export async function scopedDepartment(userId: string): Promise<string[] | null> {
  const s = await load(userId);
  return !s.unrestricted && s.departmentRole ? s.departments : null;
}

/**
 * The divisions a Division Lead may look at, or null for everyone else. A Division Lead is read-only and sees only the risks
 * affecting their divisions; one with none sees nothing.
 */
export async function scopedDivision(userId: string): Promise<string[] | null> {
  const s = await load(userId);
  return !s.unrestricted && !s.departmentRole && s.divisionLead ? s.divisions : null;
}

/**
 * Both scopes from a single lookup (the register needs both). `alsoDivisions` is for someone who is both a department role and a
 * Division Lead: they see the union of their departments' risks and their divisions', and stay editable only in their departments.
 */
export async function scopes(userId: string): Promise<{ departments: string[] | null; divisions: string[] | null; alsoDivisions: string[] | null }> {
  const s = await load(userId);
  const restricted = !s.unrestricted;
  return {
    departments: restricted && s.departmentRole ? s.departments : null,
    divisions: restricted && !s.departmentRole && s.divisionLead ? s.divisions : null,
    alsoDivisions: restricted && s.departmentRole && s.divisionLead ? s.divisions : null,
  };
}

/**
 * Which divisions the division register may list: every one (Admin, Risk Officer, or no role), only the user's own (any Division Lead),
 * or none (a Risk Champion or Department Lead who is not also a Division Lead).
 */
export async function divisionListScope(userId: string): Promise<{ all: true } | { none: true } | { only: string[] }> {
  const s = await load(userId);
  if (s.unrestricted) return { all: true };
  if (s.divisionLead) return { only: s.divisions };
  return s.departmentRole ? { none: true } : { all: true };
}

/** The departments a request covers: a restricted user's own, narrowed to the one they asked for when it is theirs; anyone else's pick or everything (undefined). */
export function pickDepartments(own: string[] | null, requested: string | undefined): string[] | undefined {
  if (own) return requested && own.includes(requested) ? [requested] : own;
  return requested ? [requested] : undefined;
}

/** Express guard: a Division Lead gets a 403 here (dashboard, reports, heat map and so on are not theirs). */
export const denyDivisionLead: import('express').RequestHandler = async (req, res, next) => {
  try {
    if (await scopedDivision(req.user!.userId)) {
      res.status(403).json({ status: 'error', data: null, message: 'Not available for your role.' });
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
};
