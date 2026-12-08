"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab } from "@/lib/lab/schema";
import { cleanTitle } from "@/lib/lab/format";
import { TABS, labHref, parseLabPath } from "@/lib/workspace/routes";
import { requestRunLog } from "@/lib/workspace/events";

type Item = {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
};

/**
 * One palette for the whole app. It only navigates and toggles existing
 * surfaces; it never starts a run or changes a lab.
 */
export function CommandPalette({
  open,
  onClose,
  labs,
}: {
  open: boolean;
  onClose: () => void;
  labs: Lab[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentLabId = parseLabPath(pathname ?? "")?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [
      {
        id: "new-lab",
        label: en.workspace.palette.newLab,
        hint: "/app",
        run: () => router.push("/app"),
      },
    ];

    if (currentLabId) {
      list.push({
        id: "run-log",
        label: en.workspace.palette.runLog,
        hint: "L",
        run: () => requestRunLog(),
      });
      for (const tab of TABS) {
        list.push({
          id: `tab-${tab}`,
          label: en.workspace.tabs[tab],
          hint: String(TABS.indexOf(tab) + 1),
          run: () => router.push(labHref(currentLabId, tab)),
        });
      }
    }

    for (const lab of labs) {
      list.push({
        id: `lab-${lab.id}`,
        label: cleanTitle(lab.prompt || lab.title),
        hint: lab.id,
        run: () => router.push(labHref(lab.id, "overview")),
      });
    }
    return list;
  }, [currentLabId, labs, router]);

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return items;
    return items.filter((item) =>
      `${item.label} ${item.hint ?? ""}`.toLowerCase().includes(value),
    );
  }, [items, query]);

  useEffect(() => {
    setActive((index) => Math.min(index, Math.max(filtered.length - 1, 0)));
  }, [filtered.length]);

  if (!open) return null;

  const choose = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="ws-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="ws-dialog ws-palette"
        role="dialog"
        aria-modal="true"
        aria-label={en.workspace.palette.title}
      >
        <div className="ws-palette-search">
          <Search size={15} />
          <input
            ref={inputRef}
            value={query}
            placeholder={en.workspace.palette.placeholder}
            aria-label={en.workspace.palette.placeholder}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((index) => (filtered.length ? (index + 1) % filtered.length : 0));
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) =>
                  filtered.length ? (index - 1 + filtered.length) % filtered.length : 0,
                );
              }
              if (event.key === "Enter") {
                event.preventDefault();
                choose(filtered[active]);
              }
            }}
          />
        </div>

        <ul className="ws-palette-list" role="listbox" aria-label={en.workspace.palette.title}>
          {filtered.length === 0 ? (
            <li className="ws-palette-empty">{en.workspace.palette.noResults}</li>
          ) : (
            filtered.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  data-active={index === active ? "true" : "false"}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(item)}
                >
                  <span>{item.label}</span>
                  {item.hint ? <small>{item.hint}</small> : null}
                  {index === active ? <CornerDownLeft size={12} /> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
