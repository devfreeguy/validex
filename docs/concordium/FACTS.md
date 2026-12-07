# Concordium integration facts (PRD-00)

Checked live on **30 November 2026** against Concordium **testnet**. Probe scripts are in `scripts/concordium-spike/`. Their raw output goes to `scripts/concordium-spike/out/`, which is not committed, so the responses that matter are copied here (trimmed).

Until 2 December 2026 nothing was broadcast and every signature used a random throwaway key. Item 5 was then closed with one real Register Data transaction (see 5.1) from a funded testnet account; nothing else was sent.

## Status

| # | Item | Status | Blocks |
|---|---|---|---|
| 1 | Agent Registry REST | **VERIFIED** | none |
| 2 | Indexer | **VERIFIED** | none |
| 3 | MCP JSON-RPC | **VERIFIED** | none (output shape differs from REFERENCE.md) |
| 4 | `@x402/concordium` | **VERIFIED** | none (settlement exercised in PRD-04, see 4.9) |
| 5 | `@concordium/web-sdk` | **VERIFIED** (2 December 2026): real send, finalization, read back and key file | none |
| 6 | Browser wallet | **FAILED** (partly): no real wallet connect or signature | PRD-05 |
| 7 | Accounts needed | **VERIFIED** (documented only) | none |

Item 6 needs a browser wallet, which only a human can set up (item 7). Item 5 was closed once a funded account existed.

## Read this first: surprises that change later PRDs

1. **No service defaults to testnet.** The indexer defaults to `devnet`. The MCP tools default to `mainnet`. REST account lookups without `network` answer for `mainnet`. Always send `testnet` explicitly.
2. **A badge's network wins over the query.** `check-badge` with `?network=mainnet` on a testnet badge still returns `badge_valid: true`, with `network: "testnet"` and a warning. Always assert `response.network === "testnet"`.
3. **MCP builders do not return `{ hex, schema_json }`.** They return `parameter_hex` and `parameter_json`, and no schema.
4. **`@concordium/web-sdk` is ESM only.** The API compiles to CommonJS. A static import fails type checking (TS1479) and `require` fails where `require(esm)` is off (see 5.7).
5. **`@x402/concordium` must be pinned to 2.24.x.** The latest, 2.32.0, depends on `@x402/core ~2.32.0`. The API has 2.24.0.
6. **A 32 byte anchor costs about 4.4 test CCD.** The faucet gives 20,000 CCD once per account.
7. **The public gRPC node rate limits.** Scanning blocks returned HTTP 429.

## Testnet constants

| Item | Value | Source |
|---|---|---|
| CAIP-2 network ID | `ccd:4221332d34e1694168c2a0c0b3fd0f27` | package constant, registry responses |
| Genesis hash | `4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796` | `getConsensusStatus` |
| Protocol version | 10 | `getConsensusStatus` |
| gRPC | `grpc.testnet.concordium.com:20000` (TLS) | live calls |
| Agent Registry CIS-8004 | `<12802,0>`, module `0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb` | `contract_info`, `getInstanceInfo` |
| External Key Registry CIS-8 | `<12801,0>` | `contract_info` |
| Explorer (transaction) | `https://ccdexplorer.io/testnet/transaction/{txHash}` | `getExplorerTxUrl` (URL not opened in a browser) |
| Explorer named by the registry | `https://testnet.ccdscan.io` | `contract_info` |

---

## 1. Agent Registry REST: VERIFIED

Script: `01-registry.mjs`, `04-mcp-more.mjs`, `08-edges.mjs`, `11-mismatch.mjs`. Base: `https://agent-registry-mcp.concordium.com`.

`GET /healthz` returned `200 {"ok":true,"version":"0.1.0"}`.

`GET /openapi.json` is saved to `docs/concordium/registry-openapi.json`. All routes:

| Route | Query |
|---|---|
| `GET /v1/check-badge/{id}` (badge or account) | `network` |
| `GET /v1/badge-check/{id}` (permanent alias) | `network` |
| `GET /v1/verify-agent-card/{token_address}` | `network`, `fetch` (default true) |
| `GET /v1/get-badge-JSON/{token_address}` | `network` |
| `GET /v1/get-badge-json/{token_address}` (alias) | `network` |
| `GET /v1/build-set-agent-uri/{token_address}` | `network`, `metadata_hash_hex`, `agent_uri`, `sender` |
| `GET /healthz` | |
| `POST /mcp` | JSON-RPC 2.0 |

