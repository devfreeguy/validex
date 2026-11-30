# PRD-01: Validex as a Verified Agent

## Goal

Validex is registered in the Concordium Agent Registry on testnet, with a Verified by Concordium badge. Its Agent Card advertises its paid endpoints and x402 support, and the card's on-chain hash matches the live card.

## Why it matters

An agent paying Validex can check that an accountable owner stands behind the service before trusting its scores. It also covers the hackathon's "Agent Registry with an ERC-8004 Agent Card" and badge components.

## Context

- Validex already serves `/.well-known/agent-card.json` from `WellKnownModule`.
- The on-chain record stores the card URL (`agent_uri`) and the SHA-256 of the exact served bytes (`metadata_hash`). Any change to the served bytes breaks verification.
- The badge goes into the card as an A2A extension (see REFERENCE.md and FACTS.md).

## Prerequisites (human)

- A Concordium testnet account for the Validex agent owner, with a testnet identity, funded with test CCD. The exported key file sits on the machine running the script, outside the repo.

## Requirements

1. **Card content.** Built with the MCP tool `build_agent_card`. Includes name, description, provider (Validex and its website), one skill per paid endpoint, and services (the API base URL, and an MCP endpoint only if one exists). The Agent Card has no x402 field, so describe x402 support in the `description` and in `services`.
2. **Exact-byte serving.** `/.well-known/agent-card.json` serves the card's exact bytes. No JSON re-serialisation anywhere in the path (Nest, Fastify, Caddy compression is fine, but the body bytes must match).
3. **Registration script.** A one-time script in `scripts/concordium/` that calls `build_register` through the MCP, uses the returned `parameter_hex` as the contract update parameter, signs with the owner account key, submits, and waits for finalization. Prints the token ID, badge and explorer link.
4. **Badge.** Calls `get_badge_json`, adds the extension to the card, re-hosts it, and updates the on-chain hash with `build_set_agent_uri`. Confirms with `verify_agent_card` (`match: true`) and `check_badge` (valid).
5. **Config.** Add to the Joi schema, `.env.example` and `deploy/.env.example`: `CONCORDIUM_REGISTRY_URL`, `CONCORDIUM_INDEXER_URL`, `CONCORDIUM_GRPC_ENDPOINT`, `VALIDEX_AGENT_BADGE`, `VALIDEX_AGENT_CARD_SHA256`. Testnet values as defaults. No mainnet values.
6. **Discovery.** Show the badge in `/.well-known/agent.json`, `llms.txt`, and the landing page footer as "Verified by Concordium", linking to the public badge check URL.

## Suggested implementation

- Create a `ConcordiumConfigService` in `config/`, modelled on `AlgorandConfigService`. Every later PRD reads Concordium settings through it. Nothing else reads Concordium env variables directly.
- Store the card as a static file (for example `apps/api/assets/agent-card.json`) and have the well-known controller read it once at startup as a Buffer and send it with `Content-Type: application/json`. Do not parse and re-stringify it.
- Write the registration script in plain Node (`.mjs`) using `@concordium/web-sdk` for signing, following the key-loading method in FACTS.md. The MCP builders do the payload work; the script only signs and submits. Builders return `parameter_hex` and `parameter_json`; server-side signing uses `parameter_hex`.
- Keep the script idempotent: if `VALIDEX_AGENT_BADGE` is already set and `check_badge` passes, print that and exit.

## Tests

- The SHA-256 of the bytes served at `/.well-known/agent-card.json` equals `VALIDEX_AGENT_CARD_SHA256`.
- The existing well-known controller specs still pass. Update them if the card source changed.

## Acceptance

- `check_badge` for `VALIDEX_AGENT_BADGE` returns valid with no errors.
- `verify_agent_card` returns `match: true` against the deployed card URL.
- The registration and set-URI transaction links are recorded in `docs/concordium/EVIDENCE.md`.

## Commit

`feat(concordium): register validex as a verified agent`
