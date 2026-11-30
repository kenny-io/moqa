import type { Metadata } from 'next';

// The page is a client component, which cannot export metadata itself.
export const metadata: Metadata = {
  title: 'Set a new password',
  description: 'Set a new password for your Moqa account.',
};

export default function UpdatePasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
