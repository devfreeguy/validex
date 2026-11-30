# PRD-05: Founder Verification Page

## Goal

A page on the Validex web app where a founder registers their company's agent in the Concordium Agent Registry, hosts its Agent Card on their own domain, and earns the Verified by Concordium badge. The founder signs every transaction in their own Concordium wallet. Validex never holds their keys.

## Why it matters

It turns Validex into an on-ramp for the Agent Registry, so more startups get verified, which in turn raises their Validex trust score (PRD-02). It deepens use of Concordium identity and the registry.

## Prerequisites shown on the page

- The Concordium Browser Wallet, with a testnet account that has a Concordium ID.
- The ability to upload a file to their company website.

## Flow (route `/verify`)

1. **Connect.** Detect and connect the Concordium Browser Wallet. Show the connected account.
2. **Describe the agent.** Form fields: name, description, skills (repeatable: name and description), service endpoints, and the card URL on their domain (defaults to `https://{domain}/.well-known/agent-card.json`).
3. **Build the card.** The page calls `POST /v1/concordium/agent-card`, which calls `build_agent_card` on the MCP server and returns the card JSON and its hash. Show a download button and plain hosting instructions ("upload this file unchanged to this exact URL").
4. **Check hosting.** The founder clicks "I've uploaded it". `POST /v1/concordium/agent-card/check` fetches the URL and confirms the SHA-256 of the served bytes matches. If it doesn't, show a clear error and the most common cause (the file was reformatted or edited).
5. **Register.** `POST /v1/concordium/register-payload` calls `build_register` and returns the sign-ready payload, including `parameter_json` and `parameter_hex`. The wallet signs and submits. Show the transaction hash and wait for finalization.
6. **Add the badge.** `POST /v1/concordium/badge` returns `get_badge_json` for the new token. The page builds the updated card with the badge extension for the founder to re-upload, checks the hash again, then gets a `build_set_agent_uri` payload from `POST /v1/concordium/set-uri-payload` for the wallet to sign.
7. **Done.** Show the badge, the public badge check link, and a "Run a Validex trust check on your domain" button that runs `/v1/validate/trust` (paid, using the existing Algorand wallet flow) and shows the `concordium_agent` result.

## API endpoints

All free and rate limited per IP (10 per hour). Not in `PROTECTED_ROUTES`.

- `POST /v1/concordium/agent-card`
- `POST /v1/concordium/agent-card/check`
- `POST /v1/concordium/register-payload`
- `POST /v1/concordium/badge`
- `POST /v1/concordium/set-uri-payload`

They only proxy MCP builders and fetch the hosted card. They never accept, store or log keys or signed transactions.

The card check endpoint fetches a user-supplied URL, so it must apply SSRF protection: HTTPS only, resolve the hostname and reject private, loopback and link-local addresses, at most 2 redirects (re-checking each), 5 second timeout, 256 KB response limit.

## Web

- New route `apps/web/src/app/verify/page.tsx`, with one component per step and a simple step indicator.
- Concordium wallet logic lives in its own file (for example `apps/web/src/lib/concordium-wallet.ts`), separate from the Algorand `wallet-manager.ts`.
- Add "Get verified" to the site header nav.
- For the wallet signing call, pass the builder's `parameter_json` with the contract's on-chain schema, as recorded in FACTS.md. The wallet does not accept raw bytes. The script that drives the API with a key file uses `parameter_hex`.
- The Agent Card has no x402 field. If a founder's agent supports x402, say so in the card's `description` and `services`.
- Save progress (token ID, card hash, step) in localStorage, wrapped in try/catch, so a refresh doesn't lose a half-finished registration.

## Suggested implementation

- Build and test the API endpoints first, with a small script that drives steps 3 to 6 using a testnet key from a file. This proves the builder and signing path without the UI.
- Then build the page step by step, wiring each step to its endpoint.
- Put the MCP calls in a `ConcordiumMcpClient` in `providers/concordium/` (JSON-RPC `tools/call`), shared with any other PRD that calls MCP tools.
- Put the SSRF-safe fetch in one reusable helper. The codebase rundown flagged SSRF as a general risk, so the helper should be usable by `FetchService` later.

## Fallback if time runs short

Ship steps 1 to 5 (registration without the badge step), and show the founder the exact `get_badge_json` and re-upload instructions as text. Update the PRD-06 description to match.

## Tests

- API: each endpoint returns the MCP output shape, and the rate limit applies.
- SSRF helper: rejects private IPs, loopback, non-HTTPS, too many redirects, and oversized responses.
- Card check: matches identical bytes, rejects reformatted JSON.

## Acceptance

A founder with a testnet wallet completes every step end to end, `check_badge` returns valid, and a Validex trust check on their domain then scores `concordium_agent` at 10. Links recorded in `docs/concordium/EVIDENCE.md`.

## Commit

`feat(web): add concordium agent verification flow for founders`
