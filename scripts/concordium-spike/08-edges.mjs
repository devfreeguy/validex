// PRD-00 items 1 and 2: unknown and revoked agents, host search behaviour.
const R = 'https://agent-registry-mcp.concordium.com';
const I = 'https://agent-registry-indexer.concordium.com';
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(30_000) }); return [r.status, await r.text()]; };
const mcp = async (name, args) => JSON.parse((await (await fetch(`${R}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json()).result.content[0].text);
for (const [label, id] of [['revoked', 11], ['unknown', 99999999]]) {
  const t = (await mcp('token_address', { contract_index: 12802, token_id: id })).token_address;
  for (const route of ['check-badge', 'verify-agent-card', 'get-badge-JSON']) {
    const [s, b] = await get(`${R}/v1/${route}/${t}?network=testnet`);
    console.log(`\n## ${label} ${t} ${route} -> ${s}\n${b.slice(0, 700)}`);
  }
}
for (const q of ['rgraulus.github.io', 'ice.co.uk', 'https://rgraulus.github.io/']) {
  const [s, b] = await get(`${I}/agents/search?network=testnet&q=${encodeURIComponent(q)}&limit=3`);
  const j = JSON.parse(b);
  console.log(`\n## search ${q} -> ${s} count=${j.count}`, j.agents.map((a) => `${a.token_id} ${a.status} ${a.agent_uri}`));
}
const [, rev] = await get(`${I}/agents?network=testnet&status=Revoked&limit=500`);
const hit = JSON.parse(rev).agents.find((a) => a.agent_uri?.startsWith('https://'));
const host = new URL(hit.agent_uri).host;
const [, sb] = await get(`${I}/agents/search?network=testnet&q=${host}&limit=200`);
console.log('\nsearch includes revoked agents:', JSON.parse(sb).agents.some((a) => a.status === 'Revoked'), host);
