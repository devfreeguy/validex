# Submission form

Copy each block into its field (the copy button is at the top right of each block).

## Submission Details

```text
VALIDEX: KNOW WHO YOU ARE DEALING WITH BEFORE YOU DEAL

Give Validex a company's web address and it returns a clear score, a grade and the evidence behind them. Now, with Concordium, it also shows whether that company's AI agent is registered and accountable.

THE PROBLEM

Before you buy from a startup, partner with it or plug its service into your product, you need to know it is real and safe. Today that means hours of manual digging, or trusting what the company says about itself.

AI agents make this urgent. Gartner predicts that by 2028, 90% of business buying will be handled through AI agents, moving over $15 trillion. Impersonation is already costly: the US Federal Trade Commission reports people lost about $3.5 billion to imposter scams in 2025. When software is doing the buying, "this is our official agent" cannot simply be taken on trust.

OUR SOLUTION

Validex runs more than 25 checks on a company's security, trustworthiness, online presence and engineering activity. Every score comes with the reason for it. People use it on our website, and AI agents use it directly, paying a few cents per check with no sign-up, subscription or sales call.

TRACTION BEFORE THIS HACKATHON

Validex is a live product, not an idea made for this event. It runs today on Algorand's main network and takes real payments.

In the Algorand Global x402 Challenge, where 115 projects had to take real payments to compete, Validex was one of the 10 finalists, presented in the live final, ranked 8th by real payment volume and won 25,000 ALGO.
Source: https://algorand.co/blog/the-global-x402-challenge-winners-are-here

WHY CONCORDIUM

We could already tell you whether a website looks trustworthy. We could not tell you who is accountable behind it. Concordium is built for exactly that: identity is part of the network itself, private in normal use but accountable when it matters. It also has a registry made for AI agents, and lets a service cover the transaction fee so its customers do not have to.

WHAT WE BUILT

1. Verified company agents. When a company's own website carries a registered Concordium agent, Validex finds it, confirms it is genuine and shows the "Verified by Concordium" badge. Companies without one are not marked down.

2. A way for founders to get verified. A founder describes their agent, uploads one file to their website and approves two requests in their own Concordium wallet. We never hold their keys. Their verification then shows up in their Validex report.

3. Reports that cannot be quietly changed. Every report gets a fingerprint recorded on Concordium. Anyone can check, for free, that a report they were sent is the original.

4. Agents that pay in CCD. An AI agent can buy a check with CCD, and we cover the network fee, so it pays only the price.

5. Validex is verified too. Our own agent is registered and badged, so a customer's agent can check who it is paying.

PROVEN END TO END

On testnet, we registered a brand new agent on a fresh website using a real browser wallet, and a paid Validex check then recognised it as verified. Separately, an agent paid in CCD, received its report, and the report's fingerprint matched. Tampered and repeated payments were rejected.

WHY IT MATTERS

Founders get a way to prove they are legitimate. Buyers and their agents get an answer in minutes instead of hours. Concordium gets a reason for companies to register: their verification is seen and counted where trust decisions are made.

TRY IT (about 5 minutes)

Website: https://test.validex.space
Get verified: https://test.validex.space/verify (needs the Concordium Wallet extension on testnet, and a website you can upload a file to)
Run a check: https://test.validex.space/app (needs an Algorand testnet wallet with test USDC)
Example verified company to check: splendid-marigold-6decdf.netlify.app (a deliberately empty test site, so its overall score is low even though its agent is verified)
Its public badge check: https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9XWaPZZ8CXSiiufo8S?network=testnet
All transaction links: https://github.com/devfreeguy/validex/blob/staging/docs/concordium/EVIDENCE.md
Code (see the "staging" branch): https://github.com/devfreeguy/validex/tree/staging

Good to know: everything Concordium is on testnet. CCD payment is currently for AI agents; people on the website pay with USDC on Algorand.
```

## Your path to mainnet

```text
WHERE WE START

We are not starting from zero. Validex already runs on a main network with real payments. Concordium is added alongside, so moving it to production does not disrupt existing users.

WHO WILL USE IT

Founders who want to prove their company and its agent are genuine, especially young companies without a known name.

Teams choosing vendors, partners or investments, who want a quick second opinion with evidence.

AI agents and the developers who build them, which need to check a company before connecting to it or paying it.

HOW THEY WILL USE IT

A founder gets verified once and displays the badge. Anyone checking that company sees it. A buyer pays a few cents per check, on the website or through their agent. No subscription or contract.

The loop: checks show founders what is missing, founders get verified to improve, and verified companies give buyers another reason to check.

WHAT IS LEFT TO BUILD

Switch Concordium from testnet to mainnet, with the same safety checks.
Register Validex's agent on mainnet under a real verified identity.
Set CCD prices from a live exchange rate or a Concordium stablecoin.
Let people on the website pay in CCD, which today's browser wallet does not support in the way we need.
Add monitoring and alerts before real money moves.
Host the founder verification page on our main site.

ROLLOUT

Step 1: Report fingerprints on mainnet. It is the smallest change and protects every existing customer.
Step 2: Verified agent checks and the founder verification page.
Step 3: CCD payments, after monitoring is in place.

GETTING THE FIRST USERS

Offer verification to Concordium builders and hackathon teams, who already have agents to register. Reach agent developers through the directories where agents discover paid services. Give verified founders a badge and a shareable report, so each one brings others to Validex.

HOW IT MAKES MONEY

Pay per check, from 5 to 35 US cents today.

WHAT WE ARE HONEST ABOUT

Testnet identities are not real verifications; real accountability starts on mainnet. A badge proves who controls an agent and its website, not that the business is good, which is why we show it next to the other checks. Network fees are a meaningful share of our cheapest check, so before launch we will adjust CCD pricing or record fingerprints in batches.
```

## Which Concordium components does your project use?

| Option | Tick? | Why |
|---|---|---|
| Agent Registry & Verified by Concordium badge | Yes | Validex and the founder's agent are registered and badged |
| x402 payments | Yes | CCD payments for checks |
| Sponsored transactions | Yes | We pay the buyer's network fee |
| Agent Registry MCP server | Yes | Used to build and check agent cards and registrations |
| Other | Yes | Write: "On-chain report fingerprints (Register Data) and the Concordium Browser Wallet" |
| Concordium ID / Verify and Access | No | We do not request identity proofs |
| Protocol-Level Tokens | No | Payments are in CCD only |
| A2A | No | Our agent cards use the A2A card format, but we do not do agent-to-agent messaging |

## Other links

| Field | Value |
|---|---|
| Repository | https://github.com/devfreeguy/validex/tree/staging |
| Live demo | https://test.validex.space |
| CCDExplorer | https://ccdexplorer.io/testnet/transaction/b86bdb0afa98aab285e8ba2999a4908ddc78619aca2057ee21d996a10d9987a7 |
| Demo video | add after upload |
