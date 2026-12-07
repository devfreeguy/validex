'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { BadgeStep } from '@/components/verify/badge-step';
import { ConnectStep } from '@/components/verify/connect-step';
import { DescribeStep } from '@/components/verify/describe-step';
import { DoneStep } from '@/components/verify/done-step';
import { HostStep } from '@/components/verify/host-step';
import { RegisterStep } from '@/components/verify/register-step';
import { ErrorNote, StepIndicator } from '@/components/verify/shared';
import { errorMessage } from '@/lib/founder-api';
import {
  EMPTY_PROGRESS,
  loadProgress,
  saveProgress,
  type FounderProgress,
} from '@/lib/founder-progress';

const STEP_COMPONENTS = [
  ConnectStep,
  DescribeStep,
  HostStep,
  RegisterStep,
  BadgeStep,
  DoneStep,
];

function currentStep(p: FounderProgress): number {
  if (!p.account) return 0;
  if (!p.card) return 1;
  if (!p.cardHosted) return 2;
  if (!p.registered) return 3;
  if (!p.done) return 4;
  return 5;
}

// False on the server and during hydration, true after, so saved progress is
// only read in the browser.
const noop = () => () => {};
const useIsBrowser = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

function Flow() {
  const [progress, setProgress] = useState<FounderProgress>(loadProgress);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function update(patch: Partial<FounderProgress>) {
    setProgress((previous) => {
      const next = { ...previous, ...patch };
      saveProgress(next);
      return next;
    });
  }

  function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError(null);
    action()
      .catch((err: unknown) => setError(errorMessage(err)))
      .finally(() => setBusy(null));
  }

  const step = currentStep(progress);
  const Step = STEP_COMPONENTS[step];

  return (
    <>
      <StepIndicator current={step} />
      {progress.account ? (
        <p className="break-all text-center text-xs text-muted-foreground">
          Concordium account:{' '}
          <span className="font-mono">{progress.account}</span>
        </p>
      ) : null}
      <Step progress={progress} update={update} busy={busy} run={run} />
      {error ? <ErrorNote message={error} /> : null}
      {step > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-center text-muted-foreground"
          disabled={busy !== null}
          onClick={() => {
            update({ ...clearedProgress() });
            setError(null);
          }}
        >
          Start over
        </Button>
      ) : null}
    </>
  );
}

/** Every field reset, so a patch can clear the saved registration. */
function clearedProgress(): Partial<FounderProgress> {
  return {
    ...EMPTY_PROGRESS,
    account: undefined,
    card: undefined,
    cardHash: undefined,
    cardHosted: undefined,
    registerTx: undefined,
    registered: undefined,
    tokenId: undefined,
    badge: undefined,
    badgeCheckUrl: undefined,
    badgedCard: undefined,
    badgedHash: undefined,
    badgedHosted: undefined,
    setUriTx: undefined,
    done: undefined,
  };
}

export default function VerifyPage() {
  const isBrowser = useIsBrowser();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16">
        <div className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Get your agent verified
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-balance text-sm text-muted-foreground sm:text-base">
            Register your company&apos;s agent in the Concordium Agent Registry,
            host its card on your domain and earn the Verified by Concordium
            badge. Testnet only.
          </p>
        </div>
        {isBrowser ? <Flow /> : null}
      </main>
      <SiteFooter />
    </div>
  );
}