No auth, `access-control-allow-origin: *`. The OpenAPI file says rate limited per IP with `429` and `Retry-After`. The limit itself was not measured.

### check-badge and badge-check (single badge)

`GET /v1/check-badge/JyP9XhWi7SMJS7WQfCw7V` returned 200:

```json
{
  "token_id": 1482,
  "token_address": "JyP9XhWi7SMJS7WQfCw7V",
  "agent_uri": "https://concordium-agent-commerce.vercel.app/cards/seller-agent-card.json",
  "http_status": 200,
  "card_sha256": "aff3dee1fa154884ab195fb2e149dc0dadb265f7c3a6a6e6f21b4d3afce5cb14",
  "on_chain": {
    "owner_account": "3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
    "status": "Active",
    "agent_uri": "https://concordium-agent-commerce.vercel.app/cards/seller-agent-card.json",
    "metadata_hash_hex": "aff3dee1fa154884ab195fb2e149dc0dadb265f7c3a6a6e6f21b4d3afce5cb14"
  },
  "checks": {
    "on_chain_agent_found": true,
    "status_active": true,
    "has_agent_uri": true,
    "card_fetched": true,
    "hash_matches_on_chain": true,
    "badge_present": true,
    "badge_embedding": "extension",
    "badge_well_formed": true,
    "token_address_matches": true,
    "owner_matches": true,
    "contracts_match": true,
    "verify_present": true,
    "extension_conformant": true,
    "verification_present": true
  },
  "badge_valid": true,
  "issues": [],
  "network": "testnet",
  "expected": {
    "chain": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "contracts": {
      "cis8004": "12802,0",
      "cis8": "12801,0"
    }
  }
}
```

`/v1/badge-check/{badge}?network=testnet` returned the same shape.

### check-badge (account form)

Returns `{ network, account, agent_count, summary: { valid, invalid }, expected, agents: [ ...single badge shape... ] }`. Without `network` it answered `"network": "mainnet", "agent_count": 0` for a testnet account.

### verify-agent-card

```json
{
  "network": "testnet",
  "token_id": "1482",
  "on_chain_uri": "https://concordium-agent-commerce.vercel.app/cards/seller-agent-card.json",
  "on_chain_hash_hex": "aff3dee1fa154884ab195fb2e149dc0dadb265f7c3a6a6e6f21b4d3afce5cb14",
  "fetched": {
    "http_status": 200,
    "byte_length": 3375,
    "sha256_hex": "aff3dee1fa154884ab195fb2e149dc0dadb265f7c3a6a6e6f21b4d3afce5cb14"
  },
  "match": true
}
```

With `?fetch=false` the response has no `fetched` object and `match` is `null`.

### get-badge-JSON

```json
{
  "network": "testnet",
  "token_address": "JyP9XhWi7SMJS7WQfCw7V",
  "token_id": 1482,
  "status": "Active",
  "owner_account": "3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
  "agent_wallet": "3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
  "agent_uri": "https://concordium-agent-commerce.vercel.app/cards/seller-agent-card.json",
  "extension": {
    "uri": "https://docs.concordium.com/a2a-extensions/concordium-badge/v1",
    "description": "Verified by Concordium badge — on-chain agent identity in a CIS-8004 registry",
    "required": false,
    "params": {
      "tokenAddress": "ccd:4221332d34e1694168c2a0c0b3fd0f27/cis-2:JyP9XhWi7SMJS7WQfCw7V",
      "owner": {
        "account": "ccd:4221332d34e1694168c2a0c0b3fd0f27:3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M"
      },
      "agentWallet": "ccd:4221332d34e1694168c2a0c0b3fd0f27:3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
      "contracts": {
        "cis8004": "ccd:4221332d34e1694168c2a0c0b3fd0f27:12802.0",
        "cis8": "ccd:4221332d34e1694168c2a0c0b3fd0f27:12801.0"
      },
      "verify": "Resolve tokenAddress via CIS-8004 agent_of; confirm owner + status=Active + card SHA-256 == metadata_hash.",
      "verification": {
        "service": "Concordium Agent Registry",
        "verifyUrl": "https://agent-registry-mcp.concordium.com/v1/badge-check/JyP9XhWi7SMJS7WQfCw7V",
        "mcp": "https://agent-registry-mcp.concordium.com/mcp",
        "docs": "https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html"
      }
    }
  },
  "registrations_entry": {
    "agentId": 1482,
    "agentRegistry": "ccd:4221332d34e1694168c2a0c0b3fd0f27:12802.0"
  },
  "docs": "https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html"
}
```

