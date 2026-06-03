import React from 'react';
import Link from 'next/link';
import AppLogo from '@/components/ui/AppLogo';
import BrandWordmark from '@/components/ui/BrandWordmark';
import { Mail, MapPin, Phone } from 'lucide-react';

const SUPPORT_WHATSAPP_NUMBER = '233595597218';
const SUPPORT_DISPLAY_NUMBER = '+233595597218';
const SUPPORT_EMAIL = 'ajixpharmacy@gmail.com';

type FooterLink = {
  id: string;
  label: string;
  href: string;
  external?: boolean;
  dotClass?: string;
};

const FacebookIcon = ({ size = 15 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

const InstagramIcon = ({ size = 15 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

const TwitterIcon = ({ size = 15 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
  </svg>
);

const schoolLinks: FooterLink[] = [
  {
    id: 'fl-legon',
    label: 'UG Legon Hostels',
    href: '/homepage?school=UG%20Legon#featured-hostels',
    dotClass: 'bg-blue-400',
  },
  {
    id: 'fl-knust',
    label: 'KNUST Hostels',
    href: '/homepage?school=KNUST#featured-hostels',
    dotClass: 'bg-emerald-400',
  },
  {
    id: 'fl-uds',
    label: 'UDS Hostels',
    href: '/homepage?school=UDS#featured-hostels',
    dotClass: 'bg-orange-400',
  },
  {
    id: 'fl-uhas',
    label: 'UHAS Hostels',
    href: '/homepage?school=UHAS#featured-hostels',
    dotClass: 'bg-pink-400',
  },
  {
    id: 'fl-upsa',
    label: 'UPSA Hostels',
    href: '/homepage?school=UPSA#featured-hostels',
    dotClass: 'bg-violet-400',
  },
  {
    id: 'fl-ucc',
    label: 'UCC Hostels',
    href: '/homepage?school=UCC#featured-hostels',
    dotClass: 'bg-cyan-400',
  },
];

const agentLinks: FooterLink[] = [
  { id: 'al-list', label: 'List Your Hostel', href: '/agent-onboarding' },
  { id: 'al-pricing', label: 'Pricing Plans', href: '/homepage#for-agents' },
  { id: 'al-guide', label: 'Agent Guide', href: '/homepage#for-agents' },
  {
    id: 'al-support',
    label: 'Agent Support',
    href: `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}`,
    external: true,
  },
];

const platformLinks: FooterLink[] = [
  { id: 'pl-about', label: 'About AJIX', href: '/about-ajix' },
  { id: 'pl-blog', label: 'Student Blog', href: '/student-blog' },
  { id: 'pl-safety', label: 'Safety Tips', href: '/safety-tips' },
  { id: 'pl-privacy', label: 'Privacy Policy', href: '/privacy-policy' },
  { id: 'pl-terms', label: 'Terms of Service', href: '/terms-of-service' },
];

function FooterLinkItem({ link }: { link: FooterLink }) {
  if (link.external) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-slate-400 hover:text-violet-400 transition-colors"
      >
        {link.label}
      </a>
    );
  }

  return (
    <Link href={link.href} className="text-sm text-slate-400 hover:text-violet-400 transition-colors">
      {link.label}
    </Link>
  );
}

export default function HomepageFooter() {
  return (
    <footer id="contact-ajix" className="bg-slate-900 text-slate-300">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-12 lg:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
          <div className="lg:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <AppLogo size={36} />
              <BrandWordmark
                titleClassName="text-white"
                xClassName="text-amber-400"
                subtitleClassName="text-slate-400"
              />
            </div>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Ghana&apos;s leading student hostel marketplace. Find verified accommodation near your
              university with ease.
            </p>
            <div className="flex items-center gap-1.5 text-sm text-slate-400 mb-2">
              <MapPin size={14} className="text-violet-400" />
              <span>Accra, Ghana</span>
            </div>
            <div className="flex items-center gap-1.5 text-sm text-slate-400 mb-2">
              <Phone size={14} className="text-violet-400" />
              <a
                href={`https://wa.me/${SUPPORT_WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-violet-300 transition-colors"
              >
                {SUPPORT_DISPLAY_NUMBER}
              </a>
            </div>
            <div className="flex items-center gap-1.5 text-sm text-slate-400">
              <Mail size={14} className="text-violet-400" />
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-violet-300 transition-colors"
              >
                {SUPPORT_EMAIL}
              </a>
            </div>
            <div className="flex gap-3 mt-4">
              {([FacebookIcon, InstagramIcon, TwitterIcon] as React.ElementType[]).map(
                (SocialIcon, index) => (
                  <button
                    type="button"
                    key={`social-${index}`}
                    className="w-8 h-8 bg-slate-800 hover:bg-violet-600 rounded-lg flex items-center justify-center text-slate-400 hover:text-white transition-all duration-150"
                    aria-label="Social link"
                  >
                    <SocialIcon size={15} />
                  </button>
                )
              )}
            </div>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold text-white uppercase tracking-wider mb-4">
              Browse by School
            </h4>
            <ul className="space-y-2.5">
              {schoolLinks.map((link) => (
                <li key={link.id}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-violet-400 transition-colors"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${link.dotClass ?? 'bg-slate-400'}`} />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold text-white uppercase tracking-wider mb-4">
              For Agents
            </h4>
            <ul className="space-y-2.5">
              {agentLinks.map((link) => (
                <li key={link.id}>
                  <FooterLinkItem link={link} />
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold text-white uppercase tracking-wider mb-4">
              Platform
            </h4>
            <ul className="space-y-2.5">
              {platformLinks.map((link) => (
                <li key={link.id}>
                  <FooterLinkItem link={link} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 mt-10 pt-6 flex flex-col sm:flex-row justify-between items-center gap-3">
          <p className="text-xs text-slate-500">(c) 2026 AJIX Ghana. All rights reserved.</p>
          <p className="text-xs text-slate-600">Built with love for Ghanaian students</p>
        </div>
      </div>
    </footer>
  );
}
