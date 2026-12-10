"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)] transition-opacity duration-150",
        pending ? "opacity-100" : "opacity-0",
      )}
    />
  );
}

export function NavTab({
  href,
  label,
  icon: Icon,
  active,
  desktop = false,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  desktop?: boolean;
}) {
  if (desktop) {
    return (
      <Link
        href={href}
        className={cn(
          "ios-pressable relative flex-1 rounded-full px-2 py-2 text-center text-[13px] font-semibold tracking-tight transition-colors duration-200",
          active
            ? "bg-[var(--surface)] text-[var(--ink)] shadow-[0_0.5px_1px_rgba(0,0,0,0.12)]"
            : "text-[var(--muted)]",
        )}
      >
        {label}
        <PendingHint />
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className={cn(
        "ios-pressable relative flex min-h-[49px] flex-col items-center justify-center gap-0.5 px-1 pt-1.5 text-[10px] font-medium transition-colors duration-200",
        active ? "text-[var(--accent)]" : "text-[var(--muted)]",
      )}
    >
      <span className="relative">
        <Icon
          size={24}
          strokeWidth={active ? 2.2 : 2}
          aria-hidden
          className="transition-[stroke-width] duration-200"
        />
        <PendingHint />
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}