`next_steps` (omitted above) is an array of five instruction strings.

### Failure cases

| Case | check-badge | verify-agent-card | get-badge-JSON |
|---|---|---|---|
| Revoked (token 11) | 200, `badge_valid: false`, `on_chain.status: "Revoked"`, `checks.status_active: false` | 200, `match: null` | 409 `{"error":"agent_revoked"}` |
| Unknown token | 200, `badge_valid: false`, `on_chain: null`, `checks.on_chain_agent_found: false` | 200, all on-chain fields `null` | 404 `{"error":"not_found"}` |
| Card URL returns 404 (tokens 0 to 2) | 200, `badge_valid: false`, `on_chain.status: "Active"`, `checks.card_fetched: false`, `checks.hash_matches_on_chain: false` | `match: false` | not tried |
| Malformed id | 400 `{"error":"bad_request"}` | not tried | not tried |

So `badge_valid` is false when the card cannot be fetched. A card served with HTTP 200 but a different hash was **not observed**.

## 2. Indexer: VERIFIED

Script: `02-indexer.mjs`, `08-edges.mjs`. Base: `https://agent-registry-indexer.concordium.com`.

`GET /` lists the routes:

```text
concordium-agent-registry-indexer v0.1.0 — Concordium Agent Registry indexer

GET /healthz                 — liveness
GET /status                  — per-network sync state
GET /agents?...              — list/filter agents
GET /agents/:id              — one agent + metadata
GET /agents/:id/history      — event log for one token
GET /events/recent?...       — recent registrations / transfers / etc.
GET /cis8/keys?...           — CIS-8 key registrations
```

`/health` is 404. Use `/healthz`. `/status` reports per network sync state: `default_network: "devnet"`, testnet `lag_blocks: 0`, `agents: 1584`.

**Network selection:** `?network=testnet`. An unknown value gives `400 {"error":"bad_request"}`.

**Search:** `GET /agents/search?network=testnet&q=<term>` works although `/` does not list it.

```json
{"network":"testnet","count":2,"total":2,"agents":[
 {"network":"testnet","token_id":1482,
  "owner_account":"3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
  "agent_uri":"https://concordium-agent-commerce.vercel.app/cards/seller-agent-card.json",
  "metadata_hash_hex":"aff3dee1fa154884ab195fb2e149dc0dadb265f7c3a6a6e6f21b4d3afce5cb14",
  "agent_wallet":"3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
  "status":"Active","registered_at":"2026-11-24T17:30:51.593+00:00","last_event_block":51243364}, "..."]}
```

- GitHub Pages check: `q=rgraulus.github.io` returned token 287 with that host.
- **No badge or token address is returned**, only `token_id`. Derive it with MCP `token_address`, or locally with `tokenAddressToBase58({ contract: <12802,0>, id: <token_id as 8 bytes little endian, hex> })`. Local and MCP results matched for tokens 0, 1, 2 and 1482.
- Matching is a case insensitive substring of the URI (and token ID text). `q=ice.co.uk` matches `tippingservice.co.uk`. Filter hostnames yourself.
- **Revoked agents are included.** Check `status`.
- `agent_uri` can be `null` or arbitrary text (one is an HTML `<script>` tag). Treat it as untrusted.
- `q=%` matched agents whose URI has no `%`, so it appears to act as a wildcard. Whether `_` does too was not isolated.

**Pagination**

| Route | `limit` | `offset` | `total` |
|---|---|---|---|
| `/agents/search?q=` | honoured | **ignored** | equals `count`, not the full match count |
| `/agents?q=` | honoured, capped at 500 | honoured | full match count |

Without `limit`, search for `github.io` returned all 26 matches. `/agents` also accepts `owner` and `status`. `/agents?q=` is not documented. `/agents/{id}` returns `{ network, agent, metadata }` or 404. `/agents/{id}/history` returns `{ network, count, events: [{ block_height, tx_hash, event_name, payload, timestamp }] }`.

## 3. MCP JSON-RPC: VERIFIED

Script: `03-mcp.mjs`. Endpoint: `POST https://agent-registry-mcp.concordium.com/mcp`, plain JSON responses, no session header needed. `initialize` reports protocol `2024-11-05`.

`tools/list` returned 41 tools, saved to `docs/concordium/mcp-tools.json`.

**Selecting testnet:** pass `"network": "testnet"` in each tool's `arguments`. Schema default is `mainnet`, and `contract_info {}` did answer for mainnet. Results are a JSON string in `result.content[0].text`. A missing agent returns the string `"null"` with `isError: false`.

