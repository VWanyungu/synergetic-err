import type { RequestHandler } from 'express';
import db from '../database/dbSetup.js';
import { sendRouteError } from '../utils/errors.js';

// What a user who is held back may still call: read their profile, change the password, log out.
const ALLOWED = new Set(['GET /me', 'POST /me/password', 'POST /logout']);

const refuse = (res: Parameters<RequestHandler>[1], code: string, message: string) => res.status(403).json({ status: 'error', code, data: null, message });

/** Runs after authenticateToken. Blocks everything else until the user has set their own password and holds at least one role. */
const requireAccess: RequestHandler = async (req, res, next) => {
  if (ALLOWED.has(`${req.method} ${req.path.replace(/\/$/, '')}`)) {
    next();
    return;
  }
  try {
    const id = req.user!.userId;
    const [user, role] = await Promise.all([
      db('users').where({ id }).first('must_reset_password'),
      db('roles').where({ user_id: id }).whereNull('revoked_at').first('attribute_id'),
    ]);
    if (user?.must_reset_password) return void refuse(res, 'PASSWORD_RESET_REQUIRED', 'You must change your password before continuing.');
    if (!role) return void refuse(res, 'NO_ROLE', 'No role has been assigned to your account. Contact an administrator.');
    next();
  } catch (err) {
    sendRouteError(res, err);
  }
};

export default requireAccess;
