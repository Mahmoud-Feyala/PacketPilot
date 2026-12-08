"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  FileText,
  Menu,
  Monitor,
  Network,
  Route,
  Server,
  ShieldCheck,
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
  const rootRef = useScrollReveal<HTMLElement>();
  return (
    <main className="landing" ref={rootRef}>
      <header className="landing-nav">
        <a className="brand" href="#top" aria-label={en.marketing.home}>
          <span className="brand-mark"><Network size={18} /></span>
          <span>{PRODUCT_NAME}</span>
        </a>
        <nav aria-label={en.marketing.primaryNavigation}>
          <a href="#product">{l.product}</a><a href="#protocols">{l.resources}</a>
          <Link href="/how-it-works">{l.pricing}</Link>
          <Link href="/about">{l.enterprise}</Link><a href="#about">{l.contact}</a>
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
              [l.product, "#product"],
              [l.resources, "#protocols"],
              [l.pricing, "/how-it-works"],
              [l.enterprise, "/about"],
              [l.contact, "#about"],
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
        </div>
        <div className="hero-product" id="product">
          <div className="topology-preview">
            <div className="topology-preview-bar">
              <span className="preview-dots"><i /><i /><i /></span>
              <strong>{PRODUCT_NAME}</strong>
              <span className="topology-preview-status"><i />{l.previewStatus}</span>
            </div>
            <div className="topology-preview-heading">
              <span>{l.previewTitle}</span>
              <span className="topology-preview-request">{l.previewRequest}</span>
            </div>
            <div className="topology-diagram" role="img" aria-label={l.previewDiagramAlt}>
              <svg viewBox="0 0 760 340" preserveAspectRatio="none" aria-hidden="true">
                <path d="M170 100 L368 165 L615 93 M368 165 L572 265 M368 165 L210 267" />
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

      <section className="landing-section" id="resources" data-scroll-reveal>
        <div className="section-heading"><span className="eyebrow">{l.featureKicker}</span><h2>{l.featureTitle}</h2></div>
        <div className="feature-grid">
          <article className="feature-card" data-scroll-reveal><div className="feature-icon"><FileText size={20} /></div><h3>{l.roundTripTitle}</h3><p>{l.roundTripText}</p></article>
          <article className="feature-card" data-scroll-reveal><div className="feature-icon"><ShieldCheck size={20} /></div><h3>{l.tutorTitle}</h3><p>{l.tutorText}</p></article>
          <article className="feature-card" data-scroll-reveal><div className="feature-icon"><Route size={20} /></div><h3>{l.ptTitle}</h3><p>{l.ptText}</p></article>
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

      <section className="landing-section faq" id="about" data-scroll-reveal>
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

      <section className="final-cta" id="contact" data-scroll-reveal><div><span className="eyebrow">{l.finalKicker}</span><h2>{l.finalTitle}</h2></div><Link className="primary-btn hero-primary" href="/login">{l.finalButton} <ArrowRight size={16} /></Link></section>
      <footer className="landing-footer" data-scroll-reveal>
        <a className="brand" href="#top"><span className="brand-mark"><Network size={18} /></span><span>{PRODUCT_NAME}</span></a>
        <p>{l.footerNote}</p>
        <nav aria-label={l.footerNavigation}>
          <Link href="/about">{l.enterprise}</Link>
          <Link href="/how-it-works">{l.pricing}</Link>
          <a href="#protocols">{l.resources}</a>
          <a href="#about">{l.contact}</a>
        </nav>
      </footer>
    </main>
  );
}
