import { ExactConcordiumScheme } from "@x402/concordium/exact/facilitator";
import { x402Facilitator } from "@x402/core/facilitator";
import { MAX_EXPIRY_SECONDS, NETWORK } from "./config.js";

type SchemeSigner = ConstructorParameters<
  typeof ExactConcordiumScheme
>[0]["signer"];

export function createFacilitator(signer: SchemeSigner): x402Facilitator {
  return new x402Facilitator().register(
    NETWORK,
    new ExactConcordiumScheme({
      signer,
      requireFinalization: true,
      maxExpiryOffsetSeconds: MAX_EXPIRY_SECONDS,
    }),
  );
}
