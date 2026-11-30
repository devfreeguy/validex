# PRD-03: Report Anchoring

## Goal

Every completed analysis has its report hash written to Concordium testnet with a Register Data transaction. A free endpoint lets anyone prove a report has not been changed since it was issued.

## Why it matters

It backs Validex's "verifiable" claim with on-chain proof, covers the hackathon's "keeps a record of what it did" requirement, and produces the CCDExplorer links the submission needs.

## Design

1. **Report hash.** SHA-256 of a canonical JSON form of the stored report (keys sorted at every level, no whitespace), with `meta.anchor` excluded. One shared function is used by both the anchoring job and the verify endpoint.
2. **Data written on-chain.** `validex:v1:{analysisId}:{reportHash}` as UTF-8 bytes. It must fit the size limit in FACTS.md.
3. **Signer.** A dedicated Validex testnet account, loaded from the key file at `CONCORDIUM_ANCHOR_KEY_PATH`. It pays its own fees.
4. **Async.** Anchoring never blocks or fails a paid request. After the Analysis row is saved, enqueue an anchor job on the existing BullMQ `validation` queue and add its first processor. Retry 3 times with exponential backoff.
5. **Storage.** New Prisma model `ReportAnchor`:
   - `id` (cuid), `analysisId` (unique, FK to `Analysis.analysisId`), `network`, `reportHash`, `txHash` (nullable), `status` (enum: pending, submitted, finalized, failed), `errorMessage` (nullable), `createdAt`, `updatedAt`.
   - Migration name: `add_report_anchor`.
6. **Report meta.** The POST response includes `meta.anchor: { status: "pending", reportHash }`. `GET /v1/validate/:analysisId` merges in the current anchor state at read time: `status`, `txHash`, `explorerUrl` (when finalized). The stored report JSON is never rewritten.
7. **Compare.** Each target's analysis is anchored. The comparison itself is not.
8. **Verify endpoint (free).** `GET /v1/validate/:analysisId/verify` recomputes the hash from the stored report, reads the transaction from chain by `txHash`, and returns `{ matches, reportHash, onChainData, txHash, explorerUrl, finalizedAt }`. Returns 404 if the analysis doesn't exist, and `{ matches: null, status }` if the anchor isn't finalized yet.

## Config

Read through `ConcordiumConfigService`:
- `CONCORDIUM_ANCHOR_ENABLED` (boolean, default false)
- `CONCORDIUM_ANCHOR_KEY_PATH`
- `CONCORDIUM_GRPC_ENDPOINT` (testnet default)

If disabled, no job is queued and `meta.anchor` is omitted entirely.

## Suggested implementation

- `@concordium/web-sdk` is ESM only and the API compiles to CommonJS. All SDK use goes through `ConcordiumSdkLoader` (`providers/concordium/`), which wraps a cached dynamic `import()`. Never import the SDK directly; type-only imports need a `resolution-mode` attribute.
- Tests mock `ConcordiumSdkLoader`. Jest cannot run the dynamic import without its experimental module support.
- Put the logic in a new `anchor/` module: `AnchorService` (hashing, building and sending the transaction, reading it back), `AnchorProcessor` (BullMQ worker), `ReportAnchorRepository`.
- Hash the report in the same place it is persisted in `ValidateService`, so the hash matches exactly what's stored. Persist the `ReportAnchor` row as pending in the same step, then enqueue.
- The processor: load the row, submit the transaction, set status submitted with the tx hash, wait for finalization, set finalized. On a final failure, set failed with the error message.
- Build the explorer URL from a single template in config, for example `https://ccdexplorer.io/testnet/transaction/{txHash}`. Confirm the real URL format in FACTS.md or by opening one.
- Register the verify route before `GET /v1/validate/:analysisId` so the routes don't collide, the same way the compare GET was handled.
- Make sure the verify route is not in `PROTECTED_ROUTES`.

## Tests

- The canonical hash is the same regardless of key order.
- An anchoring failure leaves the report retrievable, with anchor status failed.
- The verify endpoint returns `matches: false` if the stored report is altered after anchoring (simulate with a mocked chain read).
- Disabled config: no job queued, no `meta.anchor`.

## Acceptance

- A paid `/v1/validate/full` call creates an anchor that reaches finalized.
- The `explorerUrl` opens the transaction on the testnet explorer and shows the `validex:v1:` data.
- `/verify` returns `matches: true` for that analysis.
- Record in `docs/concordium/EVIDENCE.md` whether the explorer shows the anchored data as readable text.
- Links recorded in `docs/concordium/EVIDENCE.md`.

## Commit

`feat(concordium): anchor report hashes on concordium`
