// PRD-00 items 1 and 3: remaining builder shape and error responses.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const R = 'https://agent-registry-mcp.concordium.com';
const o = await (await fetch(`${R}/openapi.json`)).json();
writeFileSync('../../docs/concordium/registry-openapi.json', JSON.stringify(o, null, 2) + '\n');
const card = JSON.parse(JSON.parse(readFileSync('out/mcp-build_agent_card-testnet.json')).result.content[0].text);
console.log('hash matches returned card string:', createHash('sha256').update(card.agent_card_json).digest('hex') === card.metadata_hash_hex);
console.log('CheckResult schema', JSON.stringify(o.components.schemas.CheckResult).slice(0, 1500));
console.log('responses', JSON.stringify(o.components.responses).slice(0, 1500));
for (const p of [
  '/v1/build-set-agent-uri/JyP9XhWi7SMJS7WQfCw7V?metadata_hash_hex=' + '11'.repeat(32),
  '/v1/check-badge/notabadge',
  '/v1/check-badge/3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M?network=testnet',
  '/v1/check-badge/3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M',
  '/v1/check-badge/JyP9XhWi7SMJS7WQfCw7V?network=mainnet',
  '/v1/verify-agent-card/JyP9XhWi7SMJS7WQfCw7V?fetch=false&network=testnet',
]) {
  const res = await fetch(R + p, { signal: AbortSignal.timeout(30_000) });
  console.log(`\n### ${p} -> ${res.status}\n${(await res.text()).slice(0, 1800)}`);
}
const bad = await fetch(`${R}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'agent_of', arguments: { token_id: 999999999, network: 'testnet' } } }) });
console.log('\nMCP missing agent', bad.status, (await bad.text()).slice(0, 600));
const reg = JSON.parse(readFileSync('../../docs/concordium/mcp-tools.json')).tools;
for (const n of ['build_register', 'build_set_agent_uri']) console.log('\n', n, reg.find((t) => t.name === n).description);
