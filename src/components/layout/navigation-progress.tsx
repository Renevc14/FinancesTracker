"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

function routeKey(pathname: string, search: string) {
  const q = search.startsWith("?") ? search.slice(1) : search;
  return q ? `${pathname}?${q}` : pathname;
}

export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [active, setActive] = useState(false);
  const startedAt = useRef(0);
  const current = routeKey(pathname, search.toString());

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:")) return;
      let next: URL;
      try {
        next = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (next.origin !== window.location.origin) return;
      const dest = routeKey(next.pathname, next.search);
      if (dest === routeKey(window.location.pathname, window.location.search)) {
        return;
      }
      startedAt.current = Date.now();
      setActive(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (startedAt.current <= 0) return;
    const elapsed = Date.now() - startedAt.current;
    const wait = Math.max(160, 420 - elapsed);
    const timer = window.setTimeout(() => {
      startedAt.current = 0;
      setActive(false);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [current]);

  return (
    <div
      className={cn("nav-progress", active && "is-active")}
      aria-hidden={!active}
    >
      <div className="nav-progress-bar" />
    </div>
  );
}
