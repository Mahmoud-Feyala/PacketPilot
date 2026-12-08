import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { en } from "@/lib/i18n/en";
import { pageTitle } from "@/lib/config/product";

export const metadata: Metadata = {
  title: pageTitle("About the project"),
  description:
    "Learn how the local PacketPilot workbench connects your network brief to OpenCode and Cisco Packet Tracer.",
};

export default function AboutPage() {
  const copy = en.marketing.about;

  return (
    <MarketingShell>
      <section className="info-hero">
        <div className="info-hero-copy" data-scroll-reveal>
          <span className="eyebrow">{copy.eyebrow}</span>
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
          <Link className="primary-btn" href="/how-it-works">
            {copy.workflowLink} <ArrowRight size={15} />
          </Link>
        </div>
        <figure className="info-image" data-scroll-reveal>
          <Image
            src="/images/mcp-control-center.png"
            alt={copy.imageAlt}
            width={1600}
            height={1067}
            sizes="(max-width: 700px) 100vw, 52vw"
            priority
          />
          <figcaption>
            {copy.credit}
          </figcaption>
        </figure>
      </section>

      <section className="info-section" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.architectureLabel}</span>
          <h2>{copy.architectureTitle}</h2>
        </div>
        <p className="info-section-intro">{copy.architectureText}</p>
        <div className="info-card-grid">
          {copy.architecturePoints.map(([title, detail], index) => (
            <article className="info-card" key={title}>
              <span className="info-card-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="info-boundaries" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.boundariesTitle}</span>
          <h2>{copy.boundariesHeadline}</h2>
        </div>
        <div className="info-boundary-list">
          {copy.boundaries.map(([title, detail]) => (
            <article key={title}>
              <CheckCircle2 size={17} />
              <div><h3>{title}</h3><p>{detail}</p></div>
            </article>
          ))}
        </div>
        <Link className="secondary-btn" href="/app">
          {copy.workspaceLink} <ArrowRight size={15} />
        </Link>
      </section>
    </MarketingShell>
  );
}
