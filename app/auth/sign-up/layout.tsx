import type { Metadata } from 'next';

// The page is a client component, which cannot export metadata itself.
export const metadata: Metadata = {
  title: 'Create an account',
  description: 'Create a Moqa account and get your first endpoint.',
};

export default function SignUpLayout({ children }: { children: React.ReactNode }) {
  return children;
}
