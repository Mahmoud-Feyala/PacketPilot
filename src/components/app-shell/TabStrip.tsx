"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { en } from "@/lib/i18n/en";
import { TABS, isTab, labHref } from "@/lib/workspace/routes";

export function TabStrip({ id }: { id: string }) {
  const pathname = usePathname();
  const active = pathname?.split("/").filter(Boolean).pop();

  return (
    <nav className="ws-tabs" role="tablist" aria-label={en.workspace.nav.labs}>
      {TABS.map((tab) => {
        const selected = isTab(active) && active === tab;
        return (
          <Link
            key={tab}
            className="ws-tab"
            role="tab"
            aria-selected={selected}
            href={labHref(id, tab)}
            scroll={false}
          >
            {en.workspace.tabs[tab]}
          </Link>
        );
      })}
    </nav>
  );
}
