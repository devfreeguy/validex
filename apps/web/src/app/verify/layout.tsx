import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isTestnet } from '@/lib/network';

export const metadata: Metadata = {
  title: 'Get verified - Validex',
  description:
    'Register your agent in the Concordium Agent Registry. Testnet only.',
};

export default function VerifyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isTestnet) notFound();
  return children;
}
