// Concordium Browser Wallet, testnet only. Separate from the Algorand
// wallet-manager. The SDK is loaded on first use so it never runs on the server.
import type { BuiltCall } from '@/lib/founder-api';

const TESTNET_GENESIS_HASH =
  '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';

async function provider() {
  const { detectConcordiumProvider } = await import(
    '@concordium/browser-wallet-api-helpers'
  );
  try {
    return await detectConcordiumProvider();
  } catch {
    throw new Error(
      'The Concordium Wallet extension was not found. Install it, then reload this page.',
    );
  }
}

async function assertTestnet(wallet: Awaited<ReturnType<typeof provider>>) {
  const chain = await wallet.getSelectedChain();
  if (chain !== TESTNET_GENESIS_HASH) {
    throw new Error('Switch the Concordium Wallet to testnet, then try again.');
  }
}

export async function connectConcordiumWallet(): Promise<string> {
  const wallet = await provider();
  const accounts = await wallet.requestAccounts();
  if (!accounts[0]) {
    throw new Error('The wallet did not share an account.');
  }
  await assertTestnet(wallet);
  return accounts[0];
}

/** Asks the wallet to sign and submit one registry call. Returns the hash. */
export async function sendRegistryCall(
  account: string,
  call: BuiltCall,
): Promise<string> {
  const wallet = await provider();
  const accounts = await wallet.requestAccounts();
  if (!accounts.includes(account)) {
    throw new Error(`Select the account ${account} in the wallet.`);
  }
  await assertTestnet(wallet);

  const {
    AccountTransactionType,
    CcdAmount,
    ContractAddress,
    Energy,
    ReceiveName,
  } = await import('@concordium/web-sdk');

  return wallet.sendTransaction(
    account,
    AccountTransactionType.Update,
    {
      amount: CcdAmount.zero(),
      address: ContractAddress.create(
        call.contract_address.index,
        call.contract_address.subindex,
      ),
      receiveName: ReceiveName.fromString(call.receive_name),
      maxContractExecutionEnergy: Energy.create(call.suggested_energy),
    },
    call.parameter_json,
    call.schema.base64,
    call.schema.version,
  );
}
