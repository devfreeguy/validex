// The node is mocked. Verification and signatures are the real package code,
// with throwaway keys generated here.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';
import {
  AccountAddress,
  buildBasicAccountSigner,
  CcdAmount,
  SequenceNumber,
  TransactionExpiry,
} from '@concordium/web-sdk';
import { Transaction } from '@concordium/web-sdk/transactions';
import { toConcordiumFacilitatorSigner } from '@x402/concordium';
import type { PaymentRequirements } from '@x402/core/types';
import { isNotFound, sendOnce, withRetry } from './chain.js';
import { NETWORK } from './config.js';
import { createFacilitator } from './facilitator.js';
import { createFacilitatorServer, guardRequirements } from './server.js';

const SPONSOR = '38bEAr1pVJKgekDtkHiMSfzRSEfY6c7WPdZNSsvWeajPPoETTE';
const PAY_TO = '3cHh9kain97a1MHQE7PAbxy53okgi8aSsqubgWwNSTkACFYKL9';
const PAYER = '4gft8UAY1EC9f1BgGje4ewJ9JozURyCB1zXCDS2xjMr6vJyhK3';
const OTHER = '4eVSLCH7iXThVzzLnquGukWM8dizcHkKRAR3NgJN1BgFCwtHLs';
const TX_HASH = 'ab'.repeat(32);

function throwawayKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const raw = (der: Buffer) => der.subarray(der.length - 32).toString('hex');
  return {
    signKey: raw(privateKey.export({ type: 'pkcs8', format: 'der' })),
    verifyKey: raw(publicKey.export({ type: 'spki', format: 'der' })),
  };
}

const payer = throwawayKey();
const sponsor = throwawayKey();

const requirements: PaymentRequirements = {
  scheme: 'exact',
  network: NETWORK,
  amount: '5000000',
  asset: 'CCD',
  payTo: PAY_TO,
  maxTimeoutSeconds: 300,
  extra: { feePayer: SPONSOR },
};

const chain = { nonce: 7n, balance: 100_000_000n, submitted: 0 };
let releaseFinalization: (() => void) | null = null;
let holdFinalization = false;

const signer: ReturnType<typeof toConcordiumFacilitatorSigner> = {
  ...toConcordiumFacilitatorSigner(
    SPONSOR,
    buildBasicAccountSigner(sponsor.signKey),
    { host: '127.0.0.1', port: 1, network: NETWORK },
  ),
  getAccountInfo: async () =>
    ({
      accountNonce: chain.nonce,
      accountAmount: CcdAmount.fromMicroCcd(chain.balance),
      accountThreshold: 1,
      accountCredentials: {
        0: {
          v: 0,
          value: {
            type: 'normal',
            contents: {
              credentialPublicKeys: {
                keys: {
                  0: { schemeId: 'Ed25519', verifyKey: payer.verifyKey },
                },
                threshold: 1,
              },
            },
          },
        },
      },
    }) as never,
  submitTransaction: async () => {
    chain.submitted += 1;
    return TX_HASH;
  },
  waitForFinalization: async (txHash) => {
    if (holdFinalization) {
      await new Promise<void>((resolve) => (releaseFinalization = resolve));
    }
    return {
      txHash,
      status: 'finalized',
      sender: PAYER,
      recipient: PAY_TO,
    };
  },
};

/** Builds and signs what a buyer would send, using the SDK directly. */
async function payment(
  change: { amount?: string; payTo?: string; sponsor?: string } = {},
) {
  const signable = Transaction.transfer({
    toAddress: AccountAddress.fromBase58(change.payTo ?? PAY_TO),
    amount: CcdAmount.fromMicroCcd(BigInt(change.amount ?? '5000000')),
  })
    .addMetadata({
      sender: AccountAddress.fromBase58(PAYER),
      nonce: SequenceNumber.create(7n),
      expiry: TransactionExpiry.fromEpochSeconds(
        Math.floor(Date.now() / 1000) + 290,
      ),
    })
    .addSponsor(AccountAddress.fromBase58(change.sponsor ?? SPONSOR))
    .build();
  const signed = await Transaction.sign(
    signable,
    buildBasicAccountSigner(payer.signKey),
  );
  const signedTransaction = JSON.parse(
    JSON.stringify(Transaction.toJSON(signed), (_, value) =>
      typeof value === 'bigint' ? Number(value) : value,
    ),
  );
  return {
    x402Version: 2,
    accepted: requirements,
    payload: { signedTransaction },
  };
}

const server = createFacilitatorServer({
  facilitator: createFacilitator(signer),
  payTo: PAY_TO,
  log: () => undefined,
});
let base = '';

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.close();
});
beforeEach(() => {
  chain.nonce = 7n;
  chain.balance = 100_000_000n;
  chain.submitted = 0;
  holdFinalization = false;
});

async function call(
  path: string,
  paymentPayload: unknown,
  needs = requirements,
) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    body: JSON.stringify({
      x402Version: 2,
      paymentPayload,
      paymentRequirements: needs,
    }),
  });
  return (await response.json()) as Record<string, unknown>;
}

