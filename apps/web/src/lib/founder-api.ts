import axios from 'axios';
import type { SmartContractParameters } from '@concordium/browser-wallet-api-helpers';
import { API_URL } from '@/lib/x402-client';

export interface BuiltCard {
  agent_card_json: string;
  metadata_hash_hex: string;
}

export interface CardCheck {
  match: boolean;
  servedSha256: string | null;
  message: string;
}

export interface BuiltCall {
  contract_address: { index: number; subindex: number };
  receive_name: string;
  parameter_json: SmartContractParameters;
  suggested_energy: number;
  schema: { base64: string; version?: number };
}

export interface BadgeInfo {
  tokenId: number;
  badge: string;
  badgeCheckUrl: string;
  extension: { uri: string };
  registrations_entry: unknown;
}

export type TransactionState = 'pending' | 'finalized' | 'failed';

export function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const message = (err.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string') return message;
  }
  if (err instanceof Error) return err.message;
  // Wallet extensions often reject with a plain string.
  return typeof err === 'string' ? err : 'Something went wrong.';
}

const client = axios.create({ baseURL: `${API_URL}/v1/concordium` });

async function post<T>(path: string, body: object): Promise<T> {
  const { data } = await client.post<{ data: T }>(path, body);
  return data.data;
}

export const founderApi = {
  agentCard: (body: {
    account: string;
    name: string;
    description: string;
    agentUri: string;
    skills: Array<{ name: string; description: string }>;
    services: Record<string, string>;
  }) => post<BuiltCard>('/agent-card', body),
  checkCard: (url: string, expectedHashHex: string) =>
    post<CardCheck>('/agent-card/check', { url, expectedHashHex }),
  registerPayload: (body: {
    account: string;
    agentUri: string;
    metadataHashHex: string;
  }) => post<BuiltCall>('/register-payload', body),
  badge: (body: {
    account: string;
    agentUri: string;
    metadataHashHex: string;
  }) => post<BadgeInfo>('/badge', body),
  setUriPayload: (body: {
    account: string;
    agentUri: string;
    metadataHashHex: string;
    tokenId: number;
  }) => post<BuiltCall>('/set-uri-payload', body),
  async waitForFinalization(txHash: string): Promise<TransactionState> {
    // About three minutes at one request every five seconds.
    for (let attempt = 0; attempt < 36; attempt++) {
      try {
        const { data } = await client.get<{
          data: { status: TransactionState };
        }>(`/transaction/${txHash}`);
        if (data.data.status !== 'pending') return data.data.status;
      } catch (err) {
        // The public node drops requests now and then. Keep waiting.
        if (axios.isAxiosError(err) && err.response?.status === 429) throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    return 'pending';
  },
};
