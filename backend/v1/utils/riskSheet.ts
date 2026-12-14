import ExcelJS from 'exceljs';

/** Everything the template shows for one risk. */
export type SheetRisk = {
  id: string;
  code: string;
  department: string;
  rating: number;
  title: string;
  description: string | null;
  category: string;
  riskResponse: string;
  impact: number;
  likelihood: number;
  ownerEmail: string | null;
  nextReviewDate: string | null; // YYYY-MM-DD
  version: string; // updated_at, to spot rows someone else changed since the download
};

/** What a person typed into one row, before validation. Dates and numbers stay raw strings so the validator can name the problem. */
export type ParsedRow = {
  row: number;
  id: string;
  version: string;
  title: string;
  description: string;
  category: string;
  riskResponse: string;
  impact: string;
  likelihood: string;
  ownerEmail: string;
  nextReviewDate: string;
};

/** One existing mitigation plan, as the Mitigation plans sheet shows it. */
export type SheetPlan = {
  id: string;
  riskId: string;
  code: string;
  title: string;
  description: string | null;
  status: string;
  ownerEmail: string | null;
  dueDate: string | null; // YYYY-MM-DD
  version: string; // updated_at
};

export type ParsedPlan = {
  row: number;
  code: string; // only read on a new row (blank id); an existing plan's risk is fixed
  id: string;
  version: string;
  title: string;
  description: string;
  status: string;
  ownerEmail: string;
  dueDate: string;
};

export const SHEET = 'Risks';
export const PLAN_SHEET = 'Mitigation plans';
/** Empty rows left at the bottom of the plans sheet, the only place a new plan can be typed (the sheet is otherwise locked). */
export const NEW_PLAN_ROWS = 25;
export const PLAN_STATUSES = ['not_started', 'in_progress', 'completed'] as const;
export const MAX_ROWS = 1000;
export const RESPONSES = ['mitigate', 'accept', 'transfer', 'avoid'] as const;

type Col = { header: string; key: string; width: number; editable: boolean; hidden?: boolean };
const COLUMNS: Col[] = [
  { header: 'Code', key: 'code', width: 10, editable: false },
  { header: 'Department', key: 'department', width: 22, editable: false },
  { header: 'Current rating', key: 'rating', width: 14, editable: false },
  { header: 'Title', key: 'title', width: 44, editable: true },
  { header: 'Description', key: 'description', width: 60, editable: true },
  { header: 'Category', key: 'category', width: 26, editable: true },
  { header: 'Risk response', key: 'riskResponse', width: 16, editable: true },
  { header: 'Impact (1-5)', key: 'impact', width: 13, editable: true },
  { header: 'Likelihood (1-5)', key: 'likelihood', width: 16, editable: true },
  { header: 'Owner email', key: 'ownerEmail', width: 32, editable: true },
  { header: 'Next review date', key: 'nextReviewDate', width: 18, editable: true },
  { header: 'Risk ID', key: 'id', width: 12, editable: false, hidden: true },
  { header: 'Version', key: 'version', width: 12, editable: false, hidden: true },
];

const PLAN_COLUMNS: Col[] = [
  { header: 'Risk code', key: 'code', width: 10, editable: false },
  { header: 'Plan title', key: 'title', width: 44, editable: true },
  { header: 'Plan description', key: 'description', width: 60, editable: true },
  { header: 'Plan status', key: 'status', width: 16, editable: true },
  { header: 'Plan owner email', key: 'ownerEmail', width: 32, editable: true },
  { header: 'Plan due date', key: 'dueDate', width: 16, editable: true },
  { header: 'Plan ID', key: 'id', width: 12, editable: false, hidden: true },
  { header: 'Plan version', key: 'version', width: 12, editable: false, hidden: true },
];

const INK = 'FF1F2937';
const EDITABLE_HEAD = 'FF1F2937';
const LOCKED_HEAD = 'FF9CA3AF';
const LOCKED_FILL = 'FFF3F4F6';

