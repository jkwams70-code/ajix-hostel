import React from 'react';
import type { Metadata } from 'next';
import AdminLayout from './components/AdminLayout';
import AdminDashboardShell from './components/AdminDashboardShell';

export const metadata: Metadata = {
  title: 'Admin Panel | AJIX',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminPanelPage() {
  return (
    <AdminLayout>
      <AdminDashboardShell />
    </AdminLayout>
  );
}
