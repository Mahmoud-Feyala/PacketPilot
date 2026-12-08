import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { en } from "@/lib/i18n/en";
import { pageTitle } from "@/lib/config/product";

export const metadata: Metadata = {
  title: pageTitle("How it works"),
  description:
    "See how to plan, review, deploy, verify, and export a Packet Tracer lab with the local PacketPilot workbench.",
};

export default function HowItWorksPage() {
  const copy = en.marketing.workflow;

  return (
    <MarketingShell>
      <section className="info-hero workflow-hero">
        <div className="info-hero-copy" data-scroll-reveal>
          <span className="eyebrow">{copy.eyebrow}</span>
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
          <div className="info-model-note">
            <CheckCircle2 size={15} /> <span><strong>{copy.modelTitle}</strong>{copy.modelText}</span>
          </div>
        </div>
        <figure className="info-image" data-scroll-reveal>
          <Image
            src="/images/packet-tracer-lab.png"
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

      <section className="info-section workflow-steps-section" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.stepsTitle}</span>
          <h2>{en.landing.workflowTitle}</h2>
        </div>
        <div className="info-timeline">
          {copy.steps.map(([number, title, detail]) => (
            <article className="info-timeline-step" key={number}>
              <span>{number}</span>
              <div><h3>{title}</h3><p>{detail}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="workflow-note" data-scroll-reveal>
        <div>
          <span className="eyebrow">{copy.noteTitle}</span>
          <p>{copy.noteText}</p>
        </div>
        <Link className="primary-btn" href="/app">
          {copy.workspaceLink} <ArrowRight size={15} />
        </Link>
      </section>
      <div className="info-bottom-link">
        <Link href="/about">{copy.aboutLink}</Link>
      </div>
    </MarketingShell>
  );
}