### contract_info (testnet)

```json
{
  "network": "testnet",
  "network_name": "Concordium TestNet",
  "cis8004_contract": {
    "index": 12802,
    "subindex": 0
  },
  "cis8004_module_ref": "0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb",
  "cis8004_admin": "3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8",
  "cis8_contract": {
    "index": 12801,
    "subindex": 0
  },
  "cis8_module_ref": "3236c12fade1b559935906df2e0e43a372234eac5d40599d6e6cb12cdd6b9afd",
  "supported_standards": [
    "CIS-0",
    "CIS-2",
    "CIS-8004"
  ],
  "explorer_base": "https://testnet.ccdscan.io"
}
```

### build_agent_card

Input requires `network`, `name`, `description`, `agent_uri`, `owner_account`. Optional: `skills[{id,name,description,tags}]`, `provider{organization,url}`, `services` (string map, surfaced under `concordium.services`), `documentation_url`, `token_id`, `agent_wallet`, `version`, `external_reference`. No input for x402 support.

Output: `{ network, agent_card_json, metadata_hash_hex, token_address, agent_uri, owner_account, notes }`. `agent_card_json` is a string, and `metadata_hash_hex` equals its SHA-256 (checked). Dummy output, card string parsed for readability:

```json
{
  "network": "testnet",
  "agent_card_json": {
    "name": "Spike Dummy Agent",
    "description": "Dummy card for a shape check.",
    "url": "https://example.com/.well-known/agent-card.json",
    "version": "1.0.0",
    "defaultInputModes": [
      "text/markdown",
      "application/json"
    ],
    "defaultOutputModes": [
      "text/markdown",
      "application/json"
    ],
    "authentication": {
      "schemes": []
    },
    "skills": [],
    "capabilities": {
      "streaming": false,
      "pushNotifications": false,
      "extensions": [
        {
          "uri": "https://docs.concordium.com/a2a-extensions/concordium-badge/v1",
          "description": "Verified by Concordium badge — on-chain agent identity in a CIS-8004 registry",
          "required": false,
          "params": {
            "tokenAddress": null,
            "owner": {
              "account": "ccd:4221332d34e1694168c2a0c0b3fd0f27:3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M"
            },
            "agentWallet": "ccd:4221332d34e1694168c2a0c0b3fd0f27:3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
            "contracts": {
              "cis8004": "ccd:4221332d34e1694168c2a0c0b3fd0f27:12802.0",
              "cis8": "ccd:4221332d34e1694168c2a0c0b3fd0f27:12801.0"
            },
            "verify": "Resolve tokenAddress via CIS-8004 agent_of; confirm owner + status=Active + card SHA-256 == metadata_hash.",
            "verification": {
              "service": "Concordium Agent Registry",
              "verifyUrl": "https://agent-registry-mcp.concordium.com/v1/badge-check/3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
              "mcp": "https://agent-registry-mcp.concordium.com/mcp",
              "docs": "https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html"
            }
          }
        }
      ]
    }
  },
  "metadata_hash_hex": "ef72f2116b553c6e00acf9e965aeede2bf30bc1721107279cc2db2769788565e",
  "token_address": null,
  "agent_uri": "https://example.com/.well-known/agent-card.json",
  "owner_account": "3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M",
  "notes": [
    "Pre-mint card: tokenAddress + tokenId left null. After the register TX finalizes, call build_agent_card again with the now-known token_id, re-host the card, and pin the new hash via build_set_agent_uri."
  ]
}
```

Before minting, `tokenAddress` is `null` and `verifyUrl` points at the owner account. Addresses use `ccd:<32 hex>`. The account form of `check-badge` shows the 64 hex genesis hash in its `expected` block, so accept both.

### build_register

Required: `network`, `sender`. Optional: `agent_uri`, `metadata_hash_hex`, `initial_metadata`, `external_reference`. **Shape (dummy data):**

```json
{
  "network": "testnet",
  "contract_address": {
    "index": 12802,
    "subindex": 0
  },
  "receive_name": "CIS-8004.register",
  "parameter_json": {
    "agent_uri": {
      "Some": [
        "https://example.com/.well-known/agent-card.json"
      ]
    },
    "metadata_hash": {
      "Some": [
        "[32 bytes]"
      ]
    },
    "external_reference": {
      "None": []
    },
    "initial_metadata": []
  },
  "parameter_hex": "012f00000068747470733a2f2f6578616d706c652e636f6d2f2e77656c6c2d6b6e6f776e2f6167656e742d636172642e6a736f6e0100000000000000000000000000000000000000000000000000000000000000000000000000",
  "suggested_energy": 30000,
  "sender": "3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M"
}
```

