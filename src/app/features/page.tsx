import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Compass,
  Copy,
  FileText,
  FolderOpen,
  Hammer,
  RefreshCcw,
  Route,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { en } from "@/lib/i18n/en";
import { pageTitle } from "@/lib/config/product";

export const metadata: Metadata = {
  title: pageTitle("Features"),
  description:
    "Step by step: how PacketPilot's agent designs, configures, deploys, validates, and exports a Cisco Packet Tracer lab from your brief.",
};

type StepVisual =
  | { kind: "mockup"; dark: string; light: string; width: number; height: number }
  | { kind: "shot"; src: string; width: number; height: number };

const stepVisuals: StepVisual[] = [
  { kind: "mockup", dark: "/mockups/new-lab-screen-dark.png", light: "/mockups/new-lab-screen-light.png", width: 1800, height: 1040 },
  { kind: "mockup", dark: "/mockups/config-read-back-dark.png", light: "/mockups/config-read-back-light.png", width: 1440, height: 960 },
  { kind: "shot", src: "/images/workspace-topology.png", width: 1600, height: 1000 },
  { kind: "shot", src: "/images/workspace-tests-validation.png", width: 1600, height: 1000 },
  { kind: "mockup", dark: "/mockups/tool-call-save-project-dark.png", light: "/mockups/tool-call-save-project-light.png", width: 1440, height: 600 },
];

const roleIcons: LucideIcon[] = [Compass, Hammer, ShieldCheck];
const capabilityIcons: LucideIcon[] = [FileText, Route, Activity, FolderOpen, Copy, RefreshCcw];

function MockupPair({
  dark,
  light,
  alt,
  width,
  height,
  sizes,
  priority = false,
}: {
  dark: string;
  light: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <>
      <Image src={dark} alt={alt} width={width} height={height} sizes={sizes} className="theme-on-dark" priority={priority} />
      <Image src={light} alt="" aria-hidden="true" width={width} height={height} sizes={sizes} className="theme-on-light" />
    </>
  );
}

export default function FeaturesPage() {
  const copy = en.marketing.features;

  return (
    <MarketingShell>
      <section className="info-hero workflow-hero">
        <div className="info-hero-copy" data-scroll-reveal>
          <span className="eyebrow">{copy.eyebrow}</span>
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
          <div className="hero-actions">
            <Link className="primary-btn hero-primary" href="/app">{copy.openWorkspace} <ArrowRight size={16} /></Link>
            <Link className="secondary-btn" href="/how-it-works">{copy.howItWorksLink}</Link>
          </div>
        </div>
        <figure className="info-image info-image-mockup" data-scroll-reveal>
          <MockupPair
            dark="/mockups/workspace-overview-dark.png"
            light="/mockups/workspace-overview-light.png"
            alt={copy.heroImageAlt}
            width={2200}
            height={1400}
            sizes="(max-width: 700px) 100vw, 52vw"
            priority
          />
          <figcaption>{copy.mockupCaption}</figcaption>
        </figure>
      </section>

      <section className="info-section" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.stepsLabel}</span>
          <h2>{copy.stepsTitle}</h2>
        </div>
        <p className="info-section-intro">{copy.stepsText}</p>
        <div className="feature-steps">
          {copy.steps.map(([title, text], index) => {
            const visual = stepVisuals[index];
            const alt = copy.stepAlts[index];
            if (!visual || !alt) return null;
            return (
              <article className="feature-step" key={title}>
                <div>
                  <span className="feature-step-number">{copy.stepWord} {index + 1}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
                <figure className="feature-step-image">
                  {visual.kind === "mockup" ? (
                    <>
                      <MockupPair dark={visual.dark} light={visual.light} alt={alt} width={visual.width} height={visual.height} sizes="(max-width: 900px) 100vw, 50vw" />
                      <figcaption>{copy.mockupCaption}</figcaption>
                    </>
                  ) : (
                    <Image src={visual.src} alt={alt} width={visual.width} height={visual.height} sizes="(max-width: 900px) 100vw, 50vw" />
                  )}
                </figure>
              </article>
            );
          })}
        </div>
      </section>

      <section className="info-section" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.reviewLabel}</span>
          <h2>{copy.reviewTitle}</h2>
        </div>
        <article className="feature-step">
          <div>
            <p>{copy.reviewText}</p>
          </div>
          <figure className="feature-step-image">
            <MockupPair
              dark="/mockups/change-diff-dark.png"
              light="/mockups/change-diff-light.png"
              alt={copy.reviewAlt}
              width={1520}
              height={840}
              sizes="(max-width: 900px) 100vw, 50vw"
            />
            <figcaption>{copy.mockupCaption}</figcaption>
          </figure>
        </article>
      </section>

      <section className="info-section" data-scroll-reveal>
        <div className="section-heading">
          <h2>{copy.rolesTitle}</h2>
        </div>
        <p className="info-section-intro">{copy.rolesText}</p>
        <div className="feature-grid">
          {copy.roles.map(([title, text], index) => {
            const Icon = roleIcons[index];
            return (
              <article className="feature-card" key={title} data-scroll-reveal>
                {Icon ? <div className="feature-icon"><Icon size={20} /></div> : null}
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="info-section" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.capabilitiesLabel}</span>
          <h2>{copy.capabilitiesTitle}</h2>
        </div>
        <p className="info-section-intro">{copy.capabilitiesText}</p>
        <div className="feature-grid">
          {copy.capabilities.map(([title, text], index) => {
            const Icon = capabilityIcons[index];
            return (
              <article className="feature-card" key={title} data-scroll-reveal>
                {Icon ? <div className="feature-icon"><Icon size={20} /></div> : null}
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            );
          })}
        </div>
        <figure className="feature-step-image feature-wide-image" data-scroll-reveal>
          <MockupPair
            dark="/mockups/devices-tablet-phone-dark.png"
            light="/mockups/devices-tablet-phone-light.png"
            alt={copy.devicesAlt}
            width={3000}
            height={1800}
            sizes="(max-width: 700px) 100vw, 72vw"
          />
          <figcaption>{copy.devicesCaption}</figcaption>
        </figure>
      </section>

      <section className="info-section" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.diffLabel}</span>
          <h2>{copy.diffTitle}</h2>
        </div>
        <p className="info-section-intro">{copy.diffText}</p>
        <div className="feature-grid">
          {copy.diffs.map(([title, text, alternative]) => (
            <article className="feature-card" key={title} data-scroll-reveal>
              <h3>{title}</h3>
              <p>{text}</p>
              <p className="feature-alt">{alternative}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="info-section" data-scroll-reveal>
        <div className="section-heading">
          <span className="eyebrow">{copy.faqLabel}</span>
          <h2>{copy.faqTitle}</h2>
        </div>
        <div className="faq">
          {copy.faqs.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="workflow-note" data-scroll-reveal>
        <div>
          <h2>{copy.ctaTitle}</h2>
          <p>{copy.ctaText}</p>
        </div>
        <Link className="primary-btn" href="/app">
          {copy.openWorkspace} <ArrowRight size={15} />
        </Link>
      </section>
    </MarketingShell>
  );
}
