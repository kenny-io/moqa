import type { Metadata } from 'next';

// The page is a client component, which cannot export metadata itself.
export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your Moqa dashboard.',
};

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return children;
}