`build_set_agent_uri` has the same shape (`receive_name: "CIS-8004.setAgentURI"`). Its `token_id` input is the decimal token number: on 7 December 2026 the little endian hex form was refused with ``config error: `token_id` not a u64``.

## 4. `@x402/concordium`: VERIFIED

Installed in the spike folder only: `@x402/concordium@2.24.0` with `@x402/core@2.24.0` and `@concordium/web-sdk@12.1.0`. Latest published is 2.32.0 (needs `@x402/core ~2.32.0`). Script: `06-x402.mjs`.

### 4.1 Exports

| Role | Import | Constructor |
|---|---|---|
| Client | `@x402/concordium/exact/client` `ExactConcordiumScheme` | `(signer: { accountAddress: AccountAddress.Type, signer: AccountSigner }, config?: { grpcUrl?: string, useTls?: boolean })` |
| Server | `@x402/concordium/exact/server` `ExactConcordiumScheme` | `()`, plus `registerMoneyParser(fn)` |
| Facilitator | `@x402/concordium/exact/facilitator` `ExactConcordiumScheme` | `({ signer, requireFinalization = true, finalizationTimeoutMs = 60000, maxExpiryOffsetSeconds = 600 })` |

All three classes share one name, so alias them. Facilitator signer: `toConcordiumFacilitatorSigner(sponsorAddress, privateKeyHex | AccountSigner, { host, port, useTls, network })`.

Root exports: `CCD_ASSET_IDENTIFIER`, `CCD_DECIMALS`, `CONCORDIUM_ADDRESS_REGEX`, `CONCORDIUM_MAINNET_CAIP2`, `CONCORDIUM_MAINNET_EXPLORER`, `CONCORDIUM_MAINNET_GRPC`, `CONCORDIUM_NETWORK_TO_EXPLORER`, `CONCORDIUM_NETWORK_TO_GRPC`, `CONCORDIUM_TESTNET_CAIP2`, `CONCORDIUM_TESTNET_EXPLORER`, `CONCORDIUM_TESTNET_GRPC`, `CONCORDIUM_WILDCARD_CAIP2`, `DEFAULT_ASSETS`, `DEFAULT_FINALIZATION_TIMEOUT_MS`, `DEFAULT_GRPC_PORT`, `ExactConcordiumScheme`, `MAX_EXPIRY_OFFSET_SECONDS`, `USDR_TOKEN_ID`, `findDefaultAsset`, `getConcordiumGrpcUrl`, `getDefaultAsset`, `getExplorerAccountUrl`, `getExplorerTxUrl`, `parseGrpcUrl`, `toConcordiumFacilitatorSigner`.

### 4.2 Defaults

Testnet ID `ccd:4221332d34e1694168c2a0c0b3fd0f27`, gRPC `grpc.testnet.concordium.com:20000`, wildcard `ccd:*`. A dollar string price such as `"$0.05"` resolves to `50000` of asset `USDR`.

### 4.3 feePayer

The facilitator takes it from its signer. `/supported` advertises it (observed in process):

```json
{"kinds":[{"x402Version":2,"scheme":"exact","network":"ccd:4221332d34e1694168c2a0c0b3fd0f27",
  "extra":{"feePayer":"36bpBdY5PPqSMTBSSsbey6Xb9GpabrU86XtpyE5y8n8p8NzW8Z"}}],
 "extensions":[],"signers":{"ccd:*":["36bpBdY5PPqSMTBSSsbey6Xb9GpabrU86XtpyE5y8n8p8NzW8Z"]}}
```

The server scheme copies it into `requirements.extra.feePayer`.

### 4.4 Spec summary

Source: `specs/schemes/exact/scheme_exact_concordium.md` in `x402-foundation/x402` (main).

- Requirements: `scheme`, `network`, `amount` (atomic units, top level), `asset` (`"CCD"` or a PLT symbol), `payTo`, `maxTimeoutSeconds`, `extra.feePayer`.
- Payload: `{ signedTransaction }`, a version 1 sponsored transaction. `header` has `sender`, `nonce`, `expiry`, `numSignatures`, `sponsor`. `signatures.sender` is filled, `signatures.sponsor` is `{}`.
- Facilitator rules: version 1; valid sender; sponsor equals `feePayer`; recipient equals `payTo`; amount exactly equal; asset and transaction type match; expiry in the future and within `maxTimeoutSeconds`; sender signature verified against chain keys; exactly one transfer, with the sponsor not a party. Plus nonce and balance preflight.
- Difference seen: the spec names the field `sponsor.address`; the 2.24.0 client sends `sponsor.account`. The package types accept both.

