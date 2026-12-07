'use client';

import { sendRegistryCall } from '@/lib/concordium-wallet';
import { founderApi } from '@/lib/founder-api';
import { addBadgeToCard, sha256Hex } from '@/lib/founder-progress';
import {
  ActionButton,
  CardDownload,
  explorerUrl,
  ExternalLink,
  StepCard,
  type StepProps,
} from './shared';

export function BadgeStep({ progress, update, busy, run }: StepProps) {
  const account = progress.account as string;
  const agentUri = progress.form.cardUrl;

  function fetchBadge() {
    run('Finding your agent', async () => {
      const info = await founderApi.badge({
        account,
        agentUri,
        metadataHashHex: progress.cardHash as string,
      });
      const badgedCard = addBadgeToCard(
        progress.card as string,
        info.extension,
        info.registrations_entry,
      );
      update({
        tokenId: info.tokenId,
        badge: info.badge,
        badgeCheckUrl: info.badgeCheckUrl,
        badgedCard,
        badgedHash: await sha256Hex(badgedCard),
      });
    });
  }

  function checkHosting() {
    run('Checking the hosted file', async () => {
      const result = await founderApi.checkCard(
        agentUri,
        progress.badgedHash as string,
      );
      if (!result.match) throw new Error(result.message);
      update({ badgedHosted: true });
    });
  }

  function pinHash() {
    run(progress.setUriTx ? 'Waiting for finalization' : 'Sign in your wallet', async () => {
      let txHash = progress.setUriTx;
      if (!txHash) {
        const call = await founderApi.setUriPayload({
          account,
          agentUri,
          metadataHashHex: progress.badgedHash as string,
          tokenId: progress.tokenId as number,
        });
        txHash = await sendRegistryCall(account, call);
        update({ setUriTx: txHash });
      }
      const status = await founderApi.waitForFinalization(txHash);
      if (status === 'failed') {
        update({ setUriTx: undefined });
        throw new Error(`The update was rejected on chain: ${txHash}`);
      }
      if (status === 'pending') {
        throw new Error('Not finalized yet. Press the button to keep waiting.');
      }
      update({ done: true });
    });
  }

  return (
    <StepCard title="Add the Verified by Concordium badge">
      {!progress.badgedCard ? (
        <>
          <p className="text-muted-foreground">
            Your agent is registered. Next, its badge goes into your card.
          </p>
          <ActionButton busy={busy} label="Get my badge" onClick={fetchBadge} />
        </>
      ) : !progress.badgedHosted ? (
        <>
          <p>
            Agent number {progress.tokenId}, badge{' '}
            <span className="font-mono">{progress.badge}</span>. Replace the card
            on your site with this new one.
          </p>
          <CardDownload card={progress.badgedCard} url={agentUri} />
          <ActionButton
            busy={busy}
            label="I've uploaded the new card"
            onClick={checkHosting}
          />
        </>
      ) : (
        <>
          <p className="text-muted-foreground">
            The new card is live. Sign once more to record its hash on chain.
          </p>
          {progress.setUriTx ? (
            <p>
              Transaction:{' '}
              <ExternalLink href={explorerUrl(progress.setUriTx)}>
                {progress.setUriTx}
              </ExternalLink>
            </p>
          ) : null}
          <ActionButton
            busy={busy}
            label={progress.setUriTx ? 'Check again' : 'Sign with my wallet'}
            onClick={pinHash}
          />
        </>
      )}
    </StepCard>
  );
}
