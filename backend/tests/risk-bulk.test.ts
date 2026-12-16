import { describe, expect, test } from 'bun:test';
import { buildTemplate, parseUpload, planChanges, planPlanChanges, type Current, type CurrentPlan, type ParsedPlan, type ParsedRow } from '../v1/utils/riskSheet.js';

const risk = (over: Partial<Current> = {}): Current => ({
  id: '11111111-1111-1111-1111-111111111111',
  code: 'IT-01',
  department: 'IT',
  rating: 12,
  title: 'Data loss',
  description: null,
  category: 'Technology & Cybersecurity',
  riskResponse: 'mitigate',
  impact: 4,
  likelihood: 3,
  ownerEmail: 'ana@example.com',
  ownerId: 'u1',
  nextReviewDate: '2026-12-31',
  version: '2026-12-01T00:00:00.000Z',
  editable: true,
  ...over,
});

const row = (over: Partial<ParsedRow> = {}): ParsedRow => ({
  row: 2,
  id: '11111111-1111-1111-1111-111111111111',
  version: '2026-12-01T00:00:00.000Z',
  title: 'Data loss',
  description: '',
  category: 'Technology & Cybersecurity',
  riskResponse: 'mitigate',
  impact: '4',
  likelihood: '3',
  ownerEmail: 'ana@example.com',
  nextReviewDate: '2026-12-31',
  ...over,
});

const CATS = ['Technology & Cybersecurity', 'Financial'];
const OWNERS = new Map([['ana@example.com', 'u1'], ['bo@example.com', 'u2']]);
const plan = (rows: ParsedRow[], current: Current[] = [risk()]) => planChanges(rows, new Map(current.map((c) => [c.id, c])), OWNERS, CATS);

describe('planChanges', () => {
  test('an untouched row is unchanged, even when its version is stale', () => {
    const p = plan([row({ version: 'old' })]);
    expect(p).toMatchObject({ unchanged: 1, updates: [], errors: [] });
  });

  test('only changed fields reach the update, owner by email and blank cells as null', () => {
    const p = plan([row({ impact: '5', ownerEmail: 'bo@example.com', nextReviewDate: '' })]);
    expect(p.errors).toEqual([]);
    expect(p.updates[0]!.input).toEqual({ impact: 5, ownerId: 'u2', nextReviewDate: null });
    expect(p.changes.map((c) => `${c.field}:${c.from}>${c.to}`)).toEqual(['Impact:4>5', 'Owner:ana@example.com>bo@example.com', 'Next review date:2026-12-31>']);
  });

  test('every problem in a row is reported, and nothing is planned for it', () => {
    const p = plan([row({ title: '', category: 'Nope', riskResponse: 'ignore', impact: '6', likelihood: '2.5', ownerEmail: 'x@y.z', nextReviewDate: '2026-02-30' })]);
    expect(p.errors).toHaveLength(7);
    expect(p.updates).toEqual([]);
  });

  test('a changed row on a stale version is refused', () => {
    const p = plan([row({ title: 'New', version: 'old' })]);
    expect(p.errors[0]!.message).toMatch(/after you downloaded/);
    expect(p.updates).toEqual([]);
  });

  test('a row with no Risk ID is refused as a new risk', () => {
    expect(plan([row({ id: '', title: 'Brand new' })]).errors[0]!.message).toMatch(/cannot be created/);
  });

  test('unknown id, a read-only risk and a repeated risk are errors', () => {
    expect(plan([row({ id: '22222222-2222-2222-2222-222222222222' })]).errors).toHaveLength(1);
    expect(plan([row({ title: 'New' })], [risk({ editable: false })]).errors[0]!.message).toMatch(/own department/);
    expect(plan([row({ title: 'A' }), row({ row: 3, title: 'B' })]).errors[0]!.message).toMatch(/more than once/);
  });
});

describe('template round trip', () => {
  test('what is downloaded parses back to the same values', async () => {
    const r = risk({ description: 'Backups fail', title: '=SUM(A1)' });
    const { rows } = await parseUpload(await buildTemplate([r], CATS));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: r.id, version: r.version, title: '=SUM(A1)', description: 'Backups fail', impact: '4', ownerEmail: 'ana@example.com', nextReviewDate: '2026-12-31' });
    expect(plan(rows, [r]).unchanged).toBe(1);
  });

  test('a non-xlsx file is rejected', async () => {
    await expect(parseUpload(Buffer.from('PK nonsense'))).rejects.toThrow(/valid \.xlsx/);
  });
});

