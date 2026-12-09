"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Images,
  LogOut,
  MoreHorizontal,
  Network,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import type { Lab } from "@/lib/lab/schema";
import { assessLab } from "@/lib/lab/requirements";
import { cleanTitle, relativeTime } from "@/lib/lab/format";
import { labHref } from "@/lib/workspace/routes";
import { toast } from "@/lib/workspace/toast";

function dotState(lab: Lab): string {
  if (lab.status === "running") return "live";
  if (lab.status === "failed" || lab.status === "cancelled") return "err";
  if (lab.status === "draft") return "idle";
  const health = assessLab(lab).health;
  return health === "verified" ? "ok" : health === "failed" ? "err" : "warn";
}

function LabActions({
  lab,
  onChanged,
}: {
  lab: Lab;
  onChanged: () => Promise<void> | void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [title, setTitle] = useState(lab.title);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (button.current?.contains(target)) return;
      if ((target as HTMLElement).closest?.("[data-lab-menu]")) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  const openMenu = () => {
    const rect = button.current?.getBoundingClientRect();
    if (rect) {
      setPosition({
        top: rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 190)),
      });
    }
    setOpen((value) => !value);
    setTitle(lab.title);
  };

  const duplicate = async () => {
    setOpen(false);
    setBusy(true);
    try {
      const response = await fetch(`/api/labs/${lab.id}/duplicate`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.errors.generic);
      await onChanged();
      toast(en.workspace.nav.duplicated);
      router.push(labHref(data.lab.id));
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : en.errors.generic, "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/labs/${lab.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.errors.generic);
      setDeleting(false);
      await onChanged();
      toast(en.workspace.nav.deleted);
      if (pathname?.startsWith(`/app/labs/${lab.id}`)) router.push("/app");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : en.errors.generic, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="ws-icon-btn"
        aria-label={en.workspace.nav.labActions}
        aria-expanded={open}
        onClick={openMenu}
      >
        <MoreHorizontal size={15} />
      </button>

      {open ? (
        <div
          className="ws-menu"
          data-fixed="true"
          data-lab-menu="true"
          style={{ position: "fixed", top: position.top, left: position.left, right: "auto" }}
          role="menu"
        >
          <button type="button" role="menuitem" onClick={() => { setOpen(false); setRenaming(true); }}>
            {en.workspace.nav.rename}
          </button>
          <button type="button" role="menuitem" onClick={() => void duplicate()} disabled={busy}>
            {en.workspace.nav.duplicate}
          </button>
          <button
            type="button"
            role="menuitem"
            data-danger="true"
            onClick={() => { setOpen(false); setDeleting(true); }}
          >
            {en.workspace.nav.delete}
          </button>
        </div>
      ) : null}

      {renaming ? (
        <div className="ws-overlay" role="dialog" aria-modal="true" aria-label={en.workspace.nav.renameTitle} onClick={() => setRenaming(false)}>
          <div className="ws-dialog" onClick={(event) => event.stopPropagation()}>
            <h2>{en.workspace.nav.renameTitle}</h2>
            <input
              className="ws-field"
              value={title}
              autoFocus
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  setRenaming(false);
                  void fetch(`/api/labs/${lab.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title }),
                  }).then(async (response) => {
                    if (!response.ok) {
                      toast(en.errors.generic, "error");
                      return;
                    }
                    toast(en.workspace.nav.renamed);
                    await onChanged();
                    router.refresh();
                  });
                }
              }}
            />
            <div className="ws-dialog-actions">
              <button type="button" className="ws-btn" onClick={() => setRenaming(false)}>
                {en.workspace.nav.cancel}
              </button>
              <button
                type="button"
                className="ws-btn"
                data-variant="primary"
                disabled={!title.trim()}
                onClick={() => {
                  setRenaming(false);
                  void fetch(`/api/labs/${lab.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title }),
                  }).then(async (response) => {
                    if (!response.ok) {
                      toast(en.errors.generic, "error");
                      return;
                    }
                    toast(en.workspace.nav.renamed);
                    await onChanged();
                    router.refresh();
                  });
                }}
              >
                {en.workspace.nav.save}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleting ? (
        <div className="ws-overlay" role="dialog" aria-modal="true" aria-label={en.workspace.nav.deleteTitle} onClick={() => setDeleting(false)}>
          <div className="ws-dialog" onClick={(event) => event.stopPropagation()}>
            <h2>{en.workspace.nav.deleteTitle}</h2>
            <p>{en.workspace.nav.deleteBody}</p>
            <p><strong>{cleanTitle(lab.prompt || lab.title)}</strong></p>
            <div className="ws-dialog-actions">
              <button type="button" className="ws-btn" onClick={() => setDeleting(false)}>
                {en.workspace.nav.cancel}
              </button>
              <button type="button" className="ws-btn ws-danger" disabled={busy} onClick={() => void remove()}>
                {en.workspace.nav.delete}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function Sidebar({
  labs,
  loading,
  rail,
  onToggleRail,
  onChanged,
}: {
  labs: Lab[];
  loading: boolean;
  rail: boolean;
  onToggleRail: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);

  // ⌘/Ctrl + K jumps to lab search from anywhere in the shell.
  useEffect(() => {
    const focusSearch = () => {
      search.current?.focus();
      search.current?.select();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (rail) {
        onToggleRail();
        window.setTimeout(focusSearch, 60);
      } else {
        focusSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rail, onToggleRail]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return labs;
    return labs.filter((lab) =>
      `${cleanTitle(lab.prompt || lab.title)} ${lab.prompt}`.toLowerCase().includes(needle),
    );
  }, [labs, query]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/login");
  };

  return (
    <aside className="ws-sidebar" aria-label={en.workspace.nav.labs}>
      <div className="ws-brand">
        <span className="ws-brand-mark">
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
          <img src="/brand/mark.svg" alt="" className="brand-logo-img" width={28} height={28} />
        </span>
        <span className="ws-brand-name">{PRODUCT_NAME}</span>
        <span className="ws-spacer" />
        <button
          type="button"
          className="ws-icon-btn"
          onClick={onToggleRail}
          aria-label={rail ? en.workspace.nav.expand : en.workspace.nav.collapse}
          title={rail ? en.workspace.nav.expand : en.workspace.nav.collapse}
        >
          {rail ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
      </div>

      <div className="ws-sidebar-body">
        <Link className="ws-new-lab" href="/app" title={en.workspace.nav.newChat}>
          <Plus size={15} />
          <span>{en.workspace.nav.newChat}</span>
        </Link>

        <label className="ws-search">
          <Search size={14} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            ref={search}
            placeholder={en.workspace.nav.search}
            aria-label={en.workspace.nav.search}
            title={en.workspace.nav.searchHint}
          />
        </label>

        <div className="ws-sidebar-heading">
          <span>{en.workspace.nav.recents}</span>
          <span>{labs.length}</span>
        </div>

        {filtered.length === 0 ? (
          <>
            <Images size={36} className="ws-sidebar-empty-img" aria-hidden="true" />
            <p className="ws-sidebar-label" style={{ margin: "4px 8px", color: "var(--muted)", fontSize: 12 }}>
              {loading ? en.workspace.states.loading : query ? en.workspace.nav.noMatches : en.workspace.nav.noLabsHint}
            </p>
          </>
        ) : (
          <ul className="ws-lab-list">
            {filtered.map((lab) => {
              const active = pathname?.startsWith(`/app/labs/${lab.id}`);
              return (
                <li className="ws-lab-row" data-active={active ? "true" : "false"} key={lab.id}>
                  <Link
                    className="ws-lab-link"
                    href={labHref(lab.id)}
                    data-active={active ? "true" : "false"}
                    title={cleanTitle(lab.prompt || lab.title)}
                  >
                    <span className="ws-dot" data-state={dotState(lab)} />
                    <Network className="ws-lab-rail-icon" size={15} />
                    <span className="ws-lab-text">
                      <span className="ws-lab-title">{cleanTitle(lab.prompt || lab.title)}</span>
                      <span className="ws-lab-meta">
                        {relativeTime(lab.updatedAt)}
                        {lab.demo ? <span className="ws-badge">{en.workspace.nav.demo}</span> : null}
                      </span>
                    </span>
                  </Link>
                  <LabActions lab={lab} onChanged={onChanged} />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="ws-sidebar-footer">
        <div className="ws-user" title={en.workspace.nav.administrator}>
          <span className="ws-user-avatar">A</span>
          <span className="ws-user-text">
            <strong>{en.workspace.nav.administrator}</strong>
            <small>{en.workspace.nav.localWorkspace}</small>
          </span>
        </div>
        <div className="ws-user-actions">
          <button
            type="button"
            className="ws-icon-btn"
            onClick={() => { router.push("/app/settings"); }}
            aria-label={en.workspace.nav.settings}
            title={en.workspace.nav.settings}
          >
            <Settings size={15} />
          </button>
          <button
            type="button"
            className="ws-icon-btn"
            onClick={() => void logout()}
            aria-label={en.workspace.nav.logout}
            title={en.workspace.nav.logout}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
