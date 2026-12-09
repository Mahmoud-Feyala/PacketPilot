"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import { useScrollReveal } from "./useScrollReveal";

export function MarketingShell({ children }: { children: ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const copy = en.marketing;
  const pathname = usePathname();
  const current = (href: string) => (pathname === href ? "nav-current" : undefined);
  const rootRef = useScrollReveal<HTMLElement>();

  return (
    <main className="landing info-page" ref={rootRef}>
      <header className="landing-nav">
        <Link className="brand" href="/" aria-label={copy.home}>
          <span className="brand-mark">
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
            <img src="/brand/mark.svg" alt="" className="brand-logo-img" width={34} height={34} />
          </span>
          <span>{PRODUCT_NAME}</span>
        </Link>
        <nav aria-label={copy.primaryNavigation}>
          <Link href="/" className={current("/")}>{copy.platform}</Link>
          <Link href="/features" className={current("/features")}>{copy.featuresLabel}</Link>
          <Link href="/how-it-works" className={current("/how-it-works")}>{copy.howItWorks}</Link>
          <Link href="/about" className={current("/about")}>{copy.aboutLabel}</Link>
          <Link href="/#faq">{copy.faqNavLabel}</Link>
        </nav>
        <div className="nav-actions">
          <Link className="nav-login" href="/login">{copy.login}</Link>
          <Link className="primary-btn" href="/app">{copy.getStarted} <ArrowRight size={14} /></Link>
        </div>
        <button
          type="button"
          className="mobile-nav-toggle"
          aria-label={mobileNavOpen ? copy.closeMenu : copy.openMenu}
          aria-expanded={mobileNavOpen}
          aria-controls="marketing-mobile-navigation"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        {mobileNavOpen ? (
          <nav id="marketing-mobile-navigation" className="mobile-primary-navigation" aria-label={copy.mobileNavigation}>
            <Link href="/" onClick={() => setMobileNavOpen(false)}>{copy.platform}</Link>
            <Link href="/features" onClick={() => setMobileNavOpen(false)}>{copy.featuresLabel}</Link>
            <Link href="/how-it-works" onClick={() => setMobileNavOpen(false)}>{copy.howItWorks}</Link>
            <Link href="/about" onClick={() => setMobileNavOpen(false)}>{copy.aboutLabel}</Link>
            <Link href="/#faq" onClick={() => setMobileNavOpen(false)}>{copy.faqNavLabel}</Link>
            <Link href="/login" onClick={() => setMobileNavOpen(false)}>{copy.login}</Link>
            <Link href="/app" onClick={() => setMobileNavOpen(false)}>{copy.getStarted}</Link>
          </nav>
        ) : null}
      </header>
      {children}
      <footer className="landing-footer">
        <Link className="brand" href="/" aria-label={PRODUCT_NAME}>
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
          <img src="/brand/lockup-on-dark.svg" alt="" className="brand-lockup brand-lockup-on-dark" width={145} height={34} />
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
          <img src="/brand/lockup-on-light.svg" alt="" className="brand-lockup brand-lockup-on-light" width={145} height={34} />
        </Link>
        <p>{copy.footerNote}</p>
        <nav aria-label={copy.footerNavigation}>
          <Link href="/features">{copy.featuresLabel}</Link>
          <Link href="/how-it-works">{copy.howItWorks}</Link>
          <Link href="/about">{copy.aboutLabel}</Link>
          <Link href="/#faq">{copy.faqNavLabel}</Link>
        </nav>
      </footer>
    </main>
  );
}