const INSTRUCTIONS = [
  'How to bulk update risks',
  '',
  '1. Change the white cells on the Risks sheet. Grey columns (Code, Department, Current rating) are for reference and cannot be changed.',
  '2. Leave the Risk ID and Version columns (hidden) alone: they tell us which risk each row is and whether it changed since you downloaded this file.',
  '3. Title, Category, Risk response, Impact and Likelihood are required. Pick Category and Risk response from the dropdowns.',
  '4. Impact and Likelihood are whole numbers from 1 to 5. The rating is Impact x Likelihood.',
  '5. Owner email must match an existing user. Leave it blank to remove the owner.',
  '6. Next review date uses the format YYYY-MM-DD. Leave it blank to clear it.',
  '7. Leave Description blank to clear it.',
  '8. Choosing "accept" as the response closes the risk; any other response reopens it.',
  '9. Do not add or delete rows, or rename the column headers.',
  '10. The Mitigation plans sheet lists each risk’s existing plans. Change the white cells: Plan title is required, Plan status is picked from the dropdown, Plan owner email must match an existing user (blank removes the owner) and Plan due date uses YYYY-MM-DD (blank clears it).',
  '    To add a plan, use one of the empty rows at the bottom of that sheet: pick the Risk code, then fill the title (status defaults to not_started). Plans cannot be removed here.',
  '11. Upload the file back in the register. You will see a preview of every change before anything is saved.',
];

/** A header row plus one styled row per item; grey cells are locked, white ones editable. Null cells become blanks. */
function fillSheet(ws: ExcelJS.Worksheet, cols: Col[], items: object[]) {
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, hidden: c.hidden }));
  const head = ws.getRow(1);
  head.height = 24;
  cols.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.editable ? EDITABLE_HEAD : LOCKED_HEAD } };
    cell.alignment = { vertical: 'middle' };
  });
  for (const item of items) {
    const row = ws.addRow(Object.fromEntries(Object.entries(item).map(([k, v]) => [k, v ?? ''])));
    cols.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      cell.font = { color: { argb: INK } };
      cell.alignment = { vertical: 'top', wrapText: c.key === 'description' || c.key === 'title' };
      cell.protection = { locked: !c.editable };
      if (!c.editable) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LOCKED_FILL } };
    });
  }
}

