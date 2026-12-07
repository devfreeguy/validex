'use client';

import { useState } from 'react';
import { useWallet } from '@txnlab/use-wallet-react';
import { ConcordiumBadge } from '@/components/concordium-badge';
import { createPaidApiClient } from '@/lib/x402-client';
import { network } from '@/lib/wallet-manager';
import type { AnalysisReport, ApiEnvelope } from '@/lib/report-types';
import {
  ActionButton,
  explorerUrl,
  ExternalLink,
  StepCard,
  type StepProps,
} from './shared';

/** The settlement transaction named in the x402 response header. */
function settlementId(header: unknown): string | null {
  try {
    const decoded = JSON.parse(atob(String(header))) as {
      transaction?: string;
    };
    return decoded.transaction ?? null;
  } catch {
    return null;
  }
}

export function DoneStep({ progress, busy, run }: StepProps) {
  const { activeAddress, isReady, signTransactions } = useWallet();
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [payment, setPayment] = useState<string | null>(null);
  const domain = new URL(progress.form.cardUrl).hostname;
  const agent = report?.validators.find(
    (v) => v.validatorId === 'concordium_agent',
  );

  function trustCheck() {
    run('Approve the payment in your wallet', async () => {
      const api = createPaidApiClient({
        address: activeAddress as string,
        signTransactions: (txns, indexesToSign) =>
          signTransactions(txns, indexesToSign),
      });
      const response = await api.post<ApiEnvelope<AnalysisReport>>(
        '/v1/validate/trust',
        { target: domain, refresh: true },
      );
      if (!response.data.success) {
        throw new Error(response.data.error ?? 'Validation failed.');
      }
      setReport(response.data.data);
      setPayment(settlementId(response.headers['payment-response']));
    });
  }

  return (
    <StepCard title="Your agent is verified">
      <ConcordiumBadge href={progress.badgeCheckUrl} className="w-56" />
      <p className="font-medium">
        Concordium testnet agent number {progress.tokenId}, badge{' '}
        <span className="break-all font-mono">{progress.badge}</span>
      </p>
      <p>
        Public badge check:{' '}
        <ExternalLink href={progress.badgeCheckUrl as string}>
          {progress.badgeCheckUrl}
        </ExternalLink>
      </p>
      <p>
        Registration:{' '}
        <ExternalLink href={explorerUrl(progress.registerTx as string)}>
          {progress.registerTx}
        </ExternalLink>
      </p>
      <p>
        Card hash update:{' '}
        <ExternalLink href={explorerUrl(progress.setUriTx as string)}>
          {progress.setUriTx}
        </ExternalLink>
      </p>

      <p className="text-muted-foreground">
        Run a Validex trust check on {domain}. It costs 0.05 USDC, paid from the
        Algorand wallet you connect at the top right.
      </p>
      <ActionButton
        busy={busy}
        label="Run a Validex trust check on your domain"
        disabled={!isReady || !activeAddress}
        onClick={trustCheck}
      />

      {report ? (
        <div className="rounded-2xl border border-border p-4">
          <p className="font-medium">
            {agent?.name}: {agent?.score ?? 'not scored'}
            {agent?.score !== null && agent ? ` of ${agent.maxScore}` : ''}
          </p>
          {agent?.evidence.map((item) => (
            <p key={item.statement} className="mt-1 text-muted-foreground">
              {item.statement}
            </p>
          ))}
          {payment ? (
            <p className="mt-2">
              Payment:{' '}
              <ExternalLink
                href={`https://lora.algokit.io/${network}/transaction/${payment}`}
              >
                {payment}
              </ExternalLink>
            </p>
          ) : null}
        </div>
      ) : null}
    </StepCard>
  );
}
