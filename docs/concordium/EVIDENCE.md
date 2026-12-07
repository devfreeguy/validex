# Evidence

Testnet only. Each entry says what was run and what it proves.

## PRD-02: Concordium trust check

Run on **30 November 2026**: the API built from `feat/concordium`, running locally on **Algorand testnet** (`/v1/health` reported `testnet`), paid through the GoPlausible facilitator with the local test wallet. Each call was `POST /v1/validate/trust` with `"refresh": true`.

The configured Redis host no longer resolved, so this run used a temporary local Redis through a `REDIS_URL` override. The database was the configured development Postgres.

### Payments

| Target | HTTP | Amount | Settlement transaction | Round |
|---|---|---|---|---|
| `concordium-agent-commerce.vercel.app` | 201 | 0.05 test USDC | [7XDO7WAK...OP5EJQ](https://lora.algokit.io/testnet/transaction/7XDO7WAKVD6FU3WI2KJBNK75WDS6735NDGBFWIGQTPALKWOP5EJQ) | 69767121 |
| `stripe.com` | 201 | 0.05 test USDC | [WBAXHS3E...ZAWICUQ](https://lora.algokit.io/testnet/transaction/WBAXHS3E4QNVWH5N6JXUJSRWCFBBKZJMCFTNPYRJ3SOCZZAWICUQ) | 69767167 |

Both transfers (asset `10458941`, amount `50000`, the configured receive address) were confirmed through the public testnet indexer. The explorer links were not opened in a browser.

### Results

| Check | `concordium-agent-commerce.vercel.app` | `stripe.com` |
|---|---|---|
| Analysis ID | `val_tgt1goz4gyjmla049rafcopu` | `val_xevfwyzmkee3ndgzkelq6vjd` |
| `concordium_agent` | **success, 10**, confidence 95 | **unavailable**, no score |
| privacy_policy | 0 | 10 |
| terms | 0 | 10 |
| contact_page | 0 | 10 |
| https | 10 | 10 |
| mx | 0 | 10 |
| domain_age | unavailable | 10 |
| Trust score / grade | 43.8 / C | 100 / A+ |
| Report confidence | 86.1 | 96.6 |
| Same results without `concordium_agent` (recomputed) | score 30.8, confidence 84.3 | score 100, confidence 96.6 |
| Response time | 108 s | 10 s |

"Without" was computed by passing the other validator results from the same response through `ScoreEngine` and `ConfidenceEngine`. It was not a second paid run of the old code.

For each analysis, `GET /v1/validate/:analysisId` returned the same data as the paid response (key order differs).

### Evidence returned for the agent

> Concordium testnet agent #1483 (badge JyP9XicC3TrEGEkFeSqtZ) is Active, with its card hosted at https://concordium-agent-commerce.vercel.app/cards/buyer-agent-card.json. The card matches the on-chain hash and its badge is valid.

[Badge check](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9XicC3TrEGEkFeSqtZ?network=testnet): returned 200, `badge_valid: true`, `network: testnet`, `hash_matches_on_chain: true`.

For `stripe.com`: "No Concordium-registered agent is hosted on this domain."

## PRD-03: Report anchoring

Run on **2 December 2026**, locally on Algorand testnet and Concordium testnet. The API was the built `dist/main.js` with `CONCORDIUM_ANCHOR_ENABLED=true`, a throwaway local Postgres (all migrations applied) and a temporary local Redis (the Redis URL in `.env` was not edited). Both containers were stopped afterwards.

### Anchor account

Account `4eVSLCH7iXThVzzLnquGukWM8dizcHkKRAR3NgJN1BgFCwtHLs` (the file name matches the address the SDK resolved from the key file). It received 20,000 CCD from the faucet.

### Payment

| Item | Value |
|---|---|
| Request | `POST /v1/validate/full` for `stripe.com`, `refresh: true`: 402, then 201 with a payment |
| Amount | 0.35 test USDC (asset `10458941`), payer `D5UESDKE...ZXGR2Y5FEA` (the PRD-02 payer, derived from `TEST_WALLET_MNEMONIC` as HD account 0), payTo `XDF3Q2QC...EUSPM4LZWY` |
| Settlement transaction | [TKEZLPFA...RTQ](https://lora.algokit.io/testnet/transaction/TKEZLPFA72XRTAFEHCNNMACGO62IL4MBXL4TU5RJOY7ZHFNNIRTQ), round 69822980, confirmed through the public indexer |
| Payer test USDC | 13.91 before, 13.56 after |

### Anchor

| Item | Value |
|---|---|
| Analysis ID | `val_jx8gjk0hn83r4hgg7y4ife1f` (score 95.9, grade A+) |
| Report hash | `55bad766b92a33c3d0964889e7b76e43cdcacfb3d82339d4904dad7f594d101b` |
| On-chain data | `validex:v1:val_jx8gjk0hn83r4hgg7y4ife1f:55bad766b92a33c3d0964889e7b76e43cdcacfb3d82339d4904dad7f594d101b` |
| Transaction | [5a656615...fda0ea3](https://ccdexplorer.io/testnet/transaction/5a6566156fa9ba0a4f4fb4513d4a2906b4b51916e4af3012396234829fda0ea3) |
| Block | `ec916e53dedce54e34c1680b7744c84859f2c8e6bd585eb6e381acde82c22a8c`, finalized `2026-12-02T11:06:24.605Z` |
| Fee | **4.709701 CCD** (567 energy), paid by the anchor account. Balance 19995.431507 before, 19990.721806 after |
| Status | The POST response had `meta.anchor.status: "pending"`. About half a minute later `GET /v1/validate/:analysisId` showed `finalized` with `txHash` and `explorerUrl` |

### Verify

`GET /v1/validate/val_jx8gjk0hn83r4hgg7y4ife1f/verify` returned `matches: true`, `status: "finalized"`, `sender: 4eVSLCH7iXThVzzLnquGukWM8dizcHkKRAR3NgJN1BgFCwtHLs` (the configured anchor account), the `onChainData` above and `finalizedAt`. That the check fails for another sender is covered by a test with a mocked chain, not by a live run.

### Explorer

The explorer URL returns HTTP 200. The page was fetched as HTML; it was **not opened in a browser** (the browser extension was not connected). It shows the type "data registered", the cost and 567 NRG. **It shows the data as a raw hex string, not readable text**: the page contains `76616c696465783a76313a...` and no `validex:v1:` text. CCDScan was not checked. Anyone reading the anchor by eye must decode the hex or use `/verify`.

### Earlier checks

An earlier run sent nothing to chain (a borrowed transaction stood in for the send). It showed that the report hash survives a Postgres round trip and that, with anchoring disabled, there is no `meta.anchor` and `/verify` returns `matches: null`, `status: "not_anchored"`.

## Testnet deployment

On **7 December 2026**, `https://testnet.validex.space` was deployed from the `staging` branch by `.github/workflows/deploy-testnet.yml`, beside production on the same VM.

| Check | Result |
|---|---|
| `https://testnet.validex.space/v1/health` | 200, `network: testnet` |
| `https://api.validex.space/v1/health` | 200, `network: mainnet` |
| Production container | `validex-api:0dee0fccad44230b3e0015493544f05f60de121b`, not restarted |
| Anchor key in the testnet container | mounted read only; the container (uid 0) can read it and cannot write it; mode 600 on the server |
| Testnet logs | no permission errors |

A report has **not** yet been anchored through this deployment: no paid call was made against it. The anchoring evidence above is from the local run.

## PRD-01: Validex as a verified agent

Run on **7 December 2026** with `scripts/concordium/register-agent.mjs`, on the owner's machine.

| Item | Value |
|---|---|
| Owner account | `4Ynxuc9yQyzowNajsFd6BZnj4LXKBq2jrbQiv38xXUJnSUnzu3` |
| Agent URI | https://testnet.validex.space/.well-known/agent-card.json |
| Token ID | 1948 |
| Badge | `JyP9WqB42dAnexAd7SZxc` |
| Registration (`CIS-8004.register`) | [bff5193e...a4cf46](https://ccdexplorer.io/testnet/transaction/bff5193e13c974fe5d57f11bf1e2c7708260d31edccbc4d4606b859a12a4cf46), fee 26.337201 CCD, card SHA-256 `4df97e4cb609adcb1bb666d048ca5565a435f91128e85e4b73cfe434935afd1b` (card without the badge) |
| Hash update (`CIS-8004.setAgentURI`) | [bdcc87a5...b15e2d](https://ccdexplorer.io/testnet/transaction/bdcc87a56b4d2aa286280488909f14237121c8aa2dbea248147dd395feb15e2d), fee 20.231561 CCD, card SHA-256 `b75f75e73ba96084e03420a8ecec9b181763f1dfd989a23302a78f595e89529c` (card with the badge) |

Both explorer pages returned HTTP 200; they were not opened in a browser.

### Acceptance

- [`check_badge`](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9WqB42dAnexAd7SZxc?network=testnet): `badge_valid: true`, `issues: []`, `status: Active`, every check true.
- `verify_agent_card` for token 1948: `match: true`. The registry fetched the live URL (HTTP 200, 4960 bytes) and its SHA-256 equals the on-chain hash.
- `/.well-known/agent.json`, `/llms.txt` and the footer of the API home page on testnet show the badge check link. Production shows none.

The public gRPC node returned HTTP 502 several times while the script waited or prepared. No transaction was sent twice: the account sent exactly two (its next nonce is 3).