export async function buildTemplate(risks: SheetRisk[], categories: string[], plans: SheetPlan[] = []): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  fillSheet(ws, COLUMNS, risks);

  // Lists live on a hidden sheet so a long category list does not hit the inline-validation length limit.
  const lists = wb.addWorksheet('Lists', { state: 'veryHidden' });
  categories.forEach((c, i) => (lists.getCell(i + 1, 1).value = c));
  RESPONSES.forEach((c, i) => (lists.getCell(i + 1, 2).value = c));
  PLAN_STATUSES.forEach((c, i) => (lists.getCell(i + 1, 3).value = c));

  const validate = (key: keyof SheetRisk, rule: ExcelJS.DataValidation) => {
    const c = COLUMNS.findIndex((x) => x.key === key) + 1;
    for (let r = 2; r <= Math.max(risks.length + 1, 2); r++) ws.getCell(r, c).dataValidation = rule;
  };
  validate('category', { type: 'list', allowBlank: false, formulae: [`Lists!$A$1:$A$${Math.max(categories.length, 1)}`], showErrorMessage: true, errorTitle: 'Category', error: 'Pick a category from the list.' });
  validate('riskResponse', { type: 'list', allowBlank: false, formulae: [`Lists!$B$1:$B$${RESPONSES.length}`], showErrorMessage: true, errorTitle: 'Risk response', error: 'Pick a response from the list.' });
  for (const key of ['impact', 'likelihood'] as const)
    validate(key, { type: 'whole', operator: 'between', formulae: [1, 5], allowBlank: false, showErrorMessage: true, errorTitle: 'Score', error: 'Enter a whole number from 1 to 5.' });

  // shortcut: protection has no password, so it only stops accidental edits to reference columns. The server re-checks every row, so it is not a security boundary.
  await ws.protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, formatRows: true, autoFilter: true, sort: true });

  const pws = wb.addWorksheet(PLAN_SHEET, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  fillSheet(pws, PLAN_COLUMNS, [...plans, ...Array.from({ length: NEW_PLAN_ROWS }, () => ({}))]);
  risks.forEach((r, i) => (lists.getCell(i + 1, 4).value = r.code));
  const statusCol = PLAN_COLUMNS.findIndex((c) => c.key === 'status') + 1;
  for (let r = 2; r <= plans.length + 1 + NEW_PLAN_ROWS; r++) {
    pws.getCell(r, statusCol).dataValidation = { type: 'list', allowBlank: r > plans.length + 1, formulae: [`Lists!$C$1:$C$${PLAN_STATUSES.length}`], showErrorMessage: true, errorTitle: 'Plan status', error: 'Pick a status from the list.' };
    if (r > plans.length + 1) {
      // The new-plan rows: the risk code is typed here, so it is the one reference cell left unlocked.
      const code = pws.getCell(r, 1);
      code.protection = { locked: false };
      code.fill = { type: 'pattern', pattern: 'none' };
      code.dataValidation = { type: 'list', allowBlank: true, formulae: [`Lists!$D$1:$D$${Math.max(risks.length, 1)}`], showErrorMessage: true, errorTitle: 'Risk code', error: 'Pick a risk code from the list.' };
    }
  }
  await pws.protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, formatRows: true, autoFilter: true, sort: true });

  const help = wb.addWorksheet('Instructions');
  help.getColumn(1).width = 110;
  INSTRUCTIONS.forEach((line, i) => {
    const cell = help.getCell(i + 1, 1);
    cell.value = line;
    cell.alignment = { wrapText: true, vertical: 'top' };
    if (i === 0) cell.font = { bold: true, size: 14 };
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** One cell as plain text. Formulas read as their last computed result, never evaluated here. */
export function cellText(v: ExcelJS.CellValue | undefined): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('').trim();
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
    if ('text' in v) return String(v.text).trim();
    return '';
  }
  return String(v).trim();
}

/** Reads the Risks sheet back by header name, so reordered or extra columns do not matter. Throws a plain-language Error on a wrong file. */
export async function parseUpload(buffer: Buffer): Promise<{ rows: ParsedRow[]; plans: ParsedPlan[] }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new Error('This is not a valid .xlsx file.');
  }
  const ws = wb.getWorksheet(SHEET);
  if (!ws) throw new Error(`The "${SHEET}" sheet is missing. Use the template you downloaded.`);

  /** Header name to column number; throws when a template column is gone. */
  const headers = (sheet: ExcelJS.Worksheet, cols: Col[]) => {
    const at = new Map<string, number>();
    sheet.getRow(1).eachCell((cell, n) => at.set(cellText(cell.value), n));
    const missing = cols.map((c) => c.header).filter((h) => !at.has(h));
    if (missing.length) throw new Error(`Missing columns on the "${sheet.name}" sheet: ${missing.join(', ')}. Use the template you downloaded.`);
    return (row: ExcelJS.Row, header: string) => cellText(row.getCell(at.get(header)!).value);
  };
  const get = headers(ws, COLUMNS);
  const rows: ParsedRow[] = [];
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const parsed: ParsedRow = {
      row: n,
      id: get(row, 'Risk ID'),
      version: get(row, 'Version'),
      title: get(row, 'Title'),
      description: get(row, 'Description'),
      category: get(row, 'Category'),
      riskResponse: get(row, 'Risk response').toLowerCase(),
      impact: get(row, 'Impact (1-5)'),
      likelihood: get(row, 'Likelihood (1-5)'),
      ownerEmail: get(row, 'Owner email').toLowerCase(),
      nextReviewDate: get(row, 'Next review date'),
    };
    // Rows that are only leftover formatting are skipped; one with content but no Risk ID is reported by the validator.
    if (parsed.id || parsed.title || parsed.category) rows.push(parsed);
  });
  if (rows.length > MAX_ROWS) throw new Error(`Too many rows (${rows.length}). The most you can upload at once is ${MAX_ROWS}.`);

  // shortcut: a file from before plans were editable has no plans sheet and simply updates no plans.
  const plans: ParsedPlan[] = [];
  const pws = wb.getWorksheet(PLAN_SHEET);
  if (pws) {
    const pget = headers(pws, PLAN_COLUMNS);
    pws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n === 1) return;
      const p: ParsedPlan = {
        row: n,
        code: pget(row, 'Risk code'),
        id: pget(row, 'Plan ID'),
        version: pget(row, 'Plan version'),
        title: pget(row, 'Plan title'),
        description: pget(row, 'Plan description'),
        status: pget(row, 'Plan status').toLowerCase(),
        ownerEmail: pget(row, 'Plan owner email').toLowerCase(),
        dueDate: pget(row, 'Plan due date'),
      };
      if (p.id || p.title || p.code) plans.push(p);
    });
    if (plans.length > MAX_ROWS * 5) throw new Error(`Too many mitigation plans (${plans.length}).`);
  }
  return { rows, plans };
}

