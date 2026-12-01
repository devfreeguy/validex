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

**Live acceptance has not been run.** No funded anchor signer key file was available, so no Register Data transaction has been sent from a Validex account and FACTS.md item 5 is still FAILED. There are no anchor links to record, and whether the explorer shows the data as readable text is unknown.

Run on **1 December 2026**: the compiled API against a throwaway local Postgres (all migrations applied) and Redis, with the real SDK and the public testnet node. `sendTransaction` was replaced, so **nothing was broadcast**. It returned the hash of someone else's finalized Register Data transaction (FACTS.md 5.4), and the key file held a random key.

| Check | Result |
|---|---|
| `trust` analysis of `example.com`, anchoring enabled | `meta.anchor` pending, then finalized by the BullMQ worker |
| SDK load, testnet genesis check, build and sign | passed |
| Wait for finalization and read back | passed against the borrowed transaction |
| `/verify` | `matches: false`, as expected for an unrelated transaction |
| Report hash before and after Postgres storage | equal |
| Anchoring disabled | no `meta.anchor`; `/verify` returned `matches: null`, `not_anchored` |

A `matches: true` result has only been produced in tests with a mocked chain.