### 4.5 Plugs into `x402ResourceServer`: yes

`new x402ResourceServer([algorandStub, concordiumLocal]).register(AVM, new ExactAvmScheme()).register(CCD, new ConcordiumServerScheme())` initialised and built requirements for both. `findMatchingRequirements` picked the Concordium entry for a Concordium payload. The Concordium facilitator was real and in process. **The Algorand facilitator was a stub.**

```json
{"x402Version":2,"error":"Payment required",
 "resource":{"url":"https://example.com/paid","description":"spike"},
 "accepts":[
  {"scheme":"exact","network":"algorand:SGO1...","amount":"50000","asset":"10458941","payTo":"STUBADDRESS","maxTimeoutSeconds":300,"extra":{"feePayer":"STUB"}},
  {"scheme":"exact","network":"ccd:4221332d34e1694168c2a0c0b3fd0f27","amount":"1000000","asset":"CCD",
   "payTo":"3ofDMxgCe2jRH3jcxJ3ZAzWLJqJck6WoXgUcZqcx8Tj5QU2epf","maxTimeoutSeconds":300,
   "extra":{"tag":"spike","feePayer":"36bpBdY5PPqSMTBSSsbey6Xb9GpabrU86XtpyE5y8n8p8NzW8Z"}}]}
```

### 4.6 Client spend controls

`@x402/core` 2.24 rejects CCD by default: `All payment requirements were rejected by spendControls: only default assets or entries in spendControls.allowedAssets are allowed.` A client must add CCD to `spendControls.allowedAssets` (not tried) or set `spendControls: false` (worked).

### 4.7 Verification

The client built a payload from live chain state (real nonce, expiry 295 s ahead with `maxTimeoutSeconds: 300`). The facilitator rejected the throwaway signature: `{"isValid":false,"invalidReason":"invalid_sender_signature"}`.

### 4.8 Testnet stablecoin PLTs: found

`getTokenList` returned 31 tokens. Relevant: **`USDR` (6 decimals, supply 102001304)** and **`EURR` (6 decimals, supply 102111420)**. Others include `EURQ`, `USDT`, `tUSDC`, `tUSDT`, `t-USD`, `eUSD`, all 6 decimals. Symbol alone does not prove who issues a token. Per the package README there is **no public faucet for these**; test balances come from the issuer.

### 4.9 Not exercised

A successful `verify` and any `settle`. They need a funded sender and sponsor. The settlement fee is therefore unmeasured. PRD-04's own acceptance run covers this.

**Update, 7 December 2026:** both were exercised live in PRD-04. A sponsored CCD settlement cost the sponsor about 6.65 CCD. The SDK's `getAccountTransactionHash` does not match the node for sponsored transactions. See `EVIDENCE.md`.

## 5. `@concordium/web-sdk`: VERIFIED

Current version **12.1.0** (major 12). Script: `05-websdk.mjs`, `09-cjs.cjs`, `10-cost.mjs`.

| Question | Status |
|---|---|
| Build and sign Register Data with an account key | VERIFIED locally |
| Send it and wait for finalization | **VERIFIED** live, 2 December 2026 (see 5.1) |
| Maximum data size | VERIFIED: 256 bytes |
| Read a finalized transaction back by hash | VERIFIED live |
| Key file format and loading | **VERIFIED** with a real wallet export (see 5.5) |

### 5.1 Build, sign, send

```js
import { AccountAddress, DataBlob, TransactionExpiry, parseWallet, buildAccountSigner } from '@concordium/web-sdk';
import { Transaction } from '@concordium/web-sdk/transactions';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl());
const wallet = parseWallet(fileContents);
const sender = AccountAddress.fromBase58(wallet.value.address);
const { nonce } = await client.getNextAccountNonce(sender);
const tx = Transaction.registerData({ data: new DataBlob(bytes) })
  .addMetadata({ sender, nonce, expiry: TransactionExpiry.futureMinutes(5) })
  .build();
const signed = await Transaction.signAndFinalize(tx, buildAccountSigner(wallet));
// Run up to here. The next two calls exist in the typings; sendTransaction was never run.
const hash = await client.sendTransaction(signed);
const outcome = await client.waitForTransactionFinalization(hash, 60_000);
```

