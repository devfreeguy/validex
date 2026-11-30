// PRD-00 item 4: @x402/concordium against @x402/core 2.24, on testnet.
// Reads chain state only. settle() is never called, so nothing is broadcast.
// Sender and sponsor keys are random throwaways, so signatures must be rejected.
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { AccountAddress, buildBasicAccountSigner } from '@concordium/web-sdk';
import { x402ResourceServer } from '@x402/core/server';
import { x402Facilitator } from '@x402/core/facilitator';
import { x402Client } from '@x402/core/client';
import * as ccd from '@x402/concordium';
import { ExactConcordiumScheme as ClientScheme } from '@x402/concordium/exact/client';
import { ExactConcordiumScheme as ServerScheme } from '@x402/concordium/exact/server';
import { ExactConcordiumScheme as FacilitatorScheme } from '@x402/concordium/exact/facilitator';

const show = (label, v) =>
  console.log(`\n## ${label}\n`, JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? `${x}n` : x), 1));

const NET = ccd.CONCORDIUM_TESTNET_CAIP2;
show('constants', {
  NET,
  grpc: ccd.CONCORDIUM_TESTNET_GRPC,
  explorer: ccd.getExplorerTxUrl(NET, '<hash>'),
  defaultAsset: ccd.getDefaultAsset(NET),
  rootExports: Object.keys(ccd),
});

// Public testnet accounts, used only as addresses.
const sender = '3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M';
const payTo = '3ofDMxgCe2jRH3jcxJ3ZAzWLJqJck6WoXgUcZqcx8Tj5QU2epf';
const sponsor = '36bpBdY5PPqSMTBSSsbey6Xb9GpabrU86XtpyE5y8n8p8NzW8Z';
const throwaway = () => randomBytes(32).toString('hex');

const [host, port] = ccd.parseGrpcUrl(ccd.getConcordiumGrpcUrl(NET));
const facilitatorSigner = ccd.toConcordiumFacilitatorSigner(sponsor, throwaway(), {
  host,
  port,
  useTls: true,
  network: NET,
});
const facilitator = new x402Facilitator().register(NET, new FacilitatorScheme({ signer: facilitatorSigner }));
const localCcd = {
  getSupported: async () => facilitator.getSupported(),
  verify: (p, r) => facilitator.verify(p, r),
  settle: async () => {
    throw new Error('settle is disabled in this spike');
  },
};
show('facilitator /supported', facilitator.getSupported());

// Coexistence with Algorand on one server. The Algorand facilitator is a stub.
const apiRequire = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const { ExactAvmScheme } = apiRequire('@x402/avm/exact/server');
const AVM = 'algorand:SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=';
const stubAvm = {
  getSupported: async () => ({
    kinds: [{ x402Version: 2, scheme: 'exact', network: AVM, extra: { feePayer: 'STUB' } }],
    extensions: [],
    signers: {},
  }),
};
const server = new x402ResourceServer([stubAvm, localCcd])
  .register(AVM, new ExactAvmScheme())
  .register(NET, new ServerScheme());
await server.initialize();

const [requirements] = await server.buildPaymentRequirements({
  scheme: 'exact',
  network: NET,
  payTo,
  maxTimeoutSeconds: 300,
  price: { asset: 'CCD', amount: '1000000' },
  extra: { tag: 'spike' },
});
const [avmRequirements] = await server.buildPaymentRequirements({
  scheme: 'exact',
  network: AVM,
  payTo: 'STUBADDRESS',
  maxTimeoutSeconds: 300,
  price: { asset: '10458941', amount: '50000' },
});
show('ccd requirements', requirements);
show('avm requirements (stub facilitator)', avmRequirements);
const required = await server.createPaymentRequiredResponse(
  [avmRequirements, requirements],
  { url: 'https://example.com/paid', description: 'spike' },
  'Payment required',
);
show('PaymentRequired', required);

const [usd] = await server.buildPaymentRequirements({ scheme: 'exact', network: NET, payTo, price: '$0.05' });
show('money price resolves to', usd);

const clientScheme = new ClientScheme({
  accountAddress: AccountAddress.fromBase58(sender),
  signer: buildBasicAccountSigner(throwaway()),
});
const ccdOnly = { ...required, accepts: [requirements] };
for (const [label, config] of [
  ['default spendControls', { schemes: [{ network: 'ccd:*', client: clientScheme }] }],
  ['spendControls false', { schemes: [{ network: 'ccd:*', client: clientScheme }], spendControls: false }],
]) {
  try {
    const client = x402Client.fromConfig(config);
    const payload = await client.createPaymentPayload(ccdOnly);
    const now = Math.floor(Date.now() / 1000);
    show(`client payload (${label})`, {
      payload,
      expiresInSeconds: Number(payload.payload.signedTransaction.header.expiry) - now,
    });
    const match = server.findMatchingRequirements(required.accepts, payload);
    show('findMatchingRequirements picks', match?.network);
    show('facilitator verify (throwaway key)', await server.verifyPayment(payload, requirements));
  } catch (e) {
    console.log(`\n## ${label} threw\n`, e.message);
  }
}
process.exit(0);
