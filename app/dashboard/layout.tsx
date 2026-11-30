import type { Metadata } from 'next';

// The page is a client component, which cannot export metadata itself.
export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your endpoints and the requests they have captured.',
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
