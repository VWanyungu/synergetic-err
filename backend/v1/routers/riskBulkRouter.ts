import express from 'express';
import Joi from 'joi';
import db from '../database/dbSetup.js';
import { Cache } from '../database/utils/cache.js';
import { sendRouteError } from '../utils/errors.js';
import { denyDivisionLead } from '../utils/scope.js';
import { buildTemplate, MAX_ROWS, parseUpload, planChanges, planPlanChanges, type Current, type CurrentPlan, type SheetPlan } from '../utils/riskSheet.js';
import { CATEGORIES_KEY, allCategories, applyAccessScope, applyFilters, base, registerQuerySchema, type RegisterFilters } from './risksRouter.js';
import { HttpError, applyPlanAdd, applyPlanEdit, applyRiskEdit, canEdit, viewer } from './riskDetailRouter.js';

const router = express.Router();
router.use(denyDivisionLead);

const fail = (res: express.Response, err: unknown) =>
  err instanceof HttpError ? res.status(err.status).json({ status: 'error', data: null, message: err.message }) : sendRouteError(res, err);

const columns = [
  'r.id',
  'r.code',
  'r.title',
  'r.description',
  'r.category',
  'r.likelihood',
  'r.impact',
  'r.rating',
  'r.risk_response',
  'r.owner_id',
  'r.updated_at',
  'd.id as department_id',
  'd.name as department',
  'u.email as owner_email',
];

/** The risks the user can see, as the template and the upload both need them: current values, a version token and whether the user may edit each. */
async function load(userId: string, req: express.Request, narrow: (q: ReturnType<typeof base>) => void, filters?: Partial<RegisterFilters>) {
  const f = { quick: [], status: 'all', rating: [], ...filters } as RegisterFilters;
  await applyAccessScope(f, userId);
  const q = applyFilters(base(), f, userId);
  narrow(q);
  const [rows, v] = await Promise.all([
    q
      .orderBy([{ column: 'd.name' }, { column: 'r.code' }])
      .select(columns, db.raw(`to_char(r.next_review_date, 'YYYY-MM-DD') as next_review_date`)),
    viewer(req),
  ]);
  const map = new Map<string, Current>();
  for (const r of rows) {
    map.set(r.id, {
      id: r.id,
      code: r.code,
      department: r.department,
      rating: r.rating,
      title: r.title,
      description: r.description,
      category: r.category,
      riskResponse: r.risk_response,
      impact: r.impact,
      likelihood: r.likelihood,
      ownerEmail: r.owner_email,
      ownerId: r.owner_id,
      nextReviewDate: r.next_review_date,
      version: new Date(r.updated_at).toISOString(),
      editable: canEdit(v, r.department_id),
    });
  }
  return map;
}

const planColumns = ['m.id', 'm.risk_id', 'm.title', 'm.description', 'm.status', 'm.owner_id', 'm.updated_at', 'u.email as owner_email'];
const planQuery = () => db('mitigation_actions as m').leftJoin('users as u', 'u.id', 'm.owner_id');

/** The plans of the given risks, as the sheet shows them. `codes` maps a risk id to its code. */
async function loadPlans(codes: Map<string, string>, narrow: (q: ReturnType<typeof planQuery>) => void) {
  const q = planQuery();
  narrow(q);
  const rows = await q.select(planColumns, db.raw(`to_char(m.due_date, 'YYYY-MM-DD') as due_date`)).orderBy('m.created_at');
  return rows.flatMap((r): CurrentPlan[] =>
    codes.has(r.risk_id)
      ? [{ id: r.id, riskId: r.risk_id, code: codes.get(r.risk_id)!, title: r.title, description: r.description, status: r.status, ownerEmail: r.owner_email, ownerId: r.owner_id, dueDate: r.due_date, version: new Date(r.updated_at).toISOString() }]
      : [],
  );
}

// GET /risks/bulk-update/template — the register as it is filtered on screen (every page, not archived), limited to risks the user can edit.
router.get('/bulk-update/template', async (req, res) => {
  const { error, value } = registerQuerySchema.validate(req.query, { abortEarly: false, stripUnknown: true });
  if (error) {
    res.status(400).json({ status: 'error', data: null, message: error.message });
    return;
  }
  try {
    const f = value as RegisterFilters;
    // The sheet holds today's values: a snapshot month and the archived view do not apply.
    const all = await load(req.user!.userId, req, () => {}, { ...f, month: undefined, quick: f.quick.filter((k) => k !== 'archived') });
    const risks = [...all.values()].filter((r) => r.editable);
    if (!risks.length) throw new HttpError(404, 'There are no risks you can edit in this view.');
    if (risks.length > MAX_ROWS) throw new HttpError(400, `This view has ${risks.length} risks. The most one file can hold is ${MAX_ROWS}: narrow it with filters.`);
    const order = new Map(risks.map((r, i) => [r.id, i]));
    // Grouped by risk in the Risks sheet's order; the query already sorted each risk's plans by creation, and the sort is stable.
    const plans: SheetPlan[] = (await loadPlans(new Map(risks.map((r) => [r.id, r.code])), (q) => q.whereIn('m.risk_id', risks.map((r) => r.id)))).sort((a, b) => order.get(a.riskId)! - order.get(b.riskId)!);
    const file = await buildTemplate(risks, await allCategories(), plans);
    res.status(200).json({
      status: 'success',
      data: { file: file.toString('base64'), filename: `risk-register-${new Date().toISOString().slice(0, 10)}.xlsx`, count: risks.length },
      message: 'Template ready',
    });
  } catch (err) {
    fail(res, err);
  }
});

