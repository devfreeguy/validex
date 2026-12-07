# Plan for going live

Nothing here is built. Concordium runs on testnet only today.

## Where we start

Validex already runs on Algorand mainnet with pay-per-call x402. Concordium is added beside it, so going live does not change how current users pay.

## Steps

1. **Confirm mainnet facts first.** Check the Agent Registry contract addresses, the registry services and the facilitator package against mainnet, the way `FACTS.md` did for testnet.
2. **Make the network a setting.** Testnet is fixed in code on purpose: the genesis check, the network IDs, the explorer links and the rule that CCD payments cannot turn on in mainnet mode. These need to become mainnet configuration, with the same safety checks.
3. **Register Validex on the mainnet Agent Registry** from an account with a real Concordium identity, and serve the mainnet card.
4. **Create and fund separate accounts** for the anchor signer, the sponsor and revenue. Keep keys outside images and the repository, and alert on low balance.
5. **Price in something stable.** The testnet rate of 100 CCD per dollar is a placeholder. Use a live CCD rate or a Concordium stablecoin.
6. **Harden before real money.** Move rate limits out of process memory, monitor the facilitator, and reconcile settlements against delivered reports.
7. **Release in order:** anchoring, then the trust check and founder page, then CCD payments.

## Costs to settle

Measured on testnet, a settlement costs the sponsor about 6.7 CCD and an anchor about 4.7 CCD. Concordium fees are set in euro terms, so at the testnet rate this is roughly 0.015 EUR and 0.01 EUR. That is an estimate, not a mainnet measurement. It is a large share of a 0.05 USD call, so the cheapest checks may need a higher price in CCD, batched anchoring, or anchoring only on higher tiers.

## What a testnet badge does and does not prove

Testnet identities are issued without real verification. A testnet badge proves the machinery works end to end. Real accountability comes from mainnet identities.
