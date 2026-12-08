"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Network } from "lucide-react";
import { PRODUCT_NAME } from "@/lib/config/product";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = "dark";
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Login failed.");
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") ? next : "/app");
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <a className="brand" href="/" aria-label={`${PRODUCT_NAME} home`}>
          <span className="brand-mark"><Network size={18} /></span>
          <span>{PRODUCT_NAME}</span>
        </a>
        <div className="auth-copy">
          <span className="eyebrow">Local workspace</span>
          <h1>Sign in to your workspace</h1>
          <p>Access your local labs and Packet Tracer plans.</p>
        </div>
        <form onSubmit={submit} className="auth-form">
          <label>
            Username
            <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
          </label>
          {error ? <div className="auth-error" role="alert">{error}</div> : null}
          <button className="primary-btn auth-submit" type="submit" disabled={loading || !username || !password}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
      <aside className="auth-visual" aria-label={`${PRODUCT_NAME} preview`}>
        <div className="auth-orbit"><span /><span /><span /></div>
        <div className="auth-visual-card">
          <span className="eyebrow">Local workspace</span>
          <h2>From requirements to routed topology.</h2>
          <div className="auth-mini-grid"><i /><i /><i /><i /></div>
        </div>
      </aside>
    </main>
  );
}
