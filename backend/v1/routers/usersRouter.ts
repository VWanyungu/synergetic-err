import express from 'express';
import db from '../database/dbSetup.js';
import { Users, Tokens, AccessRoles, wantedScopes } from '../database/utils/database.js';
import type { AdminCreateUserInput, UpdateUserInput } from '../database/utils/database.js';
import { Cache } from '../database/utils/cache.js';
import authorize from '../middlewares/authorize.js';
import hashPassword from '../utils/hashPassword.js';
import { SEED_PASSWORD_HASH } from '../seeds/01_users.js';
import { sendRouteError } from '../utils/errors.js';
import {
  userIdParamSchema,
  listUsersQuerySchema,
  adminCreateUserSchema,
  updateUserSchema,
  setUserStatusSchema,
  setForcePasswordResetSchema,
  setUserPasswordSchema,
} from '../utils/validation.js';

const router = express.Router();

// Admins and Risk Officers manage users. A Risk Officer may not create Admins or touch Admin accounts (no climbing the ladder).
const canRead = authorize(['Risk Officer']);
const canWrite = authorize(['Risk Officer']);

const actorIsAdmin = (req: express.Request) => !!req.user!.role.some((g) => g.role === 'Admin' && g.scope_type === 'global');
const isAdminUser = async (id: string) => !!(await db('roles').where({ user_id: id, role: 'Admin' }).whereNull('revoked_at').first('attribute_id'));

/** Returns a message when this actor may not act on this user, otherwise null. */
async function forbidden(req: express.Request, targetId: string): Promise<string | null> {
  if (!actorIsAdmin(req) && (await isAdminUser(targetId))) return 'Only an Admin can change an Admin account.';
  return null;
}

