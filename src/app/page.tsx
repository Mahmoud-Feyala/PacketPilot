"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Menu,
  Monitor,
  Network,
  Server,
  X,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import { useRuntimeConfig } from "@/lib/config/use-config";
import { useScrollReveal } from "@/components/marketing/useScrollReveal";

export default function LandingPage() {
  const l = en.landing;
  const { config, modelLabel } = useRuntimeConfig();
  const modelAvailable = Boolean(config?.model?.available);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const tiltRef = useRef<HTMLDivElement>(null);
  const rootRef = useScrollReveal<HTMLElement>();

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const onTilt = (event: React.MouseEvent<HTMLDivElement>) => {
    const el = tiltRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `perspective(1100px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
  };

  const resetTilt = () => {
    if (tiltRef.current) tiltRef.current.style.transform = "";
  };

  return (
    <main className="landing" ref={rootRef}>
      <div
        className="scroll-progress"
        aria-hidden="true"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />
      <header className="landing-nav">
        <a className="brand" href="#top" aria-label={en.marketing.home}>
          <span className="brand-mark">
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
            <img src="/brand/mark.svg" alt="" className="brand-logo-img" width={34} height={34} />
          </span>
          <span>{PRODUCT_NAME}</span>
        </a>
        <nav aria-label={en.marketing.primaryNavigation}>
          <a href="#top" className="nav-current">{en.marketing.platform}</a>
          <Link href="/features">{en.marketing.featuresLabel}</Link>
          <Link href="/how-it-works">{en.marketing.howItWorks}</Link>
          <Link href="/about">{en.marketing.aboutLabel}</Link>
          <a href="#faq">{en.marketing.faqNavLabel}</a>
        </nav>
        <div className="nav-actions"><Link className="nav-login" href="/login">{l.login}</Link><Link className="primary-btn" href="/login">{l.getStarted} <ArrowRight size={14} /></Link></div>
        <button
          type="button"
          className="mobile-nav-toggle"
          aria-label={mobileNavOpen ? l.closeMenu : l.openMenu}
          aria-expanded={mobileNavOpen}
          aria-controls="mobile-primary-navigation"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        {mobileNavOpen ? (
          <nav id="mobile-primary-navigation" className="mobile-primary-navigation" aria-label={en.marketing.mobileNavigation}>
            {[
              [en.marketing.platform, "#top"],
              [en.marketing.featuresLabel, "/features"],
              [en.marketing.howItWorks, "/how-it-works"],
              [en.marketing.aboutLabel, "/about"],
              [en.marketing.faqNavLabel, "#faq"],
            ].map(([label, href]) => (
              <Link key={href} href={href} onClick={() => setMobileNavOpen(false)}>{label}</Link>
            ))}
            <Link href="/login" onClick={() => setMobileNavOpen(false)}>{l.login}</Link>
          </nav>
        ) : null}
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <div className="hero-kicker"><span /> {l.kicker}</div>
          <h1>{l.headline}</h1>
          <p>{l.subhead}</p>
          <div className="hero-actions">
            <Link className="primary-btn hero-primary" href="/login">{l.tryFree} <ArrowRight size={16} /></Link>
            <a className="secondary-btn" href="#how">{l.explore}</a>
          </div>
          <p className="hero-model">
            <CheckCircle2 size={13} />
            {modelAvailable ? `${en.workspace.newLab.model}: ${modelLabel}` : l.modelNote}
          </p>
          <div className="hero-stats">
            {l.heroStats.map(([value, text]) => (
              <div className="hero-stat" key={value}>
                <b>{value}</b>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="hero-product" id="product">
          <div
            className="topology-preview"
            ref={tiltRef}
            onMouseMove={onTilt}
            onMouseLeave={resetTilt}
          >
            <div className="topology-preview-bar">
              <span className="preview-dots"><i /><i /><i /></span>
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
              <img src="/brand/mark-dark-tile.svg" alt="" className="preview-brand-mark" width={20} height={20} />
              <strong>{PRODUCT_NAME}</strong>
              <span className="topology-preview-status"><i />{l.previewStatus}</span>
            </div>
            <div className="topology-preview-heading">
              <span>{l.previewTitle}</span>
              <span className="topology-preview-request">{l.previewRequest}</span>
            </div>
            <div className="topology-diagram" role="img" aria-label={l.previewDiagramAlt}>
              <svg viewBox="0 0 760 340" preserveAspectRatio="none" aria-hidden="true">
                <path id="hero-link-router-switch" d="M170 100 L368 165" />
                <path id="hero-link-switch-pc1" d="M368 165 L615 93" />
                <path id="hero-link-switch-pc2" d="M368 165 L572 265" />
                <path id="hero-link-switch-server" d="M368 165 L210 267" />
                {(
                  [
                    ["#hero-link-router-switch", "2.6s", "0s"],
                    ["#hero-link-switch-pc1", "3.2s", "-1.1s"],
                    ["#hero-link-switch-pc2", "3.6s", "-2s"],
                    ["#hero-link-switch-server", "2.9s", "-0.6s"],
                  ] as const
                ).map(([target, dur, begin]) => (
                  <circle key={target} r="4" className="hero-packet">
                    <animateMotion
                      dur={dur}
                      begin={begin}
                      repeatCount="indefinite"
                    >
                      <mpath href={target} />
                    </animateMotion>
                  </circle>
                ))}
              </svg>
              <div className="topology-device topology-router">
                <Network size={18} /><span><b>R1</b><small>{l.previewRouter}</small></span>
              </div>
              <div className="topology-device topology-switch">
                <Boxes size={18} /><span><b>SW1</b><small>{l.previewSwitch}</small></span>
              </div>
              <div className="topology-device topology-server">
                <Server size={17} /><span><b>Server</b><small>{l.previewServer}</small></span>
              </div>
              <div className="topology-device topology-pc-one">
                <Monitor size={17} /><span><b>PC1</b><small>{l.previewEndpoint}</small></span>
              </div>
              <div className="topology-device topology-pc-two">
                <Monitor size={17} /><span><b>PC2</b><small>{l.previewEndpoint}</small></span>
              </div>
            </div>
            <div className="topology-preview-footer">
              <span><CheckCircle2 size={15} />{l.productLabel}</span>
              <Link href="/how-it-works">{l.explore} <ArrowRight size={13} /></Link>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section how-section" id="how" data-scroll-reveal>
        <div className="section-heading"><span className="eyebrow">{l.workflowKicker}</span><h2>{l.workflowTitle}</h2></div>
        <div className="steps-grid">
          {l.steps.map(([n, title, text]) => <article key={n} data-scroll-reveal><span>{n}</span><h3>{title}</h3><p>{text}</p></article>)}
        </div>
      </section>

      <section className="landing-section protocol-section" id="protocols" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{l.protocolsKicker}</span>
          <h2>{l.protocolsTitle}</h2>
        </div>
        <div className="protocol-grid">
          {l.protocols.map(([category, ...topics]) => (
            <article className="protocol-card" key={category} data-scroll-reveal>
              <h3>{category}</h3>
              <ul>{topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section faq" id="faq" data-scroll-reveal>
        <div className="section-heading"><span className="eyebrow">{l.faqKicker}</span><h2>{l.faqTitle}</h2></div>
        {l.faqs.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>
              {answer ||
                (modelAvailable
                  ? `${en.workspace.newLab.model}: ${modelLabel}.`
                  : l.modelUnavailable)}
            </p>
          </details>
        ))}
      </section>

      <section className="final-cta" id="contact" data-scroll-reveal>
        <div className="final-cta-copy"><span className="eyebrow">{l.finalKicker}</span><h2>{l.finalTitle}</h2></div>
        <Link className="primary-btn hero-primary" href="/login">{l.finalButton} <ArrowRight size={16} /></Link>
      </section>
      <footer className="landing-footer" data-scroll-reveal>
        <a className="brand" href="#top" aria-label={PRODUCT_NAME}>
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
            <img src="/brand/lockup-on-dark.svg" alt="" className="brand-lockup brand-lockup-on-dark" width={145} height={34} />
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
            <img src="/brand/lockup-on-light.svg" alt="" className="brand-lockup brand-lockup-on-light" width={145} height={34} />
          </a>
        <p>{l.footerNote}</p>
        <nav aria-label={l.footerNavigation}>
          <Link href="/features">{en.marketing.featuresLabel}</Link>
          <Link href="/how-it-works">{en.marketing.howItWorks}</Link>
          <Link href="/about">{en.marketing.aboutLabel}</Link>
          <a href="#faq">{en.marketing.faqNavLabel}</a>
        </nav>
      </footer>
    </main>
  );
}
