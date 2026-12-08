'use client';

import {
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarItem,
  NavbarMenuToggle,
  NavbarMenu,
  NavbarMenuItem,
  Button,
} from '@nextui-org/react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import Image from 'next/image';
import NextLink from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from './LanguageSwitcher';
import SearchDialog from './SearchDialog';
import { useInquiryList } from '@/lib/inquiry-list';

export default function Navigation() {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations('navigation');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const inquiryCount = useInquiryList().items.length;

  const navItems = [
    { href: `/${locale}`, label: t('home') },
    { href: `/${locale}/categories`, label: t('catalog') },
    { href: `/${locale}/about`, label: t('about') },
    { href: `/${locale}/contact`, label: t('contact') },
  ];

  const isActive = (path: string) => pathname === path;

  return (
    <Navbar
      isMenuOpen={isMenuOpen}
      onMenuOpenChange={setIsMenuOpen}
      classNames={{
        base: 'bg-white/95 backdrop-blur border-b border-secondary/10',
        wrapper: 'max-w-[1280px] px-4 sm:px-6 lg:px-8',
      }}
      maxWidth="full"
    >
      {/* Mobile Menu Toggle */}
      <NavbarContent className="sm:hidden" justify="start">
        <NavbarMenuToggle
          aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
          className="text-secondary"
        />
      </NavbarContent>

      {/* Logo */}
      <NavbarContent className="sm:hidden pr-3" justify="center">
        <NavbarBrand>
          <NextLink href={`/${locale}`} className="flex items-center">
            <Image
              src="/logo.png"
              alt="Tornado Racing Cams"
              width={120}
              height={40}
              className="object-contain"
            />
          </NextLink>
        </NavbarBrand>
      </NavbarContent>

      {/* Mobile Language Switcher */}
      <NavbarContent className="sm:hidden gap-1" justify="end">
        <SearchDialog variant="mobile" />
        <LanguageSwitcher />
      </NavbarContent>

      {/* Desktop Navigation */}
      <NavbarContent className="hidden sm:flex gap-8" justify="start">
        <NavbarBrand>
          <NextLink href={`/${locale}`} className="flex items-center hover:opacity-80 transition-opacity">
            <Image
              src="/logo.png"
              alt="Tornado Racing Cams"
              width={150}
              height={50}
              className="object-contain"
            />
          </NextLink>
        </NavbarBrand>
      </NavbarContent>

      <NavbarContent className="hidden sm:flex gap-6" justify="end">
        {navItems.map((item) => (
          <NavbarItem key={item.href} isActive={isActive(item.href)}>
            <NextLink
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={`relative py-2 text-[15px] font-semibold transition-colors after:absolute after:left-0 after:-bottom-px after:h-0.5 after:w-full after:bg-primary after:transition-transform after:origin-left ${
                isActive(item.href)
                  ? 'text-secondary after:scale-x-100'
                  : 'text-secondary/70 hover:text-secondary after:scale-x-0 hover:after:scale-x-100'
              }`}
            >
              {item.label}
            </NextLink>
          </NavbarItem>
        ))}
        <NavbarItem>
          <SearchDialog variant="desktop" />
        </NavbarItem>
        <NavbarItem>
          <LanguageSwitcher />
        </NavbarItem>
        <NavbarItem>
          <Button
            as={NextLink}
            href={`/${locale}/contact`}
            color="primary"
            radius="sm"
            className="font-semibold"
          >
            {t('sendInquiry')}
            {inquiryCount > 0 && (
              <span className="ml-1 inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-white text-primary text-xs font-bold px-1.5" aria-label={`${inquiryCount}`}>
                {inquiryCount}
              </span>
            )}
          </Button>
        </NavbarItem>
      </NavbarContent>

      {/* Mobile Menu */}
      <NavbarMenu className="bg-white pt-6">
        {navItems.map((item) => (
          <NavbarMenuItem key={item.href}>
            <NextLink
              href={item.href}
              onClick={() => setIsMenuOpen(false)}
              className={`w-full block py-3 border-b border-secondary/10 font-display font-semibold uppercase text-2xl tracking-tight ${
                isActive(item.href) ? 'text-primary' : 'text-secondary'
              }`}
            >
              {item.label}
            </NextLink>
          </NavbarMenuItem>
        ))}
        <NavbarMenuItem className="mt-4">
          <Button
            as={NextLink}
            href={`/${locale}/contact`}
            color="primary"
            radius="sm"
            className="font-semibold"
            fullWidth
            onClick={() => setIsMenuOpen(false)}
          >
            {t('sendInquiry')}
            {inquiryCount > 0 && ` (${inquiryCount})`}
          </Button>
        </NavbarMenuItem>
      </NavbarMenu>
    </Navbar>
  );
}