test('advertises the sponsor as feePayer', async () => {
  const supported = (await (await fetch(`${base}/supported`)).json()) as {
    kinds: Array<{ network: string; extra: { feePayer: string } }>;
  };
  assert.equal(supported.kinds[0].network, NETWORK);
  assert.equal(supported.kinds[0].extra.feePayer, SPONSOR);
});

test('verifies and settles a correct payment', async () => {
  const signed = await payment();
  const verified = await call('/verify', signed);
  assert.equal(verified.isValid, true, String(verified.invalidReason));
  const settled = await call('/settle', signed);
  assert.equal(settled.success, true, String(settled.errorReason));
  assert.equal(settled.transaction, TX_HASH);
  assert.equal(chain.submitted, 1);
});

for (const [name, change, reason] of [
  ['a wrong amount', { amount: '4999999' }, /^amount_mismatch/],
  ['a wrong payTo', { payTo: OTHER }, /^recipient_mismatch/],
  ['another sponsor', { sponsor: OTHER }, /^sponsor_mismatch/],
] as const) {
  test(`rejects ${name} without submitting`, async () => {
    const signed = await payment(change);
    assert.match(String((await call('/verify', signed)).invalidReason), reason);
    assert.equal((await call('/settle', signed)).success, false);
    assert.equal(chain.submitted, 0);
  });
}

test('rejects a tampered transaction by its signature', async () => {
  const signed = await payment({ amount: '1' });
  signed.payload.signedTransaction.payload.amount = '5000000';
  assert.equal(
    (await call('/verify', signed)).invalidReason,
    'invalid_sender_signature',
  );
});

test('rejects a replay once the nonce has been used', async () => {
  const signed = await payment();
  chain.nonce = 8n;
  assert.equal(
    (await call('/settle', signed)).errorReason,
    'preflight_nonce_mismatch',
  );
  assert.equal(chain.submitted, 0);
});

test('rejects a copy sent while the first is still settling', async () => {
  const signed = await payment();
  holdFinalization = true;
  const first = call('/settle', signed);
  while (!releaseFinalization) await new Promise((r) => setTimeout(r, 10));
  const copy = await call('/settle', signed);
  assert.equal(copy.errorReason, 'payment_already_in_progress');
  (releaseFinalization as () => void)();
  releaseFinalization = null;
  assert.equal((await first).success, true);
  assert.equal(chain.submitted, 1);
});

test('refuses requirements for another payTo, asset or network', async () => {
  for (const [change, reason] of [
    [{ payTo: OTHER }, 'unexpected_pay_to'],
    [{ asset: 'USDR' }, 'unsupported_asset'],
    [
      { network: 'ccd:9dd9ca4d19e9393877d2c44b70f89acb' },
      'unsupported_network',
    ],
    [{ amount: '0' }, 'invalid_amount'],
    [{ maxTimeoutSeconds: 3600 }, 'timeout_too_long'],
  ] as const) {
    const needs = { ...requirements, ...change } as PaymentRequirements;
    assert.equal(guardRequirements(needs, PAY_TO), reason);
    const settled = await call('/settle', await payment(), needs);
    assert.equal(settled.errorReason, reason);
  }
  assert.equal(chain.submitted, 0);
});

const instant = { sleep: async () => undefined };
const notFound = Object.assign(new Error('x'), { code: 'NOT_FOUND' });
const badGateway = new Error('HTTP status code 502');

test('retries reads, but not a NOT_FOUND answer', async () => {
  let calls = 0;
  const value = await withRetry(async () => {
    calls += 1;
    if (calls < 3) throw badGateway;
    return 'ok';
  }, instant);
  assert.deepEqual([value, calls], ['ok', 3]);
  assert.equal(isNotFound(notFound), true);
  calls = 0;
  await assert.rejects(
    withRetry(async () => {
      calls += 1;
      throw notFound;
    }, instant),
  );
  assert.equal(calls, 1);
});

test('never sends a transaction twice', async () => {
  let sends = 0;
  let landed = false;
  const lookUp = async () => {
    if (!landed) throw notFound;
  };
  // The send fails after the node took the transaction.
  const hash = await sendOnce(
    TX_HASH,
    async (): Promise<string> => {
      sends += 1;
      landed = true;
      throw badGateway;
    },
    lookUp,
    instant,
  );
  assert.deepEqual([hash, sends], [TX_HASH, 1]);
  await assert.rejects(
    sendOnce(TX_HASH, async () => String((sends += 1)), lookUp, instant),
    /transaction_already_submitted/,
  );
  // The send fails and nothing landed: report it, do not resend.
  landed = false;
  await assert.rejects(
    sendOnce(
      TX_HASH,
      async (): Promise<string> => {
        sends += 1;
        throw badGateway;
      },
      lookUp,
      instant,
    ),
    /502/,
  );
  assert.equal(sends, 2);
});

test("returns the node's hash, not the locally computed one", async () => {
  const hash = await sendOnce(
    TX_HASH,
    async () => 'cd'.repeat(32),
    async () => {
      throw notFound;
    },
    instant,
  );
  assert.equal(hash, 'cd'.repeat(32));
});

test('retries NOT_FOUND while waiting for a transaction just sent', async () => {
  let calls = 0;
  await withRetry(
    async () => {
      calls += 1;
      if (calls < 2) throw notFound;
    },
    { ...instant, retryNotFound: true },
  );
  assert.equal(calls, 2);
});
