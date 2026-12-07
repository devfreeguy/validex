// Pays one Validex endpoint with Concordium TESTNET CCD (PRD-04).
//
//   node scripts/concordium/pay.mjs [options]
//
//   --tier trust            endpoint to call (default trust)
//   --target stripe.com     domain to validate
//   --replay                after paying, send the same payment again
//   --case wrong-amount     sign one microCCD short; must be refused
//   --case wrong-payto      sign to another account; must be refused
//
// Set VALIDEX_PAYER_KEY_PATH to the payer's exported key file, which stays
// outside the repository and is never printed. VALIDEX_API_URL overrides the
// testnet deployment. Dependencies come from apps/facilitator.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(
  join(HERE, '..', '..', 'apps', 'facilitator', 'package.json'),
);
const load = (name) => import(pathToFileURL(require.resolve(name)).href);

const NETWORK = 'ccd:4221332d34e1694168c2a0c0b3fd0f27';
const API = process.env.VALIDEX_API_URL || 'https://testnet.validex.space';
// Public testnet addresses. The script refuses to pay anyone else.
const PAY_TO = '3cHh9kain97a1MHQE7PAbxy53okgi8aSsqubgWwNSTkACFYKL9';
// Only used as the wrong recipient in the wrong-payto case.
const OTHER = '4eVSLCH7iXThVzzLnquGukWM8dizcHkKRAR3NgJN1BgFCwtHLs';
const explorer = (hash) => `https://ccdexplorer.io/testnet/transaction/${hash}`;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const { values: options } = parseArgs({
  options: {
    tier: { type: 'string', default: 'trust' },
    target: { type: 'string', default: 'stripe.com' },
    case: { type: 'string' },
    replay: { type: 'boolean', default: false },
  },
});

const keyPath = process.env.VALIDEX_PAYER_KEY_PATH;
if (!keyPath) throw new Error('Set VALIDEX_PAYER_KEY_PATH');

const sdk = await load('@concordium/web-sdk');
const { ConcordiumGRPCNodeClient, credentials } = await load(
  '@concordium/web-sdk/nodejs',
);
const { ExactConcordiumScheme } = await load('@x402/concordium/exact/client');
const { decodePaymentRequiredHeader, encodePaymentSignatureHeader } =
  await load('@x402/core/http');

let wallet;
try {
  wallet = sdk.parseWallet(readFileSync(keyPath, 'utf8'));
} catch {
  throw new Error(`Cannot load the payer key file at ${keyPath}`);
}
const payer = wallet.value.address;
const node = new ConcordiumGRPCNodeClient(
  'grpc.testnet.concordium.com',
  20000,
  credentials.createSsl(),
);

async function read(call) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await call();
    } catch (error) {
      if (attempt >= 5) throw error;
      await pause(1000 * attempt);
    }
  }
}

const balance = (address) =>
  read(async () => {
    const info = await node.getAccountInfo(
      sdk.AccountAddress.fromBase58(address),
    );
    return BigInt(info.accountAmount.microCcdAmount);
  });
const ccd = (micro) => `${Number(micro) / 1e6} CCD`;

const url = `${API}/v1/validate/${options.tier}`;
const request = (headers = {}) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ target: options.target, refresh: true }),
  });

const challenge = await request();
if (challenge.status !== 402) {
  throw new Error(`Expected 402, got ${challenge.status}`);
}
const required = decodePaymentRequiredHeader(
  challenge.headers.get('payment-required'),
);
const offer = required.accepts.find((entry) => entry.network === NETWORK);
if (!offer) throw new Error('The endpoint does not offer Concordium testnet');
if (offer.payTo !== PAY_TO || offer.asset !== 'CCD') {
  throw new Error(`Unexpected offer: ${offer.asset} to ${offer.payTo}`);
}
console.log(
  `402 offers: ${required.accepts.map((entry) => entry.network).join(', ')}`,
);
console.log(
  `price ${ccd(offer.amount)} to ${offer.payTo}, sponsor ${offer.extra.feePayer}`,
);

