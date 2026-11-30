# PRD-00: Foundation

## Goal

1. Close the known paywall bypass.
2. Verify, with live calls on Concordium testnet, every fact the later PRDs depend on, and record the results in `docs/concordium/FACTS.md`.

Nothing Concordium-related is built until FACTS.md exists.

## Part A: paywall bypass fix

### Problem

The x402 preHandler in `apps/api/src/main.ts` matches protected routes using the raw `request.url`. Fastify routes a normalised URL, so `/v1/validate/%66ull` and `/v1/validate/full;a=1` reach paid handlers without payment.

### Requirements

1. Match protected routes on the route Fastify actually resolved (method plus `request.routeOptions.url`), not the raw URL.
2. Requests that don't resolve to a protected route must still skip the hook, so free routes stay free.

### Suggested implementation

- Change only the lookup at the top of `enforceX402Payment`. Build the key from `request.method` and `request.routeOptions.url`. Leave the rest of the hook alone.
- Check that `routeOptions.url` gives the route pattern (for example `/v1/validate/full`) and not the concrete path, and confirm the keys in `PROTECTED_ROUTES` use the same form, including the `/v1` prefix.

### Tests

Boot the Nest app with the real hook (or a Fastify instance with the same hook and routes) and assert:
- `POST /v1/validate/full` with no payment returns 402.
- `POST /v1/validate/%66ull` returns 402.
- `POST /v1/validate/full;a=1` returns 402 or 404, never 201.
- `GET /v1/validate/:analysisId` and `GET /v1/health` are not intercepted.

### Commit

`fix(x402): match protected routes on resolved route, not raw url`

## Part B: live fact check

### Rules

- Concordium **testnet only**.
- Work in `scripts/concordium-spike/`. This is throwaway code and is not part of the API build. Exclude it from lint and the build if needed.
- Record every result, including raw responses (trimmed if long), in `docs/concordium/FACTS.md`.
- Mark each item **VERIFIED** or **FAILED**. If it fails, record the error. Do not guess and do not fill gaps from memory.
- `REFERENCE.md` lists what research found. Use it as a starting point and confirm or correct each fact.

### Items to verify

**1. Agent Registry REST** (`https://agent-registry-mcp.concordium.com`)
- `GET /healthz`
- `GET /openapi.json`: save to `docs/concordium/registry-openapi.json` and list every route in FACTS.md.
- `GET /v1/check-badge/{badge}`, `/v1/verify-agent-card/{badge}`, `/v1/get-badge-JSON/{badge}`, `/v1/badge-check/{account}?network=testnet`
- Use a public testnet badge from a known project (for example `JyP9XhWi7SMJS7WQfCw7V`). Record the full response shape for each.

**2. Indexer** (`https://agent-registry-indexer.concordium.com`)
- Find the search endpoint (expected `/agents/search?q=`).
- Record how testnet is selected, the response fields, whether `agent_uri` and badge or token address are returned, and pagination.
- Search for the domain of a known testnet agent card (for example a GitHub Pages host used by a public project) and confirm the agent is returned.

**3. MCP JSON-RPC** (`https://agent-registry-mcp.concordium.com/mcp`)
- `tools/list`: save to `docs/concordium/mcp-tools.json`.
- How an MCP client selects testnet.
- `contract_info` for testnet: record the CIS-8004 and CIS-8 addresses.
- `build_agent_card` with dummy data: record the output shape.
- `build_register` with dummy data: record the exact `{ hex, schema_json }` shape.

**4. `@x402/concordium`**
- Install in the spike folder only. Record the installed version.
- Exact exported names for the client, server and facilitator roles, with their constructor options.
- Default testnet network ID and gRPC endpoint.
- How `feePayer` is configured on the facilitator and advertised.
- Read `specs/schemes/exact/scheme_exact_concordium.md` in the x402 repo. Summarise the requirement fields and payload fields.
- Whether it plugs into the `x402ResourceServer` from `@x402/core` 2.24 the same way `ExactAvmScheme` does (via `register(network, scheme)`).
- Whether any stablecoin PLT exists on testnet (for example EURR or USDR). Record the token ID and decimals, or "none found".

**5. `@concordium/web-sdk`**
- Current major version.
- How to build, sign and send a Register Data transaction from Node with an account key, and wait for finalization.
- The maximum data size for Register Data.
- How to read a finalized transaction back by hash and get its registered data (needed for PRD-03's verify endpoint).
- The format of an exported Concordium wallet account key file, and how the SDK loads it.

**6. Browser wallet**
- How `@concordium/browser-wallet-api-helpers` connects and sends a contract update transaction.
- Whether the `{ hex, schema_json }` output of `build_register` can be passed to the wallet directly, or how it must be converted. Find a public example if possible.

**7. Accounts needed**
- List the testnet accounts the later PRDs need (Validex agent owner, anchor signer, facilitator sponsor, payTo) and how to create and fund each one. Do not create them; just document the steps for the human.

### Output

`docs/concordium/FACTS.md`, one section per item above, each marked VERIFIED or FAILED, with evidence.

### Commit

`docs(concordium): record verified integration facts`

## Acceptance

- Part A tests pass, and the full existing suite still passes.
- FACTS.md exists with every item marked.
- The summary lists every FAILED item, and says which later PRDs it affects.
