"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

/** Recharts measures the container on the client; skip SVG until mount. */
export function ClientOnlyChart({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  if (!mounted) {
    return (
      <div
        className={cn("skeleton rounded-[var(--radius-lg)]", className)}
        aria-hidden
      />
    );
  }
  return <>{children}</>;
}
