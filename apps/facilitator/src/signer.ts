import { readFileSync } from "node:fs";
import {
  AccountAddress,
  buildAccountSigner,
  parseWallet,
  TransactionHash,
} from "@concordium/web-sdk";
import {
  ConcordiumGRPCNodeClient,
  credentials,
} from "@concordium/web-sdk/nodejs";
import { Transaction } from "@concordium/web-sdk/transactions";
import { toConcordiumFacilitatorSigner } from "@x402/concordium";
import { sendOnce, withRetry } from "./chain.js";
import { GENESIS_HASH, NETWORK, type FacilitatorConfig } from "./config.js";

type Signer = ReturnType<typeof toConcordiumFacilitatorSigner>;

/** Reads the sponsor key file. Errors never carry any of its contents. */
function loadSponsor(path: string) {
  try {
    const wallet = parseWallet(readFileSync(path, "utf8"));
    return {
      address: wallet.value.address,
      accountSigner: buildAccountSigner(wallet),
    };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new Error(
      `Cannot load the sponsor key file at ${path}${code ? ` (${code})` : ""}`,
    );
  }
}

export async function createSponsorSigner(
  config: FacilitatorConfig,
): Promise<Signer> {
  const sponsor = loadSponsor(config.sponsorKeyPath);
  if (sponsor.address === config.payTo) {
    throw new Error("The sponsor and payTo accounts must be different");
  }
  const client = new ConcordiumGRPCNodeClient(
    config.grpcHost,
    config.grpcPort,
    credentials.createSsl(),
  );

  const status = await withRetry(() => client.getConsensusStatus());
  if (status.genesisBlock.toString() !== GENESIS_HASH) {
    throw new Error("The configured node is not Concordium testnet");
  }
  await withRetry(() =>
    client.getAccountInfo(AccountAddress.fromBase58(sponsor.address)),
  );

  const base = toConcordiumFacilitatorSigner(
    sponsor.address,
    sponsor.accountSigner,
    { host: config.grpcHost, port: config.grpcPort, network: NETWORK },
  );

  return {
    ...base,
    getAccountInfo: (address) => withRetry(() => base.getAccountInfo(address)),
    submitTransaction: async (signedTxJSON) => {
      const transaction = Transaction.finalize(
        Transaction.signableFromJSON(signedTxJSON),
      );
      const hash = Buffer.from(
        Transaction.getAccountTransactionHash(transaction),
      ).toString("hex");
      return sendOnce(
        hash,
        () => client.sendTransaction(transaction),
        () => client.getBlockItemStatus(TransactionHash.fromHexString(hash)),
      );
    },
    waitForFinalization: (txHash, timeoutMs) =>
      withRetry(() => base.waitForFinalization(txHash, timeoutMs), {
        attempts: 3,
        baseDelayMs: 1000,
      }),
  };
}
