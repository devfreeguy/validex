/** Concordium testnet, the only network this service signs for. */
export const NETWORK = "ccd:4221332d34e1694168c2a0c0b3fd0f27";
export const GENESIS_HASH =
  "4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796";
export const ASSET = "CCD";
/** Longest expiry the sponsor will sign; matches the API's payment timeout. */
export const MAX_EXPIRY_SECONDS = 300;

export interface FacilitatorConfig {
  port: number;
  grpcHost: string;
  grpcPort: number;
  /** Exported key file of the sponsor account. Never logged. */
  sponsorKeyPath: string;
  /** The only account this facilitator will help to pay. */
  payTo: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): FacilitatorConfig {
  const required = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`${name} is required`);
    return value;
  };
  const endpoint =
    env.CONCORDIUM_GRPC_ENDPOINT || "grpc.testnet.concordium.com:20000";
  const separator = endpoint.lastIndexOf(":");
  return {
    port: Number(env.PORT || 3009),
    grpcHost: endpoint.slice(0, separator),
    grpcPort: Number(endpoint.slice(separator + 1)),
    sponsorKeyPath: required("CONCORDIUM_SPONSOR_KEY_PATH"),
    payTo: required("CONCORDIUM_PAYTO_ADDRESS"),
  };
}
