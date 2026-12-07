'use client';

import { founderApi } from '@/lib/founder-api';
import { ActionButton, CardDownload, StepCard, type StepProps } from './shared';

export function HostStep({ progress, update, busy, run }: StepProps) {
  return (
    <StepCard title="Host your agent card">
      <CardDownload card={progress.card as string} url={progress.form.cardUrl} />
      <ActionButton
        busy={busy}
        label="I've uploaded it"
        onClick={() =>
          run('Checking the hosted file', async () => {
            const result = await founderApi.checkCard(
              progress.form.cardUrl,
              progress.cardHash as string,
            );
            if (!result.match) throw new Error(result.message);
            update({ cardHosted: true });
          })
        }
      />
    </StepCard>
  );
}
