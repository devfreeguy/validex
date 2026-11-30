# Validex x Concordium: Build Pack

Validex entry for the Concordium Trusted Agents Hackathon (Encode Club).
Submission deadline: 9 December 2026, 23:59 UTC. Target: submit by 8 December.

## Scope rule: testnet only

Everything in this pack runs on **Concordium testnet**. The hackathon requires testnet and does not require mainnet. Do not add Concordium mainnet configuration, contract addresses, or code paths. Validex's existing Algorand mainnet setup stays exactly as it is.

The only mainnet mention allowed is the short written "plan for going live" in PRD-06, because the submission form asks for it. It is a document, not code.

## What we are building

Concordium is integrated into Validex's core job (scoring a company from its URL), not bolted on as a separate product.

| PRD | Feature | What it adds to Validex |
|---|---|---|
| 00 | Foundation | Fixes the paywall bypass, then verifies every Concordium fact live before anything is built |
| 01 | Validex as a verified agent | Validex itself is registered in the Agent Registry with a Verified by Concordium badge |
| 02 | Concordium trust check | A new Trust validator that rewards companies whose domain hosts a valid Concordium agent |
| 03 | Report anchoring | Every report's hash is written on Concordium, with a free verify endpoint |
| 04 | x402 on Concordium | Paid endpoints also accept Concordium testnet payments, with sponsored fees |
| 05 | Founder verification page | Founders register their agent and earn the badge through Validex, signing in their own wallet |
| 06 | Submission | Evidence links, go-live plan, demo, final description |

## Build order

**00 → 02 → 03 → 01 → 04 → 05 → 06**

| PRD | Est. hours | Depends on |
|---|---|---|
| 00 | 6 | none |
| 02 | 12 | 00 |
| 03 | 10 | 00 |
| 01 | 6 | 00 |
| 04 | 18 | 00, 01 |
| 05 | 18 | 00, 01 |
| 06 | 6 | all |

Total about 76 hours. PRDs 02 and 03 come first because they deliver the most judging value for the least risk. If time runs short, PRD 05 is the one to shrink (stop after step 5, registration, and skip the badge re-hosting step).

## Judging criteria (from the hackathon brief)

1. Depth of use of Concordium identity, the Agent Registry and agent payments.
2. A believable route to mainnet and real users.
3. Whether the core flow works end to end.
4. Whether it solves a real problem.

Transaction counts play no part. Every PRD's acceptance section is written so the feature works end to end on testnet with a verifiable explorer link.

## Instructions for the implementing agent

You (Claude Code) are driving the implementation. These PRDs say **what** to build and **suggest how**. Where a suggestion conflicts with what you find in the codebase or in FACTS.md, follow the codebase and FACTS.md, and say so in your summary.

### Ground rules

1. **Verify before you build.** PRD-00 produces `docs/concordium/FACTS.md`. Every later PRD depends on it. If a fact a PRD relies on is marked FAILED there, stop and report back instead of guessing.
2. **One PRD at a time.** Finish, test and commit one PRD before starting the next. Do not start the next PRD until told to.
3. **Read before editing.** Before changing a file, read it. Make surgical edits. Do not rewrite working files.
4. **Follow existing patterns.** New validators follow `BaseValidator` and the registration pattern in `validators.module.ts`. New providers follow the existing convention: never throw, return null on failure, cache through `CacheService`. New config follows the Joi schema plus a typed config service, like `AlgorandConfigService`.
5. **Prisma 7 only.** Check the installed Prisma version and its current docs before writing schema or migrations.
6. **No secrets in the repo.** Account keys are loaded from file paths given in env variables. Never commit a key file, and never print key contents.
7. **Never break Algorand.** Run the existing test suite after every PRD. All existing tests must still pass.
8. **Commits:** Conventional Commits, as written in each PRD. Do not add any AI attribution: no Co-Authored-By line, no "Generated with" line, no session URLs.
9. **No em dashes** in code comments, copy, docs or UI text.
10. **Report honestly.** At the end of each PRD, summarise what was built, what was verified live, what was only tested with mocks, and anything you could not do.

### Suggested way to work through each PRD

1. Read the PRD and the relevant sections of FACTS.md.
2. Read every file you expect to change.
3. Write a short plan in your reply (files to add or change, in order). Then implement.
4. Write the tests listed in the PRD.
5. Run lint, typecheck, the full test suite, and the build.
6. Run the acceptance checks live on testnet where the PRD asks for it, and record the explorer links in `docs/concordium/EVIDENCE.md`.
7. Commit with the PRD's commit message.
8. Summarise and stop.

## Files in this pack

- `README.md`: this file
- `PRD-00-foundation.md`
- `PRD-01-validex-verified-agent.md`
- `PRD-02-concordium-trust-validator.md`
- `PRD-03-report-anchoring.md`
- `PRD-04-x402-concordium.md`
- `PRD-05-founder-verification-page.md`
- `PRD-06-submission.md`
- `REFERENCE.md`: researched Concordium facts and sources, to be confirmed by PRD-00

## How to use this pack

1. Copy this folder into the repo as `docs/concordium/`.
2. Tell the agent: "Read docs/concordium/README.md, then implement PRD-00."
3. After each PRD, review the summary, then tell the agent which PRD to do next.
