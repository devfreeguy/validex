# Submission text

## Links

| Field | Value |
|---|---|
| Repository | https://github.com/devfreeguy/validex/tree/staging |
| Live demo | https://test.validex.space |
| CCDExplorer | https://ccdexplorer.io/testnet/transaction/b86bdb0afa98aab285e8ba2999a4908ddc78619aca2057ee21d996a10d9987a7 |
| Go-live plan | https://github.com/devfreeguy/validex/blob/staging/docs/concordium/GO-LIVE.md |
| Demo video | added after upload |

## One line

Validex checks a startup from its URL, and now uses Concordium to show who is behind its agent, prove the report was not changed, and let agents pay in CCD.

## Description

**The problem.** People and AI agents increasingly decide whether to trust or integrate a company from what its website says. Anyone can claim to run an official agent, and a validation report can be edited after the fact.

**What Validex does.** It is a pay-per-call API and web app that scores a company's security, trust, web presence and engineering from its URL, with evidence for each score. It already runs on Algorand mainnet. For this hackathon we built Concordium into that core job, on testnet:

- **Verified agent check.** If a company's domain hosts the card of an active agent in the Concordium Agent Registry, and the card matches the on-chain hash, its trust result says so. A company without one is not penalised.
- **Founder verification.** A founder describes their agent, hosts its card on their own domain, signs two transactions in their own Concordium wallet and earns the Verified by Concordium badge. Validex never holds their keys.
- **Tamper evident reports.** Each report's hash is written to Concordium. Anyone can verify a report for free.
- **Agent payments.** Paid endpoints accept CCD over x402 through our own facilitator, which sponsors the transaction fee, so the buyer pays only the price.
- **Validex is a verified agent too**, so agents can check who they are paying.

**What we proved end to end.** A real browser wallet registered a new agent on a fresh domain, and a paid Validex check then scored it 10 of 10. A script paid for a report in CCD with no fee to the buyer, the report was anchored, and verification matched. Replayed and altered payments were refused.

**Limits.** Testnet only, and testnet identities are not really verified. In the browser, people still pay in USDC on Algorand: the Concordium browser wallet cannot sign a payment without sending it. CCD prices use a fixed test rate. A badge shows control of an agent and domain, not that a company is healthy.

**Note for reviewers.** The Concordium work is on the `staging` branch.
