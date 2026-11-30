// PRD-00 items 1 and 2: Agent Registry REST and indexer. Read-only, testnet.
import { writeFileSync, mkdirSync } from 'node:fs';

const REST = 'https://agent-registry-mcp.concordium.com';
const INDEXER = 'https://agent-registry-indexer.concordium.com';
const BADGE = process.argv[2] ?? 'JyP9XhWi7SMJS7WQfCw7V';
mkdirSync('out', { recursive: true });

export async function get(url, name) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  writeFileSync(`out/${name}.json`, text);
  console.log(`\n### GET ${url}\n${res.status} ${res.headers.get('content-type')}`);
  for (const [k, v] of res.headers) {
    if (/ratelimit|access-control|retry/i.test(k)) console.log(`${k}: ${v}`);
  }
  console.log(text.slice(0, 2500));
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

await get(`${REST}/v1/check-badge/${BADGE}`, 'check-badge');
await get(`${REST}/v1/verify-agent-card/${BADGE}`, 'verify-agent-card');
await get(`${REST}/v1/get-badge-JSON/${BADGE}`, 'get-badge-json');
await get(`${REST}/v1/badge-check/${BADGE}?network=testnet`, 'badge-check-badge');
await get(`${INDEXER}/`, 'indexer-root');
await get(`${INDEXER}/health`, 'indexer-health');