const PLAN = '33333333-3333-3333-3333-333333333333';
const curPlan = (over: Partial<CurrentPlan> = {}): CurrentPlan => ({ id: PLAN, riskId: risk().id, code: 'IT-01', title: 'Backups', description: null, status: 'not_started', ownerEmail: 'ana@example.com', ownerId: 'u1', dueDate: '2027-01-31', version: 'v1', ...over });
const planRow = (over: Partial<ParsedPlan> = {}): ParsedPlan => ({ row: 2, code: 'IT-01', id: PLAN, version: 'v1', title: 'Backups', description: '', status: 'not_started', ownerEmail: 'ana@example.com', dueDate: '2027-01-31', ...over });
const plans = (rows: ParsedPlan[], current: CurrentPlan[] = [curPlan()]) => planPlanChanges(rows, new Map(current.map((c) => [c.id, c])), OWNERS, new Map([['IT-01', risk().id]]));

describe('planPlanChanges', () => {
  test('an untouched plan is unchanged, even when its version is stale', () => {
    expect(plans([planRow({ version: 'old' })])).toMatchObject({ unchanged: 1, updates: [], errors: [] });
  });

  test('only changed fields reach the update; blank owner and due date become null', () => {
    const p = plans([planRow({ status: 'completed', ownerEmail: '', dueDate: '' })]);
    expect(p.errors).toEqual([]);
    expect(p.updates[0]!.input).toEqual({ status: 'completed', ownerId: null, dueDate: null });
  });

  test('bad values, an unknown plan and a stale version are errors naming the sheet', () => {
    const bad = plans([planRow({ title: '', status: 'done', ownerEmail: 'x@y.z', dueDate: '2027-02-30' })]);
    expect(bad.errors).toHaveLength(4);
    expect(bad.errors[0]!.message).toMatch(/^Mitigation plans sheet/);
    expect(plans([planRow({ id: '44444444-4444-4444-4444-444444444444' })]).errors).toHaveLength(1);
    expect(plans([planRow({ status: 'completed', version: 'old' })]).errors[0]!.message).toMatch(/after you downloaded/);
  });
});

describe('adding plans', () => {
  const fresh = (over: Partial<ParsedPlan> = {}) => planRow({ id: '', version: '', title: 'Offsite copy', status: '', ownerEmail: '', dueDate: '', ...over });

  test('a blank Plan ID adds a plan on the risk by code, status defaulting to not_started', () => {
    const p = plans([fresh({ dueDate: '2027-03-01' })]);
    expect(p.errors).toEqual([]);
    expect(p.adds).toEqual([{ riskId: risk().id, code: 'IT-01', input: { title: 'Offsite copy', description: '', status: 'not_started', ownerId: null, dueDate: '2027-03-01' } }]);
    expect(p.changes[0]).toMatchObject({ code: 'IT-01', field: 'Plan "Offsite copy"', to: 'added' });
  });

  test('an unknown or missing code, a missing title and a repeated row are errors', () => {
    expect(plans([fresh({ code: 'ZZ-99' })]).errors[0]!.message).toMatch(/not a risk you can edit/);
    expect(plans([fresh({ code: '' })]).errors[0]!.message).toMatch(/Pick a Risk code/);
    expect(plans([fresh({ title: '' })]).errors[0]!.message).toMatch(/title is required/);
    const dup = plans([fresh(), fresh({ row: 3, title: 'offsite COPY' })]);
    expect(dup.adds).toHaveLength(1);
    expect(dup.errors[0]!.message).toMatch(/more than once/);
  });
});

describe('new plan limit', () => {
  test('the 26th new plan in a file is refused', () => {
    const rows = Array.from({ length: 26 }, (_, i) => planRow({ row: i + 2, id: '', version: '', title: `Plan ${i}`, status: '', ownerEmail: '', dueDate: '' }));
    const p = plans(rows);
    expect(p.adds).toHaveLength(25);
    expect(p.errors).toHaveLength(1);
    expect(p.errors[0]!.message).toMatch(/at most 25/);
  });
});

describe('plans sheet round trip', () => {
  test('downloaded plans parse back and show no change', async () => {
    const { plans: parsed } = await parseUpload(await buildTemplate([risk()], CATS, [curPlan({ description: 'Nightly' })]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ id: PLAN, version: 'v1', title: 'Backups', description: 'Nightly', status: 'not_started', dueDate: '2027-01-31' });
    const p = plans(parsed, [curPlan({ description: 'Nightly' })]);
    // The empty new-plan rows at the bottom are skipped, not read as plans to add.
    expect({ unchanged: p.unchanged, adds: p.adds, errors: p.errors }).toEqual({ unchanged: 1, adds: [], errors: [] });
  });
});
