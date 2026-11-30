// Estimated fee of a 32-byte Register Data transaction on testnet. Nothing is sent.
import { AccountAddress, DataBlob, TransactionExpiry } from '@concordium/web-sdk';
import { Transaction } from '@concordium/web-sdk/transactions';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';
const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl(), { timeout: 30_000 });
const sender = AccountAddress.fromBase58('3TL4w5QnoRFYqyQYPDZ7CxiyqAxRH2Bj2sR69S9t2ehVzpsM9M');
const tx = Transaction.registerData({ data: new DataBlob(Buffer.alloc(32)) }).addMetadata({ sender, nonce: (await client.getNextAccountNonce(sender)).nonce, expiry: TransactionExpiry.futureMinutes(5) }).build();
const energy = Transaction.getEnergyCost(tx);
const p = await client.getBlockChainParameters();
const j = (v) => JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? String(x) : x));
console.log('energy', j(energy), 'microCcdPerEuro', j(p.microGTUPerEuro), 'euroPerEnergy', j(p.euroPerEnergy));
process.exit(0);
