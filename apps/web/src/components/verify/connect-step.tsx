'use client';

import { connectConcordiumWallet } from '@/lib/concordium-wallet';
import { ActionButton, StepCard, type StepProps } from './shared';

export function ConnectStep({ update, busy, run }: StepProps) {
  return (
    <StepCard title="Connect your Concordium wallet">
      <ul className="list-disc pl-5 text-muted-foreground">
        <li>
          The Concordium Wallet browser extension, set to testnet, with an
          account that has a Concordium ID and some test CCD.
        </li>
        <li>The ability to upload a file to your company website.</li>
      </ul>
      <p className="text-muted-foreground">
        You sign every transaction in your own wallet. Validex never sees your
        keys.
      </p>
      <ActionButton
        busy={busy}
        label="Connect wallet"
        onClick={() =>
          run('Waiting for the wallet', async () => {
            update({ account: await connectConcordiumWallet() });
          })
        }
      />
    </StepCard>
  );
}
