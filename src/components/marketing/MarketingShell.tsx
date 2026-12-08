"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Menu, Network, X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import { useScrollReveal } from "./useScrollReveal";

export function MarketingShell({ children }: { children: ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const copy = en.marketing;
  const rootRef = useScrollReveal<HTMLElement>();

  return (
    <main className="landing info-page" ref={rootRef}>
      <header className="landing-nav">
        <Link className="brand" href="/" aria-label={copy.home}>
          <span className="brand-mark"><Network size={18} /></span>
          <span>{PRODUCT_NAME}</span>
        </Link>
        <nav aria-label={copy.primaryNavigation}>
          <Link href="/">{copy.home}</Link>
          <Link href="/about">{copy.aboutLabel}</Link>
          <Link href="/how-it-works">{copy.howItWorks}</Link>
        </nav>
        <div className="nav-actions">
          <Link className="primary-btn" href="/app">{copy.openWorkspace} <ArrowRight size={14} /></Link>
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
            <Link href="/" onClick={() => setMobileNavOpen(false)}>{copy.home}</Link>
            <Link href="/about" onClick={() => setMobileNavOpen(false)}>{copy.aboutLabel}</Link>
            <Link href="/how-it-works" onClick={() => setMobileNavOpen(false)}>{copy.howItWorks}</Link>
            <Link href="/app" onClick={() => setMobileNavOpen(false)}>{copy.openWorkspace}</Link>
          </nav>
        ) : null}
      </header>
      {children}
      <footer className="landing-footer">
        <Link className="brand" href="/">
          <span className="brand-mark"><Network size={18} /></span>
          <span>{PRODUCT_NAME}</span>
        </Link>
        <p>{copy.footerNote}</p>
        <nav aria-label={copy.footerNavigation}>
          <Link href="/about">{copy.aboutLabel}</Link>
          <Link href="/how-it-works">{copy.howItWorks}</Link>
          <Link href="/app">{copy.openWorkspace}</Link>
        </nav>
      </footer>
    </main>
  );
}
