# Validex

Startup health and validation API, built for the Algorand Global x402 Challenge.

## Concordium integration (testnet)

Built for the Concordium Trusted Agents Hackathon. This work lives on the `staging` branch and runs on **Concordium testnet**. Try it at [test.validex.space](https://test.validex.space), backed by the API at [testnet.validex.space](https://testnet.validex.space/v1/health).

Validex scores a company from its URL. Concordium adds a way to check who is behind a company's agent, to prove a report was not changed, and to let agents pay in CCD.

| Component | What it does in Validex | Live proof |
|---|---|---|
| Validex as a verified agent | Validex is registered in the Agent Registry and carries a Verified by Concordium badge | [badge check](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9WqB42dAnexAd7SZxc?network=testnet), [registration](https://ccdexplorer.io/testnet/transaction/bff5193e13c974fe5d57f11bf1e2c7708260d31edccbc4d4606b859a12a4cf46) |
| Trust check | A company whose domain hosts the card of an active registered agent scores higher. It never lowers a score | [example agent's badge](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9XWaPZZ8CXSiiufo8S?network=testnet) |
| Report anchoring | The SHA-256 of every report is written to chain. `GET /v1/validate/:analysisId/verify` checks it for free | [anchor transaction](https://ccdexplorer.io/testnet/transaction/8d91d9dc868f687353e51503159187ad161e703122e2b5a9147ed4640bfea7c0), [verify](https://testnet.validex.space/v1/validate/val_ske9td83siyeom2teyhw3tc6/verify) |
| x402 payments in CCD | Paid endpoints also accept CCD through a self-hosted facilitator, which pays the transaction fee for the buyer | [settlement](https://ccdexplorer.io/testnet/transaction/b86bdb0afa98aab285e8ba2999a4908ddc78619aca2057ee21d996a10d9987a7), [payments enabled](https://testnet.validex.space/v1/health) |
| Founder verification | At [/verify](https://test.validex.space/verify) a founder registers their own agent, signs in their own wallet and earns the badge | [registration](https://ccdexplorer.io/testnet/transaction/9090172cf5499c0931c9a85dd5c510a082b43e3805899f256213dee7a9e35f39), [badge added](https://ccdexplorer.io/testnet/transaction/1c6e91f0cffb3254f4d760059f5a3d49acc0bdc84e3d24021cf61a513596ed44) |

The facilitator (`apps/facilitator`) is deliberately not reachable from the internet, so it has no public health link. The API health check shows whether CCD payments are on.

**Limits.** CCD payment is for agents and scripts (`scripts/concordium/pay.mjs`); in the web app people pay in USDC on Algorand, because the Concordium browser wallet cannot sign a payment without sending it itself. CCD prices use a fixed test rate. A badge shows who controls an agent and its domain, not that the company is healthy.

More: [evidence](docs/concordium/EVIDENCE.md), [go-live plan](docs/concordium/GO-LIVE.md), [verified facts](docs/concordium/FACTS.md).

## Structure

```
validex/
├── apps/
│   ├── api/          NestJS + Fastify API
│   └── web/          Next.js app
├── packages/
│   └── shared/       Shared TypeScript types
```

## Requirements

- Node.js >= 20
- pnpm 11+
- PostgreSQL
- Redis

## Getting started

```bash
pnpm install
cp .env.example apps/api/.env   # fill in values
pnpm --filter api prisma:migrate
pnpm dev        # apps/api on PORT (default 3000)
pnpm dev:web    # apps/web on 3000 (Next.js default) - override with -p if running alongside api
```

## Deployment

Both services deploy to [Render](https://render.com) via `render.yaml` at the
repo root (`validex-api` and `validex-web`).

1. Deploy to Render via `render.yaml`. Set all env vars listed there in the
   Render dashboard for each service.
2. Ensure `ALGO_*_WALLET_ADDRESS` is opted into USDC on the selected network.
3. Run `prisma migrate deploy` against the production Neon DB.
4. Hit `GET /v1/health` to confirm the service is live.
5. Make one test payment on testnet to confirm the x402 flow works end-to-end.
6. Switch `NETWORK=mainnet` and redeploy.
7. Make one real mainnet USDC payment to confirm settlement and check the
   GoPlausible dashboard at https://facilitator.goplausible.xyz.
8. Verify the endpoint appears in Bazaar with the `x402-global-challenge` tag.

## Commits

This repo follows [Conventional Commits](https://www.conventionalcommits.org/):
`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`.
