'use client';

import { sendRegistryCall } from '@/lib/concordium-wallet';
import { founderApi } from '@/lib/founder-api';
import {
  ActionButton,
  explorerUrl,
  ExternalLink,
  StepCard,
  type StepProps,
} from './shared';

export function RegisterStep({ progress, update, busy, run }: StepProps) {
  const account = progress.account as string;

  function register() {
    run(progress.registerTx ? 'Waiting for finalization' : 'Sign in your wallet', async () => {
      // A hash that is already saved is only waited for, never sent again.
      let txHash = progress.registerTx;
      if (!txHash) {
        const call = await founderApi.registerPayload({
          account,
          agentUri: progress.form.cardUrl,
          metadataHashHex: progress.cardHash as string,
        });
        txHash = await sendRegistryCall(account, call);
        update({ registerTx: txHash });
      }
      const status = await founderApi.waitForFinalization(txHash);
      if (status === 'failed') {
        update({ registerTx: undefined });
        throw new Error(`The registration was rejected on chain: ${txHash}`);
      }
      if (status === 'pending') {
        throw new Error('Not finalized yet. Press the button to keep waiting.');
      }
      update({ registered: true });
    });
  }

  return (
    <StepCard title="Register your agent">
      <p className="text-muted-foreground">
        Your wallet signs a call to the Concordium testnet Agent Registry. It
        records your card URL and its hash, and the fee comes from your account.
      </p>
      {progress.registerTx ? (
        <p>
          Transaction:{' '}
          <ExternalLink href={explorerUrl(progress.registerTx)}>
            {progress.registerTx}
          </ExternalLink>
        </p>
      ) : null}
      <ActionButton
        busy={busy}
        label={progress.registerTx ? 'Check again' : 'Register with my wallet'}
        onClick={register}
      />
    </StepCard>
  );
}