Notes: signing mutates the built transaction, so signing the same object twice throws `Duplicate signature found`. `Transaction.toJSON` failed on a finalized object; call it on the signable one.

**Live run, 2 December 2026** (through `ConcordiumSdkLoader`, with the same code the anchor job uses). Account `4eVSLCH7iXThVzzLnquGukWM8dizcHkKRAR3NgJN1BgFCwtHLs`, balance before 20,000 CCD (20000000000 microCCD), testnet genesis hash confirmed.

| Item | Value |
|---|---|
| Data (87 bytes, UTF-8) | `validex:v1:facts-item5:d4968120718b7578ca2bbb210a645a1f33bf22677bbcea878ab3b577f9d8daa5` |
| Transaction | `b5d07b0ada297f87cbe6b059fb021882a8132273e7a0224ef08851a56b1a2de5` |
| Explorer | https://ccdexplorer.io/testnet/transaction/b5d07b0ada297f87cbe6b059fb021882a8132273e7a0224ef08851a56b1a2de5 |
| Block | `2052e53ac2ac3b33cd58cf4a3d77711b489547f3d40d0c26ff3cb9048b7d449c`, finalized `2026-12-02T10:55:06.605Z` |
| Fee | **4.568493 CCD** (4568493 microCCD, 550 energy). The balance fell by exactly that amount |
| Read back | `getBlockItemStatus` gave `finalized`, `registerData`, sender equal to the account, data equal to what was sent |
| Explorer rendering | The ccdexplorer page shows the transaction type "data registered", the cost and 550 NRG, and the data as the **raw hex string** (`76616c696465783a76313a...`), **not readable text**. The page was fetched as HTML, not opened in a browser, and CCDScan was not checked |

### 5.2 Size limit

`new DataBlob(256 bytes)` works. 257 throws `A data blob's size cannot exceed 256 bytes`. This is the SDK's check; an oversized transaction was not submitted.

### 5.3 Fee

32 bytes of data: 495 energy. Chain parameters give `euroPerEnergy` 1/50000 and about 444 CCD per euro, so about **4.4 CCD**. A real finalized Register Data transaction (564 energy) cost 5.053856 CCD. Our own 87 byte transaction (550 energy) cost 4.568493 CCD, so budget about 4.6 CCD per anchor.

### 5.4 Read back by hash

