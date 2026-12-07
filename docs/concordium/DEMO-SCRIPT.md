# Demo video script (target 2 min 40 s)

Read the lines aloud, or put them on screen as captions.

## Before recording

- Open tabs: https://test.validex.space, its `/app` and `/verify` pages, and the founder badge check from `EVIDENCE.md`.
- Connect Pera (testnet) on `test.validex.space`.
- In a terminal at the repository root, set `VALIDEX_PAYER_KEY_PATH` before you start recording.
- Check the Netlify site is up. Hide bookmarks, notifications and anything private.

## Scenes

| Time | Screen | Say |
|---|---|---|
| 0:00 | Home page | "Anyone can claim to run a company's AI agent, and a trust report can be edited after the fact. Validex checks startups from their URL, and uses Concordium to fix both." |
| 0:20 | `/app`: Trust check on `splendid-marigold-6decdf.netlify.app`, approve in Pera | "This site hosts an agent registered on Concordium." |
| 0:40 | The report and badge | "Validex finds it, checks the card against the hash on chain, and shows it is verified. The overall score is low because this is an empty test site: a badge says who controls the agent, not that the company is good." |
| 1:00 | Terminal: `node scripts/concordium/pay.mjs --tier trust --target splendid-marigold-6decdf.netlify.app` | "Agents pay in CCD over x402. Our facilitator pays the fee, so the buyer pays only the price." |
| 1:30 | The settlement, then the anchor, on CCDExplorer | "Here is the payment. And here is the report's hash, written to chain." |
| 1:50 | The `verify` output in the terminal | "Anyone can check for free that the report has not changed." |
| 2:00 | `/verify`: connect the wallet, fill the form, build the card | "Founders can earn the badge too. Describe the agent, host the card on your domain, and sign in your own wallet. We never see your keys." |
| 2:25 | Founder badge check page | "This one was registered through that page." |
| 2:35 | Home page | "Validex: check any startup, with proof. Testnet today, with a written plan for mainnet." |

The terminal prints the explorer links used at 1:30. If the video runs long, shorten the form filling.
