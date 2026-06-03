import React from 'react';
import type { Metadata, Viewport } from 'next';
import { Toaster } from 'sonner';
import '../styles/tailwind.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'AJIX - Find Your Perfect Student Hostel in Ghana',
  description:
    'AJIX connects Ghanaian university students with verified hostels near UDS, Legon, KNUST, UHAS, UPSA and more. Browse listings, compare prices, and contact agents directly.',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon' }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="bottom-right" richColors expand={false} />
      </body>
    </html>
  );
}
