# PRD-04: x402 on Concordium

## Amendments (7 December 2026, built and checked against `@x402/concordium` 2.24.0)

Where these differ from the text below, these apply.

1. **Pricing** is the USD price of each tier converted at a configured rate (`CONCORDIUM_CCD_PER_USD`, default 100), not a second fixed table. Amount in microCCD = price in atomic USDC x rate, rounded up. At the default: security 5, trust 5, web 6, engineering 8, ai 15, compare 15, quick 20, full 35 CCD.
2. **The API uses its own `x402ResourceServer` for Concordium**, so the Algorand server is untouched and an unreachable Concordium facilitator only removes the Concordium offer.
3. **`ConcordiumSdkLoader` is not needed for payments.** The API imports only `@x402/concordium/exact/server`, whose CommonJS build does not load the SDK. The facilitator is an ES module.
4. **Facilitator guards** are network, asset, payTo and expiry. The facilitator cannot know a resource's price; the API builds the requirements, rejects a payment that does not match them exactly, and the scheme checks the signed amount against them.
5. **Replay:** the package only compares the account nonce, so two copies sent together would both pass. The facilitator holds one settlement per sender and nonce at a time, refuses a transaction hash the node already knows, and never sends a transaction twice.
6. **Deployment** is the testnet compose project (`deploy/testnet/`), not `deploy/`, which is production. Only the sponsor key is needed on the server to run.
7. Concordium payments are ignored when `NETWORK=mainnet`. The registered agent card is unchanged, because the chain holds its hash.
8. **Transaction hash:** `Transaction.getAccountTransactionHash` in web-sdk 12.1.0 does not give the node's hash for a sponsored transaction. Use the hash `sendTransaction` returns. The node's hash covers the whole block item, type byte included.
9. **Cost:** a settlement cost the sponsor about 6.65 CCD, not 5.

## Goal

Every paid endpoint accepts payment on either Algorand (unchanged) or Concordium testnet, using x402's exact scheme and the official `@x402/concordium` package. Fees are sponsored, so payers never need extra CCD for gas.

## Why it matters

It covers the hackathon's "x402 payments between agents, with sponsored fees" component, and makes Validex payable by any agent on Concordium.

## Prerequisites (human)

- A testnet **sponsor** account for the facilitator, funded with test CCD (about 5 CCD per settlement, so fund at least 200).
- A testnet **payTo** account for Validex revenue. It must be different from the sponsor account.
- A funded testnet **test payer** account, used by `pay.mjs`, with enough CCD to cover the prices.
- Key files for the sponsor, payTo and test payer accounts, all outside the repo.

## Part A: facilitator service

1. New app `apps/facilitator`: a minimal Node service using the facilitator role from `@x402/concordium`. Exposes `/supported`, `/verify` and `/settle` as the x402 spec requires, plus `/health`.
2. Uses its own sponsor account (key file path in env). `/supported` advertises it as `extra.feePayer`.
3. Guards: reject a payment if the amount isn't the expected amount for the resource, the asset isn't the configured asset, or `payTo` isn't the Validex payTo account.
4. Logs one line per settlement with the tx hash.
5. Deployed in the `deploy/` Docker Compose next to the API, on the internal network only. The API reaches it by internal hostname. It is not exposed publicly.

## Part B: API, two networks

1. **Config.** Extend `ConcordiumConfigService` with: network ID (`ccd:4221332d34e1694168c2a0c0b3fd0f27`), payTo account, asset, facilitator URL, `CONCORDIUM_PAYMENTS_ENABLED`. Add to Joi and both `.env.example` files.
2. **Registration.** `X402Service` registers both schemes, each with its own facilitator client.
3. **Requirements.** `buildPaymentRequirements(tier)` returns an array: the Algorand entry (unchanged) and, when enabled, a Concordium entry.
4. **Routing.** The preHandler picks the requirement that matches the incoming payment payload's network before verify and settle.
5. **Pricing.** Price in CCD (asset `"CCD"`, amounts in microCCD) with a fixed per-tier table in `x402/x402.constants.ts`. Place the amount field as recorded in FACTS.md. Testnet stablecoin PLTs exist but have no public faucet, so they are not used.
6. **Discovery.** The Bazaar extension, `/.well-known/x402` and `/v1/health` list both networks. Remove the hardcoded `'algorand'` strings flagged in the codebase rundown.

## Part C: client script

`scripts/concordium/pay.mjs`: pays one endpoint on Concordium testnet using the client role of `@x402/concordium`, prints the report summary and the explorer link for the settlement.

## Suggested implementation

- Pin `@x402/concordium` to `2.24.x` (`~2.24.0`), to match `@x402/core` 2.24. The latest release needs a newer core.
- `@concordium/web-sdk` is ESM only. In the API, all SDK use goes through `ConcordiumSdkLoader` (`providers/concordium/`), which wraps a cached dynamic `import()`. Extend it for the parts of `@x402/concordium` that pull the SDK in. Tests mock the loader; Jest cannot run the dynamic import. `apps/facilitator` is a separate app and cannot inject the API's loader, so it is written as an ES module or has its own equivalent.
- Do Part A first and test it on its own with the client script against a tiny local test server, before touching the API. This isolates facilitator problems from API problems.
- Follow the file list from the codebase rundown for "adding a second chain": `x402.service.ts`, `main.ts`, the config files, `env.validation.ts`, `x402.constants.ts`, the well-known controllers and constants, the health controller.
- Keep Algorand as the first entry in the requirements array, so existing Algorand clients that take the first option keep working.
- Note the earlier lesson: `@x402/core` 2.24 accepts an array of facilitator clients and exposes `findMatchingRequirements`. Check whether that does the routing in step 4 before writing your own.
- The web app's x402 client (`apps/web/src/lib/x402-client.ts`) stays Algorand-only. Paying in the browser on Concordium is out of scope.

## Tests

- The requirements array contains both networks when enabled, and only Algorand when disabled.
- The preHandler routes an Algorand payload to the Algorand facilitator and a Concordium payload to the Concordium one (mocked facilitators).
- All existing x402 and Bazaar specs still pass.

## Acceptance

- `pay.mjs` settles a real payment for `/v1/validate/trust` on Concordium testnet, the report is returned, and the explorer link shows the sponsored transaction.
- An Algorand testnet payment through the web app still works.
- Links recorded in `docs/concordium/EVIDENCE.md`.

## Commit

`feat(x402): accept concordium payments with a self-hosted facilitator`