Transaction `a9f2a1df942ca977515b4142379d233b7d4da007a81715dfa6b28ce647035f93` (someone else's, found through the CCDScan testnet GraphQL API):

```js
const st = await client.getBlockItemStatus(TransactionHash.fromHexString(hash));
// st.status === 'finalized'
// st.outcome.summary.transactionType === 'registerData'
// st.outcome.summary.dataRegistered.data  -> hex STRING of the raw bytes, no length prefix
// st.outcome.summary.sender, st.outcome.summary.cost (microCCD)
const block = await client.getBlockInfo(st.outcome.blockHash); // block.blockSlotTime
```

```json
{"status":"finalized","blockHash":"5eff995c7458b7f071fd5afa34a80d8f57841140cb30838aab607ac1f6035890",
 "type":"accountTransaction","transactionType":"registerData","cost":"5053856","energyCost":"564",
 "dataRegistered":{"tag":"DataRegistered","data":"a56269646a79625f6172745f3436386176016174..."},
 "blockSlotTime":"2026-11-30T13:48:54.228Z","blockHeight":"51493937"}
```

An unknown hash throws gRPC `NOT_FOUND`. That sample's data starts with a CBOR map. ccdexplorer shows our plain UTF-8 bytes as hex, not text (see 5.1).

### 5.5 Key files

A real export from the Concordium Wallet browser extension was loaded on 2 December 2026. It is a JSON file named `<address>.export` with top level keys `type` (`concordium-browser-wallet-account`), `v` (0), `environment` (`testnet`) and `value`. `parseWallet(text)` accepted it, `wallet.value.address` equalled the file name, and `buildAccountSigner(wallet)` signed the transaction in 5.1. The synthetic shape described below was therefore right. Contents were never printed.

`parseWallet(string)` expects `{ type, v, environment, value: { address, credentials, accountKeys: { keys: { "0": { keys: { "0": { signKey, verifyKey } }, threshold } }, threshold } } }`.

### 5.6 gRPC limits

Streaming blocks to search for a transaction hit `HTTP status code 429` on the public node. Do not scan; store hashes.

### 5.7 CommonJS compatibility

| Check | Result |
|---|---|
| Package type | `"type": "module"`, ESM only |
| `require()` on Node 22.23.2 | works (`require(esm)`) |
| `require()` with `--no-experimental-require-module` | `ERR_REQUIRE_ESM` for the SDK, `@x402/concordium` root and facilitator |
| TypeScript 5.9.3, `module: node16`, static import in a CommonJS file | **TS1479** |

The API needs a dynamic `import()` (as it already does for `@paralleldrive/cuid2`) with `resolution-mode` type imports, or another approach. How that behaves under the current Jest setup is **unverified**.

## 6. Browser wallet: FAILED (partly)

`@concordium/browser-wallet-api-helpers@3.3.0` (peer `@concordium/web-sdk ^12.0.2`). Script: `07-wallet.mjs`.

| Question | Status |
|---|---|
| Connect and send API | VERIFIED from package types and source |
| Can builder output be passed to the wallet | VERIFIED offline: yes, via `parameter_json` plus the on-chain schema |
| A real wallet connects, signs and submits it | **FAILED: not run** (needs the extension and an account) |
| Public example | none found (limited search) |

```ts
const wallet = await detectConcordiumProvider();          // waits for window.concordium
const accounts = await wallet.requestAccounts();
const chain = await wallet.getSelectedChain();            // compare to the testnet genesis hash
const txHash = await wallet.sendTransaction(
  accounts[0],
  AccountTransactionType.Update,
  {
    amount: CcdAmount.zero(),
    address: ContractAddress.create(12802, 0),
    receiveName: ReceiveName.fromString(built.receive_name),
    maxContractExecutionEnergy: Energy.create(built.suggested_energy),
  },
  built.parameter_json,   // JSON, not parameter_hex
  schemaBase64,           // module schema
);
```

`sendTransaction` takes no raw parameter bytes. The module has an embedded schema (11501 bytes) available from `client.getEmbeddedSchema(moduleRef)`. Serialising `parameter_json` with it using `serializeUpdateContractParameters` gave **exactly `parameter_hex`** for both `register` and `setAgentURI`. The payload field names above come from the SDK types and were not run against a wallet.

For server-side signing (PRD-01), `parameter_hex` is the raw parameter bytes for an update transaction. Submitting it was not tested.

## 7. Accounts needed: VERIFIED (documented, nothing created)

| Account | Used by | Needs a key file | Rough funding |
|---|---|---|---|
| Validex agent owner | PRD-01 | yes | two contract updates; faucet amount is ample |
| Anchor signer | PRD-03 | yes (`CONCORDIUM_ANCHOR_KEY_PATH`) | about 4.4 CCD per report; 20,000 CCD is about 4,500 |
| Facilitator sponsor | PRD-04 | yes | per settlement fee unmeasured; PRD estimates 5 CCD |
| payTo (revenue) | PRD-04 | PRD asks for one; receiving needs only the address | none |
| Test payer | PRD-04 `pay.mjs` (not listed in the PRD) | yes | price per call |
| Founder test account | PRD-05 | no, stays in the wallet | two contract updates |

Steps (from Concordium's guides):

1. Install the **Concordium Wallet** browser extension, create a wallet and select **testnet**. Back up the seed phrase outside the repo.
2. Request a **testnet identity**, then create one account per row above. (Identity flow not exercised here.)
3. **Fund each new account from the faucet first**: select it, open **Activity**, click **Request CCD**. It gives **20,000 CCD, once per account, and only if the account has no incoming transactions**.
4. Export keys: **Accounts**, then **Export** next to Private key, enter the passcode, **Export** to file.
5. Store files outside the repo and set their paths in env variables. Never commit or paste their contents.

Sources: `docs.concordium.com/en/mainnet/tutorials/plt/request-ccd.html` and `.../technical-reference/wallets/guides/export-account-private-key.html`.

## Corrections to REFERENCE.md

| REFERENCE.md says | Observed |
|---|---|
| Indexer `/health` | `/healthz` (and `/status`) |
| Indexer network selection unknown | `?network=`, default `devnet` |
| `/events/registrations`, `/events/transfers` | `/` lists `/events/recent` instead (not probed) |
| Builders return `{ hex, schema_json }` | `parameter_hex`, `parameter_json`, no schema |
| Network resolved from the badge | True, and it overrides a conflicting `network` |
| Client payload field `sponsor.address` | 2.24.0 sends `sponsor.account` |
