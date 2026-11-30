// PRD-00 item 2: indexer search, network selection, pagination. Read-only.
const I = 'https://agent-registry-indexer.concordium.com';
async function g(path) {
  const res = await fetch(I + path, { signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  const a = body?.agents;
  console.log(`\n### ${path} -> ${res.status}`);
  if (a) console.log(JSON.stringify({ network: body.network, count: body.count, total: body.total, extraKeys: Object.keys(body), ids: a.slice(0, 6).map((x) => x.token_id), uris: a.slice(0, 4).map((x) => x.agent_uri) }));
  else console.log(text.slice(0, 700));
  return body;
}
for (const p of [
  '/agents/search?network=testnet&q=github.io&limit=5',
  '/agents/search?network=testnet&q=github.io&limit=5&offset=5',
  '/agents/search?network=testnet&q=GITHUB.IO&limit=2',
  '/agents?network=testnet&q=github.io&limit=2',
  '/agents/search?network=testnet&q=concordium-agent-commerce.vercel.app',
  '/agents/search?network=testnet&q=1482',
  '/agents/search?network=testnet&q=no-such-host-zz91.example',
  '/agents/search?network=testnet',
  '/agents/search?network=testnet&q=%25&limit=2',
  '/agents/search?network=testnet&q=_&limit=2',
  '/agents?network=testnet&limit=100000',
  '/agents?network=testnet&status=Revoked&limit=3',
  '/agents?network=testnet&owner=3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M',
  '/agents?network=bogus&limit=1',
  '/agents/999999999?network=testnet',
  '/agents/1482/history?network=testnet',
]) await g(p);
