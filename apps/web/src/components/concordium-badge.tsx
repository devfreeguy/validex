import Image from 'next/image';
import badgeDark from '@assets/badges/concordium-badge-dark.svg';
import badgeLight from '@assets/badges/concordium-badge-light.svg';
import { cn } from '@/lib/utils';

/**
 * The "Verified by Concordium" badge, linking to the public badge check. The
 * light badge is shown in dark mode and the dark badge in light mode.
 */
export function ConcordiumBadge({
  href,
  className,
}: {
  href?: string;
  className?: string;
}) {
  const images = (
    <>
      <Image
        src={badgeDark}
        alt="Verified by Concordium"
        className="h-auto w-full dark:hidden"
      />
      <Image
        src={badgeLight}
        alt="Verified by Concordium"
        className="hidden h-auto w-full dark:block"
      />
    </>
  );
  const classes = cn('block w-44 shrink-0', className);

  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={classes}>
      {images}
    </a>
  ) : (
    <span className={classes}>{images}</span>
  );
}
