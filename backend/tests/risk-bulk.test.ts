import { describe, expect, test } from 'bun:test';
import { buildTemplate, parseUpload, planChanges, type Current, type ParsedRow } from '../v1/utils/riskSheet.js';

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

  test('unknown id, a read-only risk and a repeated risk are errors', () => {
    expect(plan([row({ id: '22222222-2222-2222-2222-222222222222' })]).errors).toHaveLength(1);
    expect(plan([row({ title: 'New' })], [risk({ editable: false })]).errors[0]!.message).toMatch(/own department/);
    expect(plan([row({ title: 'A' }), row({ row: 3, title: 'B' })]).errors[0]!.message).toMatch(/more than once/);
  });
});

describe('template round trip', () => {
  test('what is downloaded parses back to the same values', async () => {
    const r = risk({ description: 'Backups fail', title: '=SUM(A1)' });
    const rows = await parseUpload(await buildTemplate([r], CATS));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: r.id, version: r.version, title: '=SUM(A1)', description: 'Backups fail', impact: '4', ownerEmail: 'ana@example.com', nextReviewDate: '2026-12-31' });
    expect(plan(rows, [r]).unchanged).toBe(1);
  });

  test('a non-xlsx file is rejected', async () => {
    await expect(parseUpload(Buffer.from('PK nonsense'))).rejects.toThrow(/valid \.xlsx/);
  });
});
