// PRD-00 items 1 and 2: card hash mismatch verdict, and local badge derivation.
import { ContractAddress, tokenAddressToBase58 } from '@concordium/web-sdk';
const R = 'https://agent-registry-mcp.concordium.com';
for (const tokenId of [1482, 0, 1, 2]) {
  let badge = 'derive failed';
  const hex = Buffer.alloc(8);
  hex.writeBigUInt64LE(BigInt(tokenId));
  try {
    badge = tokenAddressToBase58({ contract: ContractAddress.create(12802, 0), id: hex.toString('hex') });
  } catch (e) {
    console.log(e.message);
  }
  const mcp = await (await fetch(`${R}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'token_address', arguments: { contract_index: 12802, token_id: tokenId } } }) })).json();
  const expected = JSON.parse(mcp.result.content[0].text).token_address;
  console.log(`\ntoken ${tokenId}: sdk ${badge} mcp ${expected} equal=${badge === expected}`);
  if (tokenId === 1482) continue;
  const r = await (await fetch(`${R}/v1/check-badge/${expected}?network=testnet`)).json();
  console.log(JSON.stringify({ badge_valid: r.badge_valid, status: r.on_chain?.status, http_status: r.http_status, checks: r.checks, issues: r.issues?.map((i) => `${i.severity}:${i.field}`) }));
  const v = await (await fetch(`${R}/v1/verify-agent-card/${expected}?network=testnet`)).json();
  console.log('verify-agent-card match:', v.match, v.fetched?.http_status);
}
