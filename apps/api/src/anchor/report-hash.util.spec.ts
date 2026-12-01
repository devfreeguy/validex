import { createHash } from 'node:crypto';
import { canonicalJson, hashReport } from './report-hash.util';

describe('canonical report hash', () => {
  const report = {
    meta: { analysisId: 'val_1', tier: 'full' },
    summary: { score: 71.5, grade: 'B' },
    validators: [{ id: 'https', evidence: ['a', 'b'] }],
  };

  it('sorts keys at every level and adds no whitespace', () => {
    expect(canonicalJson({ b: [{ d: null, c: 'x y' }], a: 1 })).toBe(
      '{"a":1,"b":[{"c":"x y","d":null}]}',
    );
  });

  it('is the SHA-256 of the canonical form', () => {
    expect(hashReport({ b: 2, a: 1 })).toBe(
      createHash('sha256').update('{"a":1,"b":2}').digest('hex'),
    );
  });

  it('is the same regardless of key order', () => {
    const reordered = {
      validators: [{ evidence: ['a', 'b'], id: 'https' }],
      summary: { grade: 'B', score: 71.5 },
      meta: { tier: 'full', analysisId: 'val_1' },
    };

    expect(hashReport(reordered)).toBe(hashReport(report));
  });

  it('excludes meta.anchor without changing the report', () => {
    const anchored = {
      ...report,
      meta: { ...report.meta, anchor: { status: 'finalized' } },
    };

    expect(hashReport(anchored)).toBe(hashReport(report));
    expect(anchored.meta.anchor).toEqual({ status: 'finalized' });
  });

  it('matches before and after a JSON round trip', () => {
    const live = {
      checkedAt: new Date('2026-12-01T00:00:00.000Z'),
      missing: undefined,
      list: [undefined],
    };

    expect(hashReport(live)).toBe(
      hashReport({ checkedAt: '2026-12-01T00:00:00.000Z', list: [null] }),
    );
  });

  it('changes when a value or the array order changes', () => {
    expect(
      hashReport({ ...report, summary: { score: 71.6, grade: 'B' } }),
    ).not.toBe(hashReport(report));
    expect(
      hashReport({
        ...report,
        validators: [{ id: 'https', evidence: ['b', 'a'] }],
      }),
    ).not.toBe(hashReport(report));
  });
});
