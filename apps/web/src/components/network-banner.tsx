import Image from 'next/image';
import { isTestnet } from '@/lib/network';

/** The chains Validex runs on: their logos and one line of text. */
export function NetworkBanner({
  concordiumLogo,
}: {
  /** The mark that reads against this background. */
  concordiumLogo: '/concordium.svg' | '/concordium-nova.svg';
}) {
  return (
    <>
      <Image
        src="/algorand.svg"
        alt="Algorand"
        width={16}
        height={16}
        className="h-4 w-4 shrink-0"
      />
      {isTestnet ? (
        <Image
          src={concordiumLogo}
          alt="Concordium"
          width={16}
          height={16}
          className="h-4 w-4 shrink-0"
        />
      ) : null}
      <span>
        {isTestnet ? 'Built on Algorand and Concordium' : 'Built on Algorand'}
      </span>
    </>
  );
}
