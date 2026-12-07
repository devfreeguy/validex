'use client';

import { AlertCircle, Check, Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cardFileName } from '@/lib/founder-progress';
import type { FounderProgress } from '@/lib/founder-progress';
import { cn } from '@/lib/utils';

export interface StepProps {
  progress: FounderProgress;
  update: (patch: Partial<FounderProgress>) => void;
  busy: string | null;
  /** Runs an action, showing its label while it runs and any error after. */
  run: (label: string, action: () => Promise<void>) => void;
}

export const explorerUrl = (txHash: string) =>
  `https://ccdexplorer.io/testnet/transaction/${txHash}`;

const STEPS = [
  'Connect',
  'Describe',
  'Host',
  'Register',
  'Add badge',
  'Done',
];

export function StepIndicator({ current }: { current: number }) {
  return (
    <ol className="flex flex-wrap justify-center gap-2 text-xs">
      {STEPS.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? 'step' : undefined}
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-3 py-1',
            index === current
              ? 'border-primary text-foreground'
              : 'border-border text-muted-foreground',
          )}
        >
          {index < current ? (
            <Check className="h-3 w-3 text-success" />
          ) : (
            <span>{index + 1}</span>
          )}
          {label}
        </li>
      ))}
    </ol>
  );
}

export function StepCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {children}
      </CardContent>
    </Card>
  );
}

export function ActionButton({
  busy,
  label,
  disabled,
  onClick,
}: {
  busy: string | null;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      className="gap-2 self-start"
      disabled={disabled || busy !== null}
      onClick={onClick}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {busy ?? label}
    </Button>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

export function ExternalLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="break-all text-primary underline underline-offset-2"
    >
      {children}
    </a>
  );
}

/** Download of the exact card bytes, with hosting instructions. */
export function CardDownload({ card, url }: { card: string; url: string }) {
  const name = cardFileName(url);

  function download() {
    const href = URL.createObjectURL(
      new Blob([card], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = href;
    link.download = name;
    link.click();
    URL.revokeObjectURL(href);
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="gap-2 self-start"
        onClick={download}
      >
        <Download className="h-4 w-4" />
        Download {name}
      </Button>
      <p className="text-muted-foreground">
        Upload this file unchanged to this exact URL:{' '}
        <span className="break-all font-mono text-foreground">{url}</span>. Do
        not open and save it in an editor first: one changed byte changes its
        hash.
      </p>
    </>
  );
}