// ---------------------------------------------------------------- validate and diff

export type Current = SheetRisk & { ownerId: string | null; editable: boolean };
export type RowError = { row: number; code: string; message: string };
export type Change = { row: number; code: string; field: string; from: string; to: string };
/** `input` holds only the fields that changed, in the shape applyRiskEdit takes. */
export type Update = { id: string; code: string; input: Record<string, unknown> };

const FIELDS = [
  { label: 'Title', key: 'title' },
  { label: 'Description', key: 'description' },
  { label: 'Category', key: 'category' },
  { label: 'Risk response', key: 'riskResponse' },
  { label: 'Impact', key: 'impact' },
  { label: 'Likelihood', key: 'likelihood' },
  { label: 'Owner', key: 'ownerEmail' },
  { label: 'Next review date', key: 'nextReviewDate' },
] as const;

const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/**
 * Checks every uploaded row against what the template held and works out what would change.
 * Pure on purpose: the router supplies `current` (only risks the user may edit), `owners` (email to user id) and the category list.
 */
export type CurrentPlan = SheetPlan & { ownerId: string | null };
/** `input` holds only the changed fields, in the shape applyPlanEdit takes. */
export type PlanUpdate = { id: string; code: string; input: Record<string, unknown> };
/** A new plan: `input` is in the shape applyPlanAdd takes. */
export type PlanAdd = { riskId: string; code: string; input: Record<string, unknown> };

const PLAN_FIELDS = [
  { label: 'title', key: 'title' },
  { label: 'description', key: 'description' },
  { label: 'status', key: 'status' },
  { label: 'owner', key: 'ownerEmail' },
  { label: 'due date', key: 'dueDate' },
] as const;

/**
 * Same job as planChanges for the Mitigation plans sheet. `current` holds only plans whose risk the user may edit.
 * Rows are reported against the risk's code, and every message names the plan, since row numbers belong to a different sheet.
 */