const accounts = { payer, payTo: offer.payTo, sponsor: offer.extra.feePayer };
const balances = async () =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(accounts).map(async ([role, address]) => [
        role,
        await balance(address),
      ]),
    ),
  );
const show = (label, now) =>
  console.log(
    `${label}: ${Object.entries(now)
      .map(([role, micro]) => `${role} ${ccd(micro)}`)
      .join(', ')}`,
  );
const before = await balances();
show('before', before);

const toSign = {
  ...offer,
  ...(options.case === 'wrong-amount'
    ? { amount: String(BigInt(offer.amount) - 1n) }
    : {}),
  ...(options.case === 'wrong-payto' ? { payTo: OTHER } : {}),
};
const scheme = new ExactConcordiumScheme({
  accountAddress: sdk.AccountAddress.fromBase58(payer),
  signer: sdk.buildAccountSigner(wallet),
});
const { payload } = await read(() => scheme.createPaymentPayload(2, toSign));
const header = encodePaymentSignatureHeader({
  x402Version: 2,
  resource: required.resource,
  accepted: offer,
  payload,
});

const paid = await request({ 'payment-signature': header });
const body = await paid.json();

if (options.case) {
  await pause(15000);
  const after = await balances();
  show('after', after);
  const unchanged = Object.keys(after).every((k) => after[k] === before[k]);
  console.log(`${options.case}: HTTP ${paid.status} ${JSON.stringify(body)}`);
  console.log(`balances unchanged: ${unchanged}`);
  process.exit(paid.status === 402 && unchanged ? 0 : 1);
}

if (paid.status !== 201) {
  console.log(`payment failed: HTTP ${paid.status} ${JSON.stringify(body)}`);
  process.exit(1);
}
const txHash = paid.headers.get('x-payment-tx-id');
const report = body.data ?? body;
const id = report.meta.analysisId;
console.log(`paid: HTTP ${paid.status}`);
console.log(
  `report ${id}: ${report.company.domain} score ${report.summary.score} grade ${report.summary.grade}`,
);
console.log(`settlement ${explorer(txHash)}`);

const settled = await read(() =>
  node.getBlockItemStatus(sdk.TransactionHash.fromHexString(txHash)),
);
const summary = settled.outcome.summary;
console.log(
  `on chain: ${settled.status} ${summary.transactionType}, sender ${summary.sender.address}, ` +
    `amount ${ccd(summary.transfer.amount.microCcdAmount)} to ${summary.transfer.to.address}, ` +
    `fee ${ccd(summary.cost)}, sponsor ${JSON.stringify(summary.sponsor, (_, v) =>
      typeof v === 'bigint' ? Number(v) : v,
    )}`,
);

const after = await balances();
show('after', after);

if (options.replay) {
  const replayed = await request({ 'payment-signature': header });
  const answer = await replayed.json();
  await pause(15000);
  const later = await balances();
  console.log(`replay: HTTP ${replayed.status} ${JSON.stringify(answer)}`);
  console.log(
    `balances unchanged by replay: ${Object.keys(later).every((k) => later[k] === after[k])}`,
  );
}

let anchor;
for (let attempt = 0; attempt < 30; attempt += 1) {
  const stored = await (await fetch(`${API}/v1/validate/${id}`)).json();
  anchor = (stored.data ?? stored).meta.anchor;
  if (anchor?.status === 'finalized' || anchor?.status === 'failed') break;
  await pause(5000);
}
console.log(
  `anchor: ${anchor?.status ?? 'none'} ${anchor?.txHash ? explorer(anchor.txHash) : ''}`,
);
const verify = await (await fetch(`${API}/v1/validate/${id}/verify`)).json();
console.log(`verify: ${JSON.stringify(verify)}`);
