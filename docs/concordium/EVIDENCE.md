# Evidence

Testnet only. Each entry says what was run and what it proves.

## Start here

| Link | What it proves |
|---|---|
| [Validex badge check](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9WqB42dAnexAd7SZxc?network=testnet) | Validex is an active agent with a valid badge |
| [Validex registration](https://ccdexplorer.io/testnet/transaction/bff5193e13c974fe5d57f11bf1e2c7708260d31edccbc4d4606b859a12a4cf46) and [hash update](https://ccdexplorer.io/testnet/transaction/bdcc87a56b4d2aa286280488909f14237121c8aa2dbea248147dd395feb15e2d) | Validex registered itself and pinned its badged card |
| [Founder registration](https://ccdexplorer.io/testnet/transaction/9090172cf5499c0931c9a85dd5c510a082b43e3805899f256213dee7a9e35f39) and [hash update](https://ccdexplorer.io/testnet/transaction/1c6e91f0cffb3254f4d760059f5a3d49acc0bdc84e3d24021cf61a513596ed44) | A founder registered through the page, signing in a browser wallet |
| [Founder badge check](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9XWaPZZ8CXSiiufo8S?network=testnet) | That agent's badge is valid |
| [CCD payment](https://ccdexplorer.io/testnet/transaction/b86bdb0afa98aab285e8ba2999a4908ddc78619aca2057ee21d996a10d9987a7) | An x402 payment in CCD with the fee paid by the sponsor |
| [Report anchor](https://ccdexplorer.io/testnet/transaction/8d91d9dc868f687353e51503159187ad161e703122e2b5a9147ed4640bfea7c0) | The paid report's hash is on chain (shown as hex) |
| [Algorand payment from the web app](https://lora.algokit.io/testnet/transaction/FPPJTR7TQLWU5DUHOKJCG5P4FALCLDZCZJJFQ3N3RF7O7QX4USCA) | The existing Algorand payment still works |

## Final check

Run on **7 December 2026** against the deployed testnet services.

| Check | Result |
|---|---|
| Paid `full` call in CCD for the founder's domain | HTTP 201, report `val_c7bh4nzutsifkvlodtgi84eb`, `concordium_agent` 10. [payment](https://ccdexplorer.io/testnet/transaction/4721a949f2113f45f038e5b16590b1185cec4710aac0f3431dcb38af5aca1ae2), [anchor](https://ccdexplorer.io/testnet/transaction/924f443ca58f339097fb7d0a55c751587176dd59d34c774e2feb3701e59d4941), `/verify` matches |
| Paid `trust` call for `stripe.com` | HTTP 201, score 100. [payment](https://ccdexplorer.io/testnet/transaction/7037871ca94f0930156cb7cba56a7415ff25ccc7051d76718c669d734c3a6064), [anchor](https://ccdexplorer.io/testnet/transaction/25cb9abfaeee493ca2a9fb658b9853c384cbbced363e8036b5ce2acbd3d67ccb) |
| Replay, wrong amount, wrong payTo | all refused with 402, balances unchanged |
| Both badges | `badge_valid: true`, no issues, card matches |
| Paywall with an encoded path or a query string | 402 |
| Links and transactions in this file | each page answered 200, and each transaction was read back from its chain. Pages were not all opened in a browser |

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


## PRD-04: x402 payments on Concordium

Run on **7 December 2026** against `https://testnet.validex.space` with `scripts/concordium/pay.mjs`.

### Accounts

| Role | Address | Balance before PRD-04 | After |
|---|---|---|---|
| Sponsor (pays settlement fees) | `38bEAr1pVJKgekDtkHiMSfzRSEfY6c7WPdZNSsvWeajPPoETTE` | 20,000 CCD | 19,986.689686 CCD |
| payTo (revenue) | `3cHh9kain97a1MHQE7PAbxy53okgi8aSsqubgWwNSTkACFYKL9` | 20,000 CCD | 20,010 CCD |
| Test payer | `4gft8UAY1EC9f1BgGje4ewJ9JozURyCB1zXCDS2xjMr6vJyhK3` | 20,000 CCD | 19,990 CCD |

The balances include the failed first attempt described below.

### Paid call (`POST /v1/validate/trust`, `stripe.com`)

| Item | Value |
|---|---|
| Result | HTTP 201, report `val_ske9td83siyeom2teyhw3tc6`, score 100, grade A+ |
| Price | 5 CCD (0.05 USD at 100 CCD per USD) |
| Payment | [b86bdb0a...9987a7](https://ccdexplorer.io/testnet/transaction/b86bdb0afa98aab285e8ba2999a4908ddc78619aca2057ee21d996a10d9987a7): finalized transfer of exactly 5 CCD from the payer to payTo |
| Sponsor fee | 6.653535 CCD, charged to the sponsor in the same transaction (link above). The sender was charged 0 fee |
| Anchor | [8d91d9dc...bfea7c0](https://ccdexplorer.io/testnet/transaction/8d91d9dc868f687353e51503159187ad161e703122e2b5a9147ed4640bfea7c0), sent by the anchor account `4eVSLCH7iXThVzzLnquGukWM8dizcHkKRAR3NgJN1BgFCwtHLs` |
| `/verify` | `matches: true`, `status: finalized`, that anchor account as `sender`, report hash `4d469c2b5426544dd5606ca9646b3a3479e8ad4cf679fea820034d855bd36559` |

This is the first report anchored from the server. Both explorer pages returned HTTP 200; they were not opened in a browser.

### Refusals (nothing settled, all three balances unchanged)

| Case | Response |
|---|---|
| Signed amount one microCCD short | 402 `amount_mismatch: required 5000000, got 4999999` |
| Signed to another account | 402 `recipient_mismatch` |
| The paid transaction sent again | 402 `preflight_nonce_mismatch` |

Two copies arriving together are refused by the facilitator's lock. That is covered by a unit test, not by a live run.

### The failed first attempt

The first real payment settled on chain (5 CCD to payTo, fee 6.656779 CCD from the sponsor) but the call answered 402 `Settlement failed`, so no report was produced for it. The SDK's hash of a sponsored transaction omits the block item type byte, so the facilitator waited for a hash the node did not know. The facilitator now uses the hash the node returns. The second attempt logged no difference between that and the locally computed block item hash. The first transaction's hash was not recovered.

### Deployment

Testnet ran image `testnet-6182cd9bc535e5c3ed969fd21fc238c274f1fda9` for the passing run, with no key read errors. The facilitator has no published port and shares a private network with the testnet API only. Production stayed on `validex-api:0dee0fccad44230b3e0015493544f05f60de121b`, not restarted, and its 402 offers Algorand only. The Algorand offer on testnet is unchanged; no new Algorand payment was made.

### Server key cleanup

On **7 December 2026** the unused `payto.export` and `payer.export` were shredded on the server. Only `sponsor.export` and `anchor.export` remain; the payer key stays on the owner's machine. After restarting both testnet containers they were healthy, with no key read errors.

| Item | Value |
|---|---|
| Paid call | `POST /v1/validate/trust`, `stripe.com`: HTTP 201, report `val_zujil1l01njk6hq6ru76ha87`, score 100 |
| Payment | [f2bbad35...98739b](https://ccdexplorer.io/testnet/transaction/f2bbad358284b21edc46e1dff02464333112a683b18696752b64c4492b98739b): 5 CCD to payTo, sponsor fee 6.703695 CCD, sender fee 0 |
| Anchor | [a208c16f...c675d6](https://ccdexplorer.io/testnet/transaction/a208c16fdfe2225e77068c7f09276629e47aaa2a954d6b394082ce5862c675d6), `/verify` returned `matches: true`, `finalized` |

## PRD-05: Founder verification page

Run on **7 December 2026**. The page ran locally at `http://localhost:3000/verify` against `https://testnet.validex.space` (image `testnet-7e3ddc9c30f816bef7db391ac2da114c0bfee3c9`). The founder signed in the Concordium browser wallet; no key file was used.

| Item | Value |
|---|---|
| Founder account | `3dqQB5JFfezgm7iCzMAUYCspwutdQoiJBMbGN5HzoHwoBjyScm` |
| Card URL | https://splendid-marigold-6decdf.netlify.app/agent-card.json |
| Agent | token 1984, badge `JyP9XWaPZZ8CXSiiufo8S` |
| Registration (`CIS-8004.register`) | [9090172c...e35f39](https://ccdexplorer.io/testnet/transaction/9090172cf5499c0931c9a85dd5c510a082b43e3805899f256213dee7a9e35f39), fee 26.898473 CCD, card SHA-256 `419eda5048cd33d591b2b1a6c948e046a5c4ecc37ccef694e485ad4ed73c02a5` |
| Hash update (`CIS-8004.setAgentURI`) | [1c6e91f0...96ed44](https://ccdexplorer.io/testnet/transaction/1c6e91f0cffb3254f4d760059f5a3d49acc0bdc84e3d24021cf61a513596ed44), fee 20.716904 CCD, card SHA-256 `605ec3964cf515d93ee7eb6e6c9f4e49e267d27c5626becbb27758f9ab0e075b` (card with the badge) |
| Badge check | [`check_badge`](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9XWaPZZ8CXSiiufo8S?network=testnet): `badge_valid: true`, `issues: []`, `Active`; `verify_agent_card`: `match: true` |
| Founder balance | 20,000 CCD before, 19,952.384623 CCD after |

Both uploaded files were fetched from Netlify with `curl.exe` and hashed to the same SHA-256 as the local files.

### Trust check paid through the web app

| Item | Value |
|---|---|
| Result | `concordium_agent` scored **10 of 10** for `splendid-marigold-6decdf.netlify.app` |
| Payment | [FPPJTR7T...USCA](https://lora.algokit.io/testnet/transaction/FPPJTR7TQLWU5DUHOKJCG5P4FALCLDZCZJJFQ3N3RF7O7QX4USCA): 0.05 test USDC (asset `10458941`), round 69996377, confirmed on the public indexer |
| Payer | `D5UESDKEG5JVWORZABGCDUEJROBC4Z7VYPECLOVD5UA3H55ZZXGR2Y5FEA`, Pera on a phone, 13.56 USDC before, 13.51 after |

This is also the web app payment PRD-04 had not run. The first choice of payer was the address testnet receives at, which would only have paid itself, so a second account was used.
