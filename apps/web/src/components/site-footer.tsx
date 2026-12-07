import Image from 'next/image';

// Validex's Concordium agent badge. A testnet badge, so it is shown only on a
// testnet build.
const AGENT_BADGE =
  process.env.NEXT_PUBLIC_VALIDEX_AGENT_BADGE || 'JyP9WqB42dAnexAd7SZxc';
const BADGE_CHECK_URL =
  process.env.NEXT_PUBLIC_NETWORK === 'testnet' && AGENT_BADGE
    ? `https://agent-registry-mcp.concordium.com/v1/check-badge/${AGENT_BADGE}?network=testnet`
    : null;

export function SiteFooter() {
  return (
    <footer className="border-t border-border py-6 text-xs text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
        <div className="flex items-center gap-2">
          <Image
            src="/algorand.svg"
            alt="Algorand"
            width={16}
            height={16}
            className="h-4 w-4 shrink-0"
          />
          <span>Built for the x402 Global Challenge</span>
        </div>
        {BADGE_CHECK_URL && (
          <a
            href={BADGE_CHECK_URL}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Verified by Concordium
          </a>
        )}
        <p>© {new Date().getFullYear()} Validex. All rights reserved.</p>
      </div>
    </footer>
  );
}
