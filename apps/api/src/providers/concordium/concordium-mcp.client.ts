import { Injectable } from '@nestjs/common';
import axios from 'axios';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { CONCORDIUM_NETWORK } from './concordium.constants';

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_MESSAGE_LENGTH = 300;

/** The registry refused the call, or could not be used. Safe to show. */
export class McpError extends Error {}

interface McpResponse {
  result?: { isError?: boolean; content?: Array<{ text?: string }> };
  error?: { message?: string };
}

/**
 * JSON-RPC `tools/call` against the Concordium Agent Registry MCP server,
 * testnet only. Unlike the cached providers it throws, so a caller can show
 * the founder why a builder refused their input.
 */
@Injectable()
export class ConcordiumMcpClient {
  constructor(private readonly config: ConcordiumConfigService) {}

  async call(
    name: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    let data: McpResponse;
    try {
      const response = await axios.post<McpResponse>(
        `${this.config.registryUrl}/mcp`,
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name,
            arguments: { ...args, network: CONCORDIUM_NETWORK },
          },
        },
        { timeout: REQUEST_TIMEOUT_MS },
      );
      data = response.data;
    } catch {
      throw new McpError('The Concordium Agent Registry could not be reached.');
    }

    const text = data.result?.content?.[0]?.text;
    if (!data.result || data.result.isError || !text) {
      const detail = text ?? data.error?.message ?? 'no answer';
      throw new McpError(
        `${name} failed: ${detail.slice(0, MAX_MESSAGE_LENGTH)}`,
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new McpError(`${name} returned an unreadable answer.`);
    }
    if (typeof parsed !== 'object' || parsed === null) {
      throw new McpError(`${name} found nothing.`);
    }
    const result = parsed as Record<string, unknown>;
    if (result.network !== undefined && result.network !== CONCORDIUM_NETWORK) {
      throw new McpError(`${name} answered for the wrong network.`);
    }
    return result;
  }
}
