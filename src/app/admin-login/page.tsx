import type { Metadata } from 'next';
import AdminLoginForm from './ui/AdminLoginForm';

export const metadata: Metadata = {
  title: 'Admin Login | AJIX',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLoginPage() {
  return <AdminLoginForm />;
}
