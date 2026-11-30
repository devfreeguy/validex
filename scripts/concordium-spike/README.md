# Concordium spike (PRD-00)

Throwaway probes behind `docs/concordium/FACTS.md`. Testnet only. Not part of the pnpm workspace, the API build, lint or tests.

```bash
npm install --ignore-scripts
node 01-registry.mjs   # then 02 to 11 in order
node render-facts.mjs  # rebuilds FACTS.md from FACTS.template.md and out/
```

Run the API's `pnpm install` first: `06-x402.mjs` loads `@x402/avm` from `apps/api`.

Nothing here sends a transaction. Signing uses random keys.