export function planPlanChanges(rows: ParsedPlan[], current: Map<string, CurrentPlan>, owners: Map<string, string>, riskByCode: Map<string, string>) {
  const errors: RowError[] = [];
  const changes: Change[] = [];
  const updates: PlanUpdate[] = [];
  const adds: PlanAdd[] = [];
  const seen = new Set<string>();
  const added = new Set<string>();
  let unchanged = 0;

  for (const r of rows) {
    const plan = current.get(r.id);
    const code = plan?.code ?? r.code;
    const bad = (message: string) => errors.push({ row: r.row, code, message: `Mitigation plans sheet: ${message}` });
    if (!r.id) {
      // A blank Plan ID is a new plan; `riskByCode` holds only risks the user may edit.
      const riskId = riskByCode.get(r.code);
      const problems: string[] = [];
      if (!riskId) problems.push(r.code ? `Risk code "${r.code}" is not a risk you can edit.` : 'Pick a Risk code for the new plan.');
      if (!r.title || r.title.length > 255) problems.push('Plan title is required (255 characters at most).');
      if (r.description.length > 5000) problems.push('Plan description is over 5000 characters.');
      const status = r.status || 'not_started';
      if (!(PLAN_STATUSES as readonly string[]).includes(status)) problems.push('Plan status must be not_started, in_progress or completed.');
      const owner = r.ownerEmail ? owners.get(r.ownerEmail) : null;
      if (r.ownerEmail && !owner) problems.push(`No user has the email "${r.ownerEmail}".`);
      if (r.dueDate && !validDate(r.dueDate)) problems.push('Plan due date must look like 2026-12-31.');
      const dupKey = `${riskId}|${r.title.toLowerCase()}`;
      if (!problems.length && adds.length >= NEW_PLAN_ROWS) problems.push(`You can add at most ${NEW_PLAN_ROWS} new mitigation plans in one file.`);
      if (!problems.length && added.has(dupKey)) problems.push(`"${r.title}" is added more than once for ${r.code}.`);
      if (problems.length) {
        problems.forEach(bad);
        continue;
      }
      added.add(dupKey);
      const input = { title: r.title, description: r.description, status, ownerId: owner ?? null, dueDate: r.dueDate || null };
      changes.push({ row: r.row, code: r.code, field: `Plan "${r.title}"`, from: '', to: 'added' });
      adds.push({ riskId: riskId!, code: r.code, input });
      continue;
    }
    if (!plan) {
      bad('This plan is not in your editable register. Use a fresh template and do not edit the hidden Plan ID column.');
      continue;
    }
    if (seen.has(r.id)) {
      bad(`"${plan.title}" appears more than once.`);
      continue;
    }
    seen.add(r.id);

    const problems: string[] = [];
    if (!r.title || r.title.length > 255) problems.push('Plan title is required (255 characters at most).');
    if (r.description.length > 5000) problems.push('Plan description is over 5000 characters.');
    if (!(PLAN_STATUSES as readonly string[]).includes(r.status)) problems.push('Plan status must be not_started, in_progress or completed.');
    const ownerId = r.ownerEmail ? owners.get(r.ownerEmail) : null;
    if (r.ownerEmail && !ownerId) problems.push(`No user has the email "${r.ownerEmail}".`);
    if (r.dueDate && !validDate(r.dueDate)) problems.push('Plan due date must look like 2026-12-31.');
    if (problems.length) {
      problems.forEach((p) => bad(`"${plan.title}": ${p}`));
      continue;
    }

    const next = { title: r.title, description: r.description, status: r.status, ownerEmail: r.ownerEmail, dueDate: r.dueDate };
    const now = { title: plan.title, description: plan.description ?? '', status: plan.status, ownerEmail: (plan.ownerEmail ?? '').toLowerCase(), dueDate: plan.dueDate ?? '' };
    const diff = PLAN_FIELDS.filter((f) => next[f.key] !== now[f.key]);
    if (!diff.length) {
      unchanged++;
      continue;
    }
    if (r.version !== plan.version) {
      bad(`"${plan.title}": someone changed this plan after you downloaded the file. Download a fresh template and reapply your change.`);
      continue;
    }

    const input: Record<string, unknown> = {};
    for (const f of diff) {
      changes.push({ row: r.row, code: plan.code, field: `Plan "${plan.title}" ${f.label}`, from: now[f.key], to: next[f.key] });
      if (f.key === 'ownerEmail') input.ownerId = ownerId ?? null;
      else if (f.key === 'dueDate') input.dueDate = next.dueDate || null;
      else input[f.key] = next[f.key];
    }
    updates.push({ id: plan.id, code: plan.code, input });
  }
  return { errors, changes, updates, adds, unchanged };
}