/** What the role set needs in order to be usable, or null when it is fine. Department roles need a department, a Division Lead a division; one person may hold several of each. */
export function roleNeeds(roles: string[], departmentIds: string[], divisionIds: string[]): string | null {
  const dept = roles.find((r) => r === 'Risk Champion' || r === 'Department Lead');
  if (dept && departmentIds.length === 0) return `A ${dept} needs at least one department.`;
  if (roles.includes('Division Lead') && divisionIds.length === 0) return 'A Division Lead needs at least one division.';
  return null;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Ends every session of a user: refresh tokens are deleted and the access token cut-off moves to now. */
async function revokeSessions(id: string): Promise<Date | null> {
  const invalidatedAt = await Users.invalidateSessions(id);
  if (!invalidatedAt) return null;
  await Tokens.deleteAllRefreshTokensForUser(id);
  await Cache.set(`session_invalidated_${id}`, invalidatedAt.getTime(), { ex: 900 });
  return invalidatedAt;
}

/** Every role must be a currently-active entry in the access_role catalog. */
async function areGrantable(roles: string[] | undefined): Promise<boolean> {
  const found = await Promise.all((roles ?? []).map((r) => AccessRoles.getByName(r)));
  return found.every((r) => !!r && r.is_active);
}

router.get('/', canRead, async (req, res) => {
  const type = (req.query.type as string | undefined) ?? (req.body as { type?: string })?.type;
  const inputEmail =
    (req.query.inputEmail as string | undefined) ?? (req.body as { inputEmail?: string })?.inputEmail;

  switch (type) {
    case 'multiple': {
      const { error, value } = listUsersQuerySchema.validate(req.query, { abortEarly: false, stripUnknown: true });
      if (error) {
        res.status(400).json({ status: 'error', data: null, message: error.message });
        return;
      }
      const { page, limit, search, globalRole, status } = value;
      try {
        const response = await Users.getAllUsers({ page, limit, search, globalRole, status });
        res.status(200).json({
          status: 'success',
          data: { response },
          message: 'Users retrieved successfully',
        });
      } catch (err) {
        sendRouteError(res, err);
      }
      return;
    }

    case 'single': {
      try {
        if (!inputEmail) {
          res.status(400).json({ status: 'error', data: null, message: 'inputEmail required' });
          return;
        }
        const user = await Users.getSingleUserByEmail(inputEmail);
        if (!user.email) {
          res.status(404).json({ status: 'error', data: null, message: 'User not found' });
          return;
        }
        res.status(200).json({
          status: 'success',
          data: { email: user.email },
          message: 'User retrieved successfully',
        });
      } catch (err) {
        sendRouteError(res, err);
      }
      return;
    }

    default:
      res.status(400).json({
        status: 'error',
        data: null,
        message: 'Specify type of fetch in request body',
      });
  }
});

router.get('/:id', canRead, async (req, res) => {
  const { error, value } = userIdParamSchema.validate(req.params);
  if (error) {
    res.status(400).json({ status: 'error', data: null, message: error.message });
    return;
  }
  try {
    const user = await Users.getUserById((value as { id: string }).id);
    if (!user) {
      res.status(404).json({ status: 'error', data: null, message: 'User not found' });
      return;
    }
    res.status(200).json({ status: 'success', data: { user }, message: 'User retrieved successfully' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

// Admin-created user — no password field in the UI, so we set the seed default password.
// They are flagged must_reset_password and have to choose their own at first sign-in.
router.post('/', canWrite, async (req, res) => {
  const { error, value } = adminCreateUserSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    res.status(400).json({ status: 'error', data: null, message: error.message });
    return;
  }
  const input = value as AdminCreateUserInput;
  const want = wantedScopes(input);
  const wanted = want.roles ?? [];
  if (wanted.length === 0) {
    res.status(400).json({ status: 'error', data: null, message: 'Assign at least one role.' });
    return;
  }
  if (!(await areGrantable(wanted))) {
    res.status(400).json({ status: 'error', data: null, message: 'Unknown or inactive role' });
    return;
  }
  const denied = !actorIsAdmin(req) && wanted.includes('Admin') ? 'Only an Admin can create an Admin.' : roleNeeds(wanted, want.departmentIds ?? [], want.divisionIds ?? []);
  if (denied) {
    res.status(denied.startsWith('Only') ? 403 : 400).json({ status: 'error', data: null, message: denied });
    return;
  }
  try {
    if (await db('users').whereRaw('lower(email) = ?', [input.email.toLowerCase()]).first('id')) {
      res.status(409).json({ status: 'error', data: null, message: 'A user with this email already exists.' });
      return;
    }
    const user = await Users.createUserAdmin(input, SEED_PASSWORD_HASH, req.user!.userId);
    res.status(201).json({ status: 'success', data: { user }, message: 'User created' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

router.put('/:id', canWrite, async (req, res) => {
  const params = userIdParamSchema.validate(req.params);
  if (params.error) {
    res.status(400).json({ status: 'error', data: null, message: params.error.message });
    return;
  }
  const body = updateUserSchema.validate(req.body ?? {}, { abortEarly: false, stripUnknown: true });
  if (body.error) {
    res.status(400).json({ status: 'error', data: null, message: body.error.message });
    return;
  }
  const want = wantedScopes(body.value as UpdateUserInput);
  const requested = want.roles;
  if (!(await areGrantable(requested))) {
    res.status(400).json({ status: 'error', data: null, message: 'Unknown or inactive role' });
    return;
  }
  try {
    const id = (params.value as { id: string }).id;
    const input = body.value as UpdateUserInput;
    const current = await Users.getUserById(id);
    if (!current) {
      res.status(404).json({ status: 'error', data: null, message: 'User not found' });
      return;
    }
    const denied = (await forbidden(req, id)) ?? (!actorIsAdmin(req) && requested?.includes('Admin') ? 'Only an Admin can make someone an Admin.' : null);
    if (denied) {
      res.status(403).json({ status: 'error', data: null, message: denied });
      return;
    }
    // The email is the sign-in identity, so only an Admin may change it, and it must stay unique.
    const emailChanged = input.email !== undefined && input.email !== current.email.toLowerCase();
    if (emailChanged) {
      if (!actorIsAdmin(req)) {
        res.status(403).json({ status: 'error', data: null, message: 'Only an Admin can change an email address.' });
        return;
      }
      if (await db('users').whereRaw('lower(email) = ?', [input.email!]).whereNot({ id }).first('id')) {
        res.status(409).json({ status: 'error', data: null, message: 'A user with this email already exists.' });
        return;
      }
    }
    // A department role works inside departments, so it cannot be left without one; likewise a Division Lead and divisions.
    const roles = requested ?? current.role_names;
    const departmentIds = want.departmentIds ?? current.departments.map((d) => d.id);
    const divisionIds = want.divisionIds ?? current.divisions.map((d) => d.id);
    const needs = roleNeeds(roles, departmentIds, divisionIds);
    if (needs) {
      res.status(400).json({ status: 'error', data: null, message: needs });
      return;
    }
    const user = await Users.updateUser(id, input, req.user!.userId);
    // Roles travel inside the sign-in token, so a changed role or department only takes effect after signing in again.
    const grantsChanged = !sameSet(roles, current.role_names) || !sameSet(departmentIds, current.departments.map((d) => d.id)) || !sameSet(divisionIds, current.divisions.map((d) => d.id));
    if (emailChanged || grantsChanged) await revokeSessions(id);
    res.status(200).json({ status: 'success', data: { user }, message: 'User updated' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

// Deactivation is a soft status flag, not a delete — records stay, access is revoked.
router.patch('/:id/status', canWrite, async (req, res) => {
  const params = userIdParamSchema.validate(req.params);
  if (params.error) {
    res.status(400).json({ status: 'error', data: null, message: params.error.message });
    return;
  }
  const body = setUserStatusSchema.validate(req.body ?? {});
  if (body.error) {
    res.status(400).json({ status: 'error', data: null, message: body.error.message });
    return;
  }
  try {
    const id = (params.value as { id: string }).id;
    const denied = id === req.user!.userId && body.value.status === 'deactivated' ? 'You cannot deactivate your own account.' : await forbidden(req, id);
    if (denied) {
      res.status(403).json({ status: 'error', data: null, message: denied });
      return;
    }
    const user = await Users.setStatus(id, body.value.status);
    if (user && body.value.status === 'deactivated') await revokeSessions(id);
    if (!user) {
      res.status(404).json({ status: 'error', data: null, message: 'User not found' });
      return;
    }
    res.status(200).json({ status: 'success', data: { user }, message: 'User status updated' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

// Makes the user choose a new password at next sign-in. Turning it on also signs them out so it applies now.
router.patch('/:id/force-password-reset', canWrite, async (req, res) => {
  const params = userIdParamSchema.validate(req.params);
  const body = setForcePasswordResetSchema.validate(req.body ?? {});
  if (params.error || body.error) {
    res.status(400).json({ status: 'error', data: null, message: (params.error ?? body.error)!.message });
    return;
  }
  try {
    const id = (params.value as { id: string }).id;
    const denied = await forbidden(req, id);
    if (denied) {
      res.status(403).json({ status: 'error', data: null, message: denied });
      return;
    }
    const user = await Users.setMustResetPassword(id, body.value.value);
    if (!user) {
      res.status(404).json({ status: 'error', data: null, message: 'User not found' });
      return;
    }
    if (body.value.value) await revokeSessions(id);
    res.status(200).json({ status: 'success', data: { user }, message: 'Password reset requirement updated' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

// Admin-only: sets a new password for the user, signs them out and makes them choose their own at next sign-in.
router.put('/:id/password', authorize([]), async (req, res) => {
  const params = userIdParamSchema.validate(req.params);
  const body = setUserPasswordSchema.validate(req.body ?? {});
  if (params.error || body.error) {
    res.status(400).json({ status: 'error', data: null, message: (params.error ?? body.error)!.message });
    return;
  }
  try {
    const { id } = params.value as { id: string };
    const affected = await db('users').where({ id }).update({ password_hash: await hashPassword(body.value.password), must_reset_password: true, updated_at: db.fn.now() });
    if (!affected) {
      res.status(404).json({ status: 'error', data: null, message: 'User not found' });
      return;
    }
    await revokeSessions(id);
    res.status(200).json({ status: 'success', data: null, message: 'Password changed' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

// Forces the user to log in again everywhere: their refresh token is revoked outright,
// and their current access token (wherever it's held) stops being honoured as soon as
// it's next presented, via tokens_invalidated_at (see isSessionInvalidated).
router.post('/:id/invalidate-sessions', canWrite, async (req, res) => {
  const params = userIdParamSchema.validate(req.params);
  if (params.error) {
    res.status(400).json({ status: 'error', data: null, message: params.error.message });
    return;
  }
  const { id } = params.value as { id: string };
  try {
    const denied = await forbidden(req, id);
    if (denied) {
      res.status(403).json({ status: 'error', data: null, message: denied });
      return;
    }
    const invalidatedAt = await revokeSessions(id);
    if (!invalidatedAt) {
      res.status(404).json({ status: 'error', data: null, message: 'User not found' });
      return;
    }
    res.status(200).json({ status: 'success', data: { invalidatedAt }, message: 'Sessions invalidated' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

export default router;
