import Link from "next/link";
import { ArrowLeft, Network, Server, ShieldCheck, Sparkles } from "lucide-react";
import "../../settings.css";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import { resolveModel } from "@/lib/opencode/model";

export default async function SettingsPage() {
  const settings = en.settingsPage;
  const model = await resolveModel();
  const modelDescription = model.available
    ? `${model.name} (${model.providerID} / ${model.modelID})`
    : "Not available — OpenCode is offline.";
  const cards = [
    {
      icon: Server,
      title: settings.openCodeTitle,
      description: settings.openCodeBody,
    },
    {
      icon: Network,
      title: settings.packetTracerTitle,
      description: settings.packetTracerBody,
    },
    {
      icon: Sparkles,
      title: settings.modelTitle,
      description: modelDescription,
    },
  ];

  return (
    <main className="settings-page">
      <header className="settings-topbar">
        <Link className="settings-brand" href="/app">
          <span><Network size={16} /></span>
          <strong>{PRODUCT_NAME}</strong>
        </Link>
        <Link className="settings-back" href="/app">
          <ArrowLeft size={14} />
          {settings.back}
        </Link>
      </header>
      <section className="settings-content">
        <div className="settings-heading">
          <span className="eyebrow">{settings.eyebrow}</span>
          <h1>{settings.title}</h1>
          <p>{settings.description}</p>
        </div>
        <section className="settings-section" aria-labelledby="settings-connections-title">
          <div className="settings-section-title">
            <ShieldCheck size={16} />
            <h2 id="settings-connections-title">{settings.connectionsTitle}</h2>
          </div>
          <div className="settings-cards">
            {cards.map(({ icon: Icon, title, description }) => (
              <article className="settings-card" key={title}>
                <span className="settings-card-icon"><Icon size={16} /></span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
                <span className="settings-managed">{settings.managedLabel}</span>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
