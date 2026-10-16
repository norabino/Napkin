'use client';

import { Toaster } from 'react-hot-toast';
import Header from './Header';

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      {children}
      <Toaster position="top-right" toastOptions={{ className: 'ui-toast' }} />
    </>
  );
}
