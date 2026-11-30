import type { Metadata } from 'next';

// The page is a client component, which cannot export metadata itself.
export const metadata: Metadata = {
  title: 'Reset password',
  description: 'Get a link to set a new password for your Moqa account.',
};

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