export function planChanges(rows: ParsedRow[], current: Map<string, Current>, owners: Map<string, string>, categories: string[]) {
  const errors: RowError[] = [];
  const changes: Change[] = [];
  const updates: Update[] = [];
  const seen = new Set<string>();
  let unchanged = 0;

  for (const r of rows) {
    const risk = current.get(r.id);
    const code = risk?.code ?? '';
    const bad = (message: string) => errors.push({ row: r.row, code, message });
    if (!r.id) {
      bad('New risks cannot be created in a bulk update. Add the risk from the register, then download a fresh template.');
      continue;
    }
    if (!risk) {
      bad('This risk is not in your editable register. Use a fresh template and do not edit the hidden Risk ID column.');
      continue;
    }
    if (seen.has(r.id)) {
      bad(`${risk.code} appears more than once.`);
      continue;
    }
    seen.add(r.id);
    if (!risk.editable) {
      bad('You can only edit risks in your own department.');
      continue;
    }

    const problems: string[] = [];
    if (!r.title || r.title.length > 255) problems.push('Title is required (255 characters at most).');
    if (r.description.length > 5000) problems.push('Description is over 5000 characters.');
    if (!categories.includes(r.category)) problems.push(r.category ? `Category "${r.category}" is not in the list.` : 'Category is required.');
    if (!(RESPONSES as readonly string[]).includes(r.riskResponse)) problems.push('Risk response must be mitigate, accept, transfer or avoid.');
    const impact = Number(r.impact);
    const likelihood = Number(r.likelihood);
    if (!r.impact || !Number.isInteger(impact) || impact < 1 || impact > 5) problems.push('Impact must be a whole number from 1 to 5.');
    if (!r.likelihood || !Number.isInteger(likelihood) || likelihood < 1 || likelihood > 5) problems.push('Likelihood must be a whole number from 1 to 5.');
    const ownerId = r.ownerEmail ? owners.get(r.ownerEmail) : null;
    if (r.ownerEmail && !ownerId) problems.push(`No user has the email "${r.ownerEmail}".`);
    if (r.nextReviewDate && !validDate(r.nextReviewDate)) problems.push('Next review date must look like 2026-12-31.');
    if (problems.length) {
      problems.forEach(bad);
      continue;
    }

    const next = {
      title: r.title,
      description: r.description,
      category: r.category,
      riskResponse: r.riskResponse,
      impact,
      likelihood,
      ownerEmail: r.ownerEmail,
      nextReviewDate: r.nextReviewDate,
    };
    const now = {
      title: risk.title,
      description: risk.description ?? '',
      category: risk.category,
      riskResponse: risk.riskResponse,
      impact: risk.impact,
      likelihood: risk.likelihood,
      ownerEmail: (risk.ownerEmail ?? '').toLowerCase(),
      nextReviewDate: risk.nextReviewDate ?? '',
    };
    const diff = FIELDS.filter((f) => next[f.key] !== now[f.key]);
    if (!diff.length) {
      unchanged++;
      continue;
    }
    // Only a row that would change needs to be fresh: an untouched stale row is harmless.
    if (r.version !== risk.version) {
      bad('Someone changed this risk after you downloaded the file. Download a fresh template and reapply your change.');
      continue;
    }

    const input: Record<string, unknown> = {};
    for (const f of diff) {
      changes.push({ row: r.row, code: risk.code, field: f.label, from: String(now[f.key]), to: String(next[f.key]) });
      if (f.key === 'ownerEmail') input.ownerId = ownerId ?? null;
      else if (f.key === 'nextReviewDate') input.nextReviewDate = next.nextReviewDate || null;
      else input[f.key] = next[f.key];
    }
    updates.push({ id: risk.id, code: risk.code, input });
  }
  return { errors, changes, updates, unchanged };
}
