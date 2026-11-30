# Concordium Reference (researched, not yet live-verified)

These facts come from Concordium's docs and from public hackathon repos that used them on testnet in November 2026. PRD-00 must confirm each one live and record the result in FACTS.md. Treat this file as a starting point, not as truth.

## Testnet network

| Item | Value |
|---|---|
| CAIP-2 network ID | `ccd:4221332d34e1694168c2a0c0b3fd0f27` |
| Genesis hash | `4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796` |
| gRPC node | `grpc.testnet.concordium.com:20000` |
| Agent Registry (CIS-8004) | `<12802,0>` (confirm via `contract_info`; do not hardcode without checking) |
| External Key Registry (CIS-8) | `<12801,0>` (same) |
| Explorer | CCDExplorer testnet (`https://ccdexplorer.io/testnet`) and CCDScan testnet |
| Faucet | Test CCD is free; request from the wallet or the testnet faucet |

## Agent Registry services

| Service | URL |
|---|---|
| Hosted MCP server (JSON-RPC) | `https://agent-registry-mcp.concordium.com/mcp` |
| REST twins of MCP tools | `https://agent-registry-mcp.concordium.com/v1/...` |
| Swagger / OpenAPI | `/docs`, `/openapi.json` on the MCP host |
| Health | `/healthz` on the MCP host |
| Indexer (search, enumeration) | `https://agent-registry-indexer.concordium.com/` |
| Badge checker UI | `https://agent-registry-mcp.concordium.com/badge-checker/` |

REST naming rule: MCP tool `verb_noun` maps to `/v1/verb-noun/{badge}`.

Known REST routes (used live by other projects):
- `GET /v1/check-badge/{badge}`
- `GET /v1/verify-agent-card/{badge}` (reported to accept `?network=testnet`)
- `GET /v1/get-badge-JSON/{badge}`
- `GET /v1/badge-check/{account or badge}?network=testnet`

Reported: no auth, CORS open, network resolved from the badge itself.

Indexer (from Concordium docs, endpoints relative to the indexer base):
- `GET /agents?owner=...&status=...&limit=...&offset=...`
- `GET /agents/search?q=<term>` (substring search across `agent_uri` and token ID text)
- `GET /agents/:token_id`, `/agents/:token_id/history`, `/events/registrations`, `/events/transfers`, `/health`

Unknown: how the hosted indexer selects testnet vs mainnet, and its response field names. PRD-00 must find out.

## Key MCP tools

- Discovery: `list_agents`, `search_agents`, `recent_registrations`, `agent_history` (need the indexer)
- Lookups: `agent_by_token_address`, `agents_by_owner`, `agent_of`, `is_active`, `get_metadata`, `get_agent_wallet`
- Builders (return `{ hex, schema_json }`, never take keys): `build_register`, `build_set_agent_uri`, `build_set_metadata`, `build_revoke`, `build_transfer`
- Badges and cards: `build_agent_card`, `build_agent_badge`, `get_badge_json`, `check_badge`, `verify_agent_card`
- Utilities: `contract_info`, `network_status`, `token_address`, `parse_token_address`

## Agent Card and badge

- The Agent Card is a JSON file at a public URL. That URL is the agent's `agent_uri`.
- The SHA-256 of the exact served bytes is stored on-chain as `metadata_hash`. The card must be served byte for byte.
- The card is valid as both an ERC-8004 registration file and an A2A Agent Card.
- The badge is the agent NFT's CIS-2 token address (short Base58Check form, for example `JyP9...`).
- In the card, the badge is an A2A extension in `capabilities.extensions`, URI `https://docs.concordium.com/a2a-extensions/concordium-badge/v1`, with params `tokenAddress`, `owner`, `contracts`, `verify`, optional `verification`. Older cards may use a top-level `concordium` object; verifiers should accept both.
- Verifying a badge: parse the token address, confirm the contract is CIS-8004, require status Active, fetch the card and check its SHA-256 matches `metadata_hash`.
- Testnet identities are issued without real verification, so a testnet badge proves the machinery works, not that a real person was checked.

## Registration flow (from Concordium docs)

1. `build_agent_card` with name, description, skills, owner account, card URL. Returns JSON plus SHA-256.
2. Host the card at that URL, exact bytes.
3. `build_register` with `agent_uri`, `metadata_hash_hex`, sender account. Returns a sign-ready payload.
4. Sign and submit with a Concordium wallet. A new agent NFT is minted with a `token_id`.
5. `verify_agent_card` with the token. `match: true` means the hosted card matches.
6. To add the badge: `get_badge_json`, add the extension to the card, re-host, then `build_set_agent_uri` with the new hash, sign and submit.

## x402 on Concordium

- Official package: `@x402/concordium` (merged into the x402 repo 26 June 2026), with client, server and facilitator roles.
- Spec: `specs/schemes/exact/scheme_exact_concordium.md` in the x402 repo.
- Scheme `exact`. The buyer signs a V1 sponsored transaction (sender signature only, sponsor slot empty). The facilitator adds the sponsor signature, broadcasts over gRPC v2 and waits for finalization (about 10 seconds).
- The sponsor account is named in `extra.feePayer`. The payment payload is `{ signedTransaction }`.
- Reported wire-format detail: `amount` sits at the top level of each requirement entry, and the resource description is a top-level `resource` object.
- Assets: CCD or a protocol-level token (PLT). PLT decimals come from the chain.
- There is no public hosted Concordium facilitator. Every working entry self-hosts it with `@x402/concordium`. Reported cost about 5 test CCD per settlement for the sponsor.
- An independent public facilitator exists (`concordium-facilitator.onrender.com`), but do not depend on a third party for the submission.

## Anchoring data on-chain

- Transaction type: Register Data. Records an arbitrary byte array on-chain, used to anchor hashes and timestamped proofs.
- Supported in `@concordium/web-sdk`. Confirm the current API and the size limit in PRD-00.

## Sponsored transactions

- Protocol-level sponsored transactions arrived with Protocol 10 (March 2026). A sponsor account pays the fee on behalf of the sender.
- Tutorial: Concordium docs, "Protocol-level sponsored transactions".

## Sources

- Concordium hackathon announcement: https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club
- Agent Registry docs: https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/index.html
- Use the Agent Registry: https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
- MCP service: https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html
- Badge: https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html
- Indexer: https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/indexer.html
- Transactions (Register Data): https://docs.concordium.com/en/mainnet/learn/transactions/index.html
- Sponsored transactions: https://docs.concordium.com/en/mainnet/tutorials/protocol-level-sponsored-transactions/index.html
- Concordium joins x402 Foundation: https://www.concordium.com/article/concordium-x402-foundation
- Example testnet facts: https://github.com/Ubattronjol/concordium-abogo
- Example self-hosted facilitator: https://github.com/je26/concordium-agent-commerce
- Example REST badge usage: https://github.com/mohammad-modares/trusted-agent-id
