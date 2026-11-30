# PRD-02: Concordium Trust Check

## Goal

A new Trust validator that rewards a company whose domain hosts the card of an active, Concordium-registered agent. For a company without one, the check never lowers the score or the confidence.

## Why it matters

It puts Concordium identity inside every Validex score, which is the main way the Agent Registry and badge become part of Validex's core job rather than a side feature.

## Validator

| Field | Value |
|---|---|
| validatorId | `concordium_agent` |
| name | Concordium Verified Agent |
| category | trust |
| tier | quick |
| weight | 6 |
| maxScore | 10 |
| ttlSeconds | 21600 |
| optional | true |

Lives in `validators/trust/`. Registered in `trust.module.ts` and `validators.module.ts`. Because it is in the trust category, it runs in every tier that includes trust (trust, quick, ai, full, compare) with no change to `TIER_VALIDATOR_MAP`.

## Optional validators

- `BaseValidator` gains a boolean `optional`, default `false`. `concordium_agent` sets it to `true`. An optional validator's `unavailable` result carries `optional: true`.
- `ConfidenceEngine` leaves an optional validator with status `unavailable` out of the coverage penalty, both from the unavailable count and from the evaluated count. Confidence is then the same as if the validator did not exist.
- Every other validator behaves exactly as before.

## Cache TTL override

- A result may carry `cacheTtlSeconds`. `ValidateService` uses it instead of the validator's `ttlSeconds` when present.
- A cached result that carries an override is not written back to the cache, so a cache hit cannot extend the short lifetime.
- `concordium_agent` sets 300 seconds when it is unavailable because of a provider outage.

## New provider: ConcordiumRegistryProvider

Location: `providers/concordium/`. Follows the existing provider convention: never throws, returns null on failure, cached through `CacheService`.

Methods:
1. `searchAgentsByDomain(domain)`: calls the indexer search endpoint recorded in FACTS.md. Returns candidate agents with token ID, `agent_uri` and status. The indexer returns no badge.
2. `getBadge(tokenId)`: derives the badge with the registry's `token_address` MCP tool, using the CIS-8004 contract address from `contract_info`.
3. `checkBadge(badge)`: `GET /v1/check-badge/{badge}`.
4. `verifyAgentCard(badge)`: `GET /v1/verify-agent-card/{badge}`.

- Timeout 8 seconds per call.
- Cache key `concordium:testnet:{method}:{arg}`, TTL 6 hours (remember cache-manager uses milliseconds).
- Use field names exactly as recorded in FACTS.md.
- Every registry and indexer call passes `testnet` explicitly and checks the returned network. Anything that is not testnet is discarded. `token_address` returns no network, so its input contract comes from a checked testnet `contract_info` response, and the badge it returns is checked again by `check-badge`.

## Domain match rule

An agent belongs to the company only if the hostname of its `agent_uri` equals the company's domain or is a subdomain of it.

- `agents.example.com` matches `example.com`.
- `example.com.evil.io` and `notexample.com` do not match.

Hosting the card on the domain is the proof of control: only the domain owner can serve files there. This replaces "Verified by Concordium Domain Control", which is not documented. Anyone can register an agent that points at any URL, so an agent counts only when the card served there has the SHA-256 recorded on chain.

## Shared hosting

- Public suffixes come from the Public Suffix List, including its private section (`vercel.app`, `github.io` and so on), through the `tldts` package.
- If the checked domain is itself a public suffix, the result is unavailable and the registry is not called.
- Subdomain matching applies only under the checked domain. `x.vercel.app` accepts `api.x.vercel.app` and rejects `y.vercel.app`.

## Scoring

Revoked agents are ignored. Evaluate the remaining matching agents and keep the best result. An agent scores only when the hosted card's SHA-256 matches the on-chain hash.

| Situation | Status | Score | Confidence |
|---|---|---|---|
| Active, card hash matches, badge valid | success | 10 | 95 |
| Active, card hash matches, badge block missing or invalid | success | 5 | 80 |
| Card unreachable or hash mismatch | unavailable | null | 0 |
| Only revoked agents | unavailable | null | 0 |
| No matching agent | unavailable | null | 0 |
| Registry or indexer unreachable | unavailable | null | 0 |

The card match is read from the individual fields (`checks.status_active`, `checks.card_fetched`, `checks.hash_matches_on_chain`, and `match` from `verify-agent-card`), all of which must pass. `badge_valid` then decides between 10 and 5.

If any candidate could not be checked and none scored 10, the result is unavailable (outage), because the unchecked agent might have been the best one.

Unreachable services return **unavailable**, not error, so an outage never lowers a score and never makes the analysis partial. This matches how Validex already treats missing data.

## Evidence and source

- Evidence statements name the agent, badge, status and card check result. The `url` is the public badge check link.
- `source`: `{ name: "Concordium Agent Registry", url: <badge check link> }`.
- `metadata`: network (testnet), tokenId, badge, agentUri.
- Unavailable reason when nothing matches: "No Concordium-registered agent is hosted on this domain."

## Other updates

- The trust tier description in `x402/x402.constants.ts` (Bazaar metadata) and in `well-known/root-discovery.controller.ts` mentions the Concordium check.
- The web report UI shows a "Verified by Concordium" chip in the Trust section when `concordium_agent` scores 10.
- Add the validator to the landing page's list of checks.

## Suggested implementation

- Write the domain match as a pure, separately tested function (for example in `providers/concordium/domain-match.util.ts`). Parse `agent_uri` with the URL API and compare lowercase hostnames, stripping a leading `www.` from both sides.
- In the validator, call `searchAgentsByDomain`, filter with the domain match, then check each remaining candidate's badge and card in parallel with `Promise.allSettled`. Cap candidates at 5 to bound requests.
- Remember the earlier DI lesson: give the validator an explicit constructor so NestJS emits parameter metadata.
- Drop revoked agents before capping candidates, and check the newest first.

## Tests

Unit tests with a mocked provider:
- full pass (10)
- matching card with an invalid badge block (5)
- unreachable card, hash mismatch and revoked-only agents (unavailable)
- no matching agent (unavailable)
- provider returns null (unavailable, not error)
- look-alike domains discarded
- subdomain accepted
- a public suffix as the checked domain is unavailable; a sibling on a shared host is rejected
- non-testnet responses discarded
- an unavailable `concordium_agent` leaves score and confidence unchanged
- the cache TTL override is used, and other validators keep their own TTL
- every other validator is still non-optional

Plus tests for the domain match function on its own.

## Acceptance

- `POST /v1/validate/trust` against a domain hosting a known testnet agent shows `concordium_agent` at 10, with evidence and a working badge check link.
- Against a domain with no agent (for example stripe.com), it shows unavailable, and the trust score and confidence are the same as before this PRD.
- The full existing test suite passes.

## Commit

`feat(validators): add concordium verified agent trust check`
