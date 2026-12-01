import { createHash } from 'node:crypto';

function serialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(serialize).join(',')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${serialize(record[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * JSON with keys sorted at every level and no whitespace. The value is first
 * passed through JSON, as it is on its way into the database, so Dates and
 * undefined fields hash the same before and after storage.
 */
export function canonicalJson(value: unknown): string {
  return serialize(JSON.parse(JSON.stringify(value)));
}

/** SHA-256 (hex) of the canonical report, with `meta.anchor` excluded. */
export function hashReport(report: unknown): string {
  const copy = JSON.parse(JSON.stringify(report)) as {
    meta?: { anchor?: unknown };
  } | null;
  if (copy?.meta) delete copy.meta.anchor;
  return createHash('sha256').update(canonicalJson(copy), 'utf8').digest('hex');
}
