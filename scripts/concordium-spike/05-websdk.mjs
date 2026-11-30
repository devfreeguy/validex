// PRD-00 item 5 (and PLT part of item 4): @concordium/web-sdk on testnet.
// Read-only: nothing here is broadcast. Signing uses a throwaway random key.
import { randomBytes } from 'node:crypto';
import {
  AccountAddress,
  DataBlob,
  TransactionExpiry,
  TransactionHash,
  TokenId,
  buildBasicAccountSigner,
  buildAccountSigner,
  parseWallet,
} from '@concordium/web-sdk';
import { Transaction } from '@concordium/web-sdk/transactions';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

const show = (label, v) =>
  console.log(
    `\n## ${label}\n`,
    JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? `${x}n` : x))?.slice(0, 2000),
  );

const client = new ConcordiumGRPCNodeClient(
  'grpc.testnet.concordium.com',
  20000,
  credentials.createSsl(),
  { timeout: 30_000 },
);

const status = await client.getConsensusStatus();
show('genesis / protocol', {
  genesis: String(status.genesisBlock),
  protocolVersion: String(status.protocolVersion),
  lastFinalizedHeight: String(status.lastFinalizedBlockHeight),
});

// A public testnet account (owner of the sample badge).
const sender = AccountAddress.fromBase58('3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M');
const { nonce, allFinal } = await client.getNextAccountNonce(sender);
show('nonce', { nonce: String(nonce.value ?? nonce), allFinal });

// Build and sign Register Data locally. Not sent.
const data = randomBytes(32);
const signable = Transaction.registerData({ data: new DataBlob(data) })
  .addMetadata({ sender, nonce, expiry: TransactionExpiry.futureMinutes(5) })
  .build();
const signer = buildBasicAccountSigner(randomBytes(32).toString('hex'));
const finalized = await Transaction.signAndFinalize(signable, signer);
show('built register data tx', {
  hash: String(TransactionHash.fromBuffer?.(Transaction.getAccountTransactionHash(finalized)) ?? Buffer.from(Transaction.getAccountTransactionHash(finalized)).toString('hex')),
  json: Transaction.toJSON(signable),
});

for (const size of [256, 257]) {
  try {
    new DataBlob(Buffer.alloc(size));
    console.log(`DataBlob(${size}) ok`);
  } catch (e) {
    console.log(`DataBlob(${size}) throws: ${e.message}`);
  }
}

// Synthetic wallet export with a random key, to confirm the parsed shape.
const key = randomBytes(32).toString('hex');
const exported = JSON.stringify({
  type: 'concordium-browser-wallet-account',
  v: 0,
  environment: 'testnet',
  value: {
    address: AccountAddress.toBase58(sender),
    credentials: { 0: 'aa'.repeat(48) },
    accountKeys: {
      keys: { 0: { keys: { 0: { signKey: key, verifyKey: 'bb'.repeat(32) } }, threshold: 1 } },
      threshold: 1,
    },
  },
});
const wallet = parseWallet(exported);
const walletSigner = buildAccountSigner(wallet);
const signable2 = Transaction.registerData({ data: new DataBlob(data) })
  .addMetadata({ sender, nonce, expiry: TransactionExpiry.futureMinutes(5) })
  .build();
await Transaction.signAndFinalize(signable2, walletSigner);
show('synthetic wallet export signs', { signatureCount: walletSigner.getSignatureCount() });

// Read a finalized Register Data transaction back by hash. The hash was taken
// from the CCDScan testnet GraphQL API (scanning blocks over gRPC hits the
// public node rate limit, HTTP 429).
const found = process.argv[2] ?? 'a9f2a1df942ca977515b4142379d233b7d4da007a81715dfa6b28ce647035f93';
if (found) {
  const hex = String(found);
  const st = await client.getBlockItemStatus(TransactionHash.fromHexString(hex));
  show('getBlockItemStatus', st);
  const summary = st.outcome?.summary;
  const blob = summary?.dataRegistered?.data;
  show('read back', {
    status: st.status,
    blockHash: String(st.outcome?.blockHash),
    dataType: blob?.constructor?.name,
    dataHex: blob?.toString(),
    sender: String(summary?.sender),
    costMicroCcd: summary?.cost,
    energy: summary?.energyCost,
  });
  const waited = await client.waitForTransactionFinalization(TransactionHash.fromHexString(hex), 20_000);
  show('waitForTransactionFinalization', { blockHash: String(waited.blockHash), type: waited.summary.transactionType });
  const info = await client.getBlockInfo(st.outcome.blockHash);
  show('block time', { time: info.blockSlotTime, height: String(info.blockHeight.value ?? info.blockHeight) });
}
try {
  const st = await client.getBlockItemStatus(TransactionHash.fromHexString('11'.repeat(32)));
  show('unknown hash', st);
} catch (e) {
  console.log('unknown hash throws:', e.code, e.message.slice(0, 200));
}

// Protocol-level tokens on testnet.
const ids = [];
for await (const id of client.getTokenList()) ids.push(String(id));
show('PLT count', { count: ids.length, ids });
for (const id of ids.filter((i) => /usd|eur|ccd/i.test(i))) {
  const info = await client.getTokenInfo(TokenId.fromString(id));
  const s = info.state;
  show(`token ${id}`, {
    decimals: s.decimals,
    issuer: s.moduleState && Object.keys(s.moduleState),
    totalSupply: String(s.totalSupply),
  });
}
process.exit(0);
