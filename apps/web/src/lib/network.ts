// Concordium features exist on testnet only. A build that does not say
// "testnet" shows none of them.
export const isTestnet = process.env.NEXT_PUBLIC_NETWORK === 'testnet';
