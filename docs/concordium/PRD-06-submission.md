# PRD-06: Submission

## Goal

Everything the hackathon submission requires, ready before 9 December 2026, 23:59 UTC. The platform locks at the deadline, so submit by 8 December.

## Submission requirements (from the hackathon brief)

- Project description
- Public code repository
- Demo video, 3 minutes or less
- CCDExplorer link
- Short plan for going live

## Deliverables

1. **README section "Concordium integration".** What each component does in Validex, with live links: Validex's badge check, the registration transaction, one anchor transaction, one x402 settlement, the facilitator health check.
2. **`docs/concordium/EVIDENCE.md`.** Every testnet explorer link from PRDs 01 to 05, each with one line on what it proves. Check that every link opens.
3. **Go-live plan (written only, no code).** A short section covering:
   - Registering Validex on the mainnet Agent Registry.
   - Funding the sponsor and anchor accounts on mainnet.
   - Switching the Concordium config from testnet to mainnet.
   - An honest note: testnet identities are issued without real verification, so testnet badges prove the machinery works end to end. Real accountability comes from mainnet identities.
   - Validex is already live and earning on Algorand mainnet, which shows the pay-per-call model works with real users.
4. **Demo video script.** Written separately with the human. Suggested order: the problem, Validex scoring a domain that hosts a Concordium agent (trust check at 10), the report's anchor and verify endpoint, paying on Concordium testnet, the founder verification page.
5. **Final project description.** Matches exactly what shipped. Remove anything that didn't ship.

## Suggested implementation

- Collect evidence links as you go during PRDs 01 to 05, rather than at the end.
- Before submitting, run every acceptance check from every PRD once more against the deployed services.

## Acceptance

- Every link in EVIDENCE.md opens and shows what it claims.
- The repository is public.
- The demo video is uploaded and under 3 minutes.
- The submission is made by 8 December.

## Amendments (7 December 2026)

1. **No public facilitator health link.** The facilitator is not reachable from the internet by design. The README links the API health check, which shows that CCD payments are on.
2. **Repository link.** The submission points at the `staging` branch, because `main` is left unchanged.
3. **Going live needs code, not only configuration.** Testnet is fixed in code on purpose, and `GO-LIVE.md` says so.

## Commit

`docs(concordium): add submission evidence and go-live plan`