const uploadSchema = Joi.object({
  file: Joi.string().base64().max(7_000_000).required(),
  // Safe by default: nothing is written unless the caller says so.
  dryRun: Joi.boolean().default(true),
});

// POST /risks/bulk-update — checks an uploaded sheet and, with dryRun false and no errors, applies it in one transaction.
router.post('/bulk-update', async (req, res) => {
  const { error, value } = uploadSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    res.status(400).json({ status: 'error', data: null, message: 'Upload a .xlsx file under 5 MB.' });
    return;
  }
  try {
    const userId = req.user!.userId;
    const buffer = Buffer.from(value.file as string, 'base64');
    if (buffer.subarray(0, 2).toString() !== 'PK') throw new HttpError(400, 'This is not a valid .xlsx file.');
    const { rows, plans: planRows } = await parseUpload(buffer).catch((e: Error) => {
      throw new HttpError(400, e.message);
    });
    if (!rows.length) throw new HttpError(400, 'The file has no risk rows.');

    const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
    const planIds = [...new Set(planRows.map((p) => p.id).filter(isId))];
    // A plan's risk need not be on the Risks sheet, but it must be one the user can edit: load() enforces that.
    const planRiskIds = planIds.length ? (await db('mitigation_actions').whereIn('id', planIds).distinct('risk_id')).map((p: { risk_id: string }) => p.risk_id) : [];
    const newCodes = [...new Set(planRows.filter((p) => !p.id && p.code).map((p) => p.code))];
    const ids = [...new Set([...rows.map((r) => r.id).filter(isId), ...planRiskIds])];
    const emails = [...new Set([...rows.map((r) => r.ownerEmail), ...planRows.map((p) => p.ownerEmail)].filter(Boolean))];
    const [current, userRows, categories] = await Promise.all([
      ids.length || newCodes.length ? load(userId, req, (q) => q.where((w) => w.whereIn('r.id', ids).orWhereIn('r.code', newCodes))) : new Map<string, Current>(),
      emails.length ? db('users').whereRaw('lower(email) = any(?)', [emails]).select('id', db.raw('lower(email) as email')) : [],
      allCategories(),
    ]);
    const owners = new Map<string, string>(userRows.map((u: { id: string; email: string }) => [u.email, u.id]));
    const editableCodes = new Map([...current.values()].filter((r) => r.editable).map((r) => [r.id, r.code]));
    const currentPlans = new Map((planIds.length ? await loadPlans(editableCodes, (q) => q.whereIn('m.id', planIds)) : []).map((p) => [p.id, p]));
    const risksPlan = planChanges(rows, current, owners, categories);
    const riskByCode = new Map([...current.values()].filter((r) => r.editable).map((r) => [r.code, r.id]));
    const plansPlan = planPlanChanges(planRows, currentPlans, owners, riskByCode);
    const plan = { ...risksPlan, errors: [...risksPlan.errors, ...plansPlan.errors], changes: [...risksPlan.changes, ...plansPlan.changes] };
    const summary = { // risks touched, whether by their own fields or by a plan: the dialog counts risks
    updated: new Set([...risksPlan.updates, ...plansPlan.updates, ...plansPlan.adds].map((u) => u.code)).size, unchanged: risksPlan.unchanged + plansPlan.unchanged, errors: plan.errors, changes: plan.changes };

    if (value.dryRun) {
      res.status(200).json({ status: 'success', data: { ...summary, applied: false }, message: 'Preview ready' });
      return;
    }
    if (plan.errors.length) {
      res.status(422).json({ status: 'error', data: summary, message: 'Fix the errors in the file before applying it.' });
      return;
    }

    await db.transaction(async (t) => {
      for (const u of risksPlan.updates) {
        const risk = await t('risks').where({ id: u.id }).forUpdate().first();
        // Re-checked under the row lock: someone may have saved between the preview and now.
        if (!risk || new Date(risk.updated_at).toISOString() !== current.get(u.id)!.version)
          throw new HttpError(409, `${u.code} changed while you were applying. Nothing was saved: download a fresh template and try again.`);
        await applyRiskEdit(t, risk, userId, u.input, 'bulk_upload');
      }
      for (const u of plansPlan.updates) {
        const plan = await t('mitigation_actions').where({ id: u.id }).forUpdate().first();
        if (!plan || new Date(plan.updated_at).toISOString() !== currentPlans.get(u.id)!.version)
          throw new HttpError(409, `A mitigation plan on ${u.code} changed while you were applying. Nothing was saved: download a fresh template and try again.`);
        await applyPlanEdit(t, plan, userId, u.input, 'bulk_upload');
      }
      for (const a of plansPlan.adds) await applyPlanAdd(t, a.riskId, userId, a.input, 'bulk_upload');
    });
    if (risksPlan.updates.some((u) => u.input.category !== undefined)) await Cache.del(CATEGORIES_KEY);
    res.status(200).json({ status: 'success', data: { ...summary, applied: true }, message: `${summary.updated} risks updated` });
  } catch (err) {
    fail(res, err);
  }
});

export default router;
