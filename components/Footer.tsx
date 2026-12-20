'use client';

import Image from 'next/image';
import Link from 'next/link';
import { FaInstagram, FaFacebook } from 'react-icons/fa';
import { useLocale, useTranslations } from 'next-intl';
import { contactInfo, phoneHref } from '@/lib/contact-info';
import { openConsentSettings } from '@/lib/analytics-client';

export default function Footer() {
  const locale = useLocale();
  const tFooter = useTranslations('footer');
  const tNav = useTranslations('navigation');

  const links = [
    { href: `/${locale}`, label: tNav('home') },
    { href: `/${locale}/categories`, label: tNav('catalog') },
    { href: `/${locale}/about`, label: tNav('about') },
    { href: `/${locale}/contact`, label: tNav('contact') },
  ];

  const headingClass = 'font-display font-bold uppercase text-lg tracking-tight text-white mb-3';

  return (
    <footer className="bg-ink text-white">
      <div className="container py-14 grid gap-10 md:grid-cols-12">
        <div className="md:col-span-5">
          <Image src="/tornado-logo.svg" alt="Tornado Racing Cams" width={149} height={60} className="object-contain" />
          <p className="text-white/70 mt-5 max-w-xs">{tFooter('tagline')}</p>
        </div>

        <nav className="md:col-span-3" aria-label={tFooter('pages')}>
          <p className={headingClass}>{tFooter('pages')}</p>
          <ul className="space-y-2">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-white/80 hover:text-white transition-colors">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-4">
          <p className={headingClass}>{tFooter('contact')}</p>
          <ul className="space-y-1">
            <li>
              <a href={`mailto:${contactInfo.email}`} className="text-white/80 hover:text-white transition-colors break-all">
                {contactInfo.email}
              </a>
            </li>
            {contactInfo.phones.map((phone) => (
              <li key={phone.number}>
                <a href={phoneHref(phone.number)} className="text-white/80 hover:text-white transition-colors">
                  <span className="text-sm text-white/45 mr-2">{phone.label}</span>
                  {phone.number}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-4 mt-5">
            <a
              href={contactInfo.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/70 hover:text-white transition-colors"
              aria-label="Instagram"
            >
              <FaInstagram className="w-5 h-5" />
            </a>
            <a
              href={contactInfo.facebook.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/70 hover:text-white transition-colors"
              aria-label="Facebook"
            >
              <FaFacebook className="w-5 h-5" />
            </a>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-white/45">
          <p>{tFooter('copyright', { year: new Date().getFullYear() })}</p>
          <nav className="flex gap-5" aria-label={`${tFooter('imprint')} / ${tFooter('privacy')}`}>
            <Link href={`/${locale}/impressum`} className="hover:text-white transition-colors">
              {tFooter('imprint')}
            </Link>
            <Link href={`/${locale}/datenschutz`} className="hover:text-white transition-colors">
              {tFooter('privacy')}
            </Link>
            <button type="button" onClick={openConsentSettings} className="hover:text-white transition-colors">
              {tFooter('cookieSettings')}
            </button>
          </nav>
        </div>
      </div>
    </footer>
  );
}
