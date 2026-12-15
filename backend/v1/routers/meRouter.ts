import express from 'express';
import bcrypt from 'bcrypt';
import Joi from 'joi';
import db from '../database/dbSetup.js';
import { sendRouteError } from '../utils/errors.js';
import hashPassword from '../utils/hashPassword.js';
import { changePasswordSchema } from '../utils/validation.js';
import { uploadToCloudinary, isStorageConfigured } from '../utils/cloudinary.js';

const router = express.Router();

// GET /me — the signed-in user's own profile and the roles they hold.
router.get('/', async (req, res) => {
  try {
    const id = req.user!.userId;
    const user = await db('users as u')
      .leftJoin('departments as d', 'd.id', 'u.department_id')
      .where('u.id', id)
      .first('u.first_name', 'u.last_name', 'u.email', 'u.created_at', 'u.avatar_url', 'u.banner_url', 'd.id as departmentId', 'd.name as department', 'u.division_id as divisionId', 'u.must_reset_password');
    if (!user) {
      res.status(404).json({ status: 'error', data: null, message: 'User not found' });
      return;
    }
    // One row per grant: a role held for two departments appears twice, each with its own scope.
    const roles = await db('roles as r')
      .leftJoin('users as g', 'g.id', 'r.granted_by')
      .leftJoin('departments as rd', 'rd.id', 'r.department_id')
      .leftJoin('divisions as rv', 'rv.id', 'r.division_id')
      .where('r.user_id', id)
      .whereNull('r.revoked_at')
      .orderBy('r.granted_at')
      .select(
        'r.role',
        'r.granted_at as since',
        'r.department_id as departmentId',
        'rd.name as department',
        'r.division_id as divisionId',
        'rv.name as division',
        db.raw(`nullif(trim(concat(g.first_name, ' ', g.last_name)), '') as "grantedBy"`),
      );
    const unique = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
    res.status(200).json({
      status: 'success',
      data: { firstName: user.first_name, lastName: user.last_name, email: user.email, createdAt: user.created_at, avatarUrl: user.avatar_url, bannerUrl: user.banner_url, departmentId: user.departmentId, department: user.department, divisionId: user.divisionId, mustResetPassword: user.must_reset_password, departmentIds: unique(roles.map((r) => r.departmentId)), divisionIds: unique(roles.map((r) => r.divisionId)), roles },
      message: 'Profile retrieved successfully',
    });
  } catch (err) {
    sendRouteError(res, err);
  }
});

// POST /me/password — the signed-in user picks a new password (also clears a forced reset).
router.post('/password', async (req, res) => {
  const { error, value } = changePasswordSchema.validate(req.body ?? {}, { stripUnknown: true });
  if (error) {
    res.status(400).json({ status: 'error', data: null, message: error.message });
    return;
  }
  const { currentPassword, newPassword } = value as { currentPassword: string; newPassword: string };
  try {
    const row = await db('users').where({ id: req.user!.userId }).first('password_hash');
    if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
      res.status(400).json({ status: 'error', data: null, message: 'Current password is incorrect.' });
      return;
    }
    if (await bcrypt.compare(newPassword, row.password_hash)) {
      res.status(400).json({ status: 'error', data: null, message: 'Choose a password different from your current one.' });
      return;
    }
    await db('users').where({ id: req.user!.userId }).update({ password_hash: await hashPassword(newPassword), must_reset_password: false, updated_at: db.fn.now() });
    res.status(200).json({ status: 'success', data: null, message: 'Password updated' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

const MAX_IMAGE = 5 * 1024 * 1024;
const COLUMN = { avatar: 'avatar_url', banner: 'banner_url' } as const;

// PUT /me/avatar and /me/banner — body { name, mimeType, data } where data is the file as base64 (a data URL is fine).
router.put('/:kind', async (req, res) => {
  const kind = req.params.kind as keyof typeof COLUMN;
  if (!(kind in COLUMN)) {
    res.status(404).json({ status: 'error', data: null, message: 'Not found' });
    return;
  }
  const { error, value } = Joi.object({
    name: Joi.string().trim().max(200).required(),
    mimeType: Joi.string().pattern(/^image\//).required(),
    data: Joi.string().required(),
  }).validate(req.body, { stripUnknown: true });
  if (error) {
    res.status(400).json({ status: 'error', data: null, message: 'Choose an image file.' });
    return;
  }
  const buf = Buffer.from((value.data as string).replace(/^data:[^,]*,/, ''), 'base64');
  if (buf.length === 0 || buf.length > MAX_IMAGE) {
    res.status(400).json({ status: 'error', data: null, message: 'Images must be between 1 byte and 5 MB.' });
    return;
  }
  if (!isStorageConfigured()) {
    res.status(503).json({ status: 'error', data: null, message: 'File uploads are not configured yet.' });
    return;
  }
  try {
    const up = await uploadToCloudinary(buf, value.name, value.mimeType, 'profile');
    await db('users').where({ id: req.user!.userId }).update({ [COLUMN[kind]]: up.url });
    res.status(200).json({ status: 'success', data: { url: up.url }, message: 'Image updated' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

// DELETE /me/avatar and /me/banner — clears the image; the file stays in storage.
router.delete('/:kind', async (req, res) => {
  const kind = req.params.kind as keyof typeof COLUMN;
  if (!(kind in COLUMN)) {
    res.status(404).json({ status: 'error', data: null, message: 'Not found' });
    return;
  }
  try {
    await db('users').where({ id: req.user!.userId }).update({ [COLUMN[kind]]: null });
    res.status(200).json({ status: 'success', data: null, message: 'Image removed' });
  } catch (err) {
    sendRouteError(res, err);
  }
});

export default router;
