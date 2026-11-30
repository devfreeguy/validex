// PRD-00 item 3: MCP JSON-RPC. Builders never take keys and nothing is signed.
import { writeFileSync } from 'node:fs';
const M = 'https://agent-registry-mcp.concordium.com/mcp';
let id = 0;
async function rpc(method, params) {
  const res = await fetch(M, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(60_000) });
  return res.json();
}
const call = async (name, args) => {
  const r = await rpc('tools/call', { name, arguments: args });
  writeFileSync(`out/mcp-${name}-${args.network ?? 'default'}.json`, JSON.stringify(r, null, 2));
  console.log(`\n### ${name} ${JSON.stringify(args).slice(0, 200)}`);
  console.log(JSON.stringify(r).slice(0, 3500));
  return r;
};
const list = await rpc('tools/list');
writeFileSync('../../docs/concordium/mcp-tools.json', JSON.stringify(list.result, null, 2) + '\n');
console.log('tools', list.result.tools.length);
for (const t of list.result.tools.filter((t) => ['build_register', 'build_agent_card', 'search_agents', 'contract_info', 'token_address'].includes(t.name)))
  console.log(t.name, JSON.stringify(t.inputSchema));

// Dummy values: a public testnet account taken from the sample badge, example.com URLs.
const account = '3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M';
await call('contract_info', { network: 'testnet' });
await call('contract_info', {});
await call('network_status', { network: 'testnet' });
await call('token_address', { contract_index: 12802, token_id: 1482, network: 'testnet' });
await call('token_address', { contract_index: 12802, token_id: 1482 });
await call('parse_token_address', { token_address: 'JyP9XhWi7SMJS7WQfCw7V' });
await call('build_agent_card', { network: 'testnet', name: 'Spike Dummy Agent', description: 'Dummy card for a shape check.', agent_uri: 'https://example.com/.well-known/agent-card.json', owner_account: account });
await call('build_register', { network: 'testnet', agent_uri: 'https://example.com/.well-known/agent-card.json', metadata_hash_hex: '00'.repeat(32), sender: account });
await call('search_agents', { network: 'testnet', q: 'concordium-agent-commerce.vercel.app', limit: 5 });
