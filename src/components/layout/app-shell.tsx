"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Landmark,
  HandCoins,
  Settings,
} from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { CurrencyToggle } from "@/components/layout/currency-toggle";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { NavTab } from "@/components/layout/nav-tab";
import type { DisplayCurrency } from "@/lib/db/schema";

const links = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/transactions", label: "Activity", icon: ArrowLeftRight },
  { href: "/land", label: "Lots", icon: Landmark },
  { href: "/loans", label: "Loans", icon: HandCoins },
  { href: "/settings", label: "Settings", icon: Settings },
];

const extraTitles: Array<{ prefix: string; label: string }> = [
  { prefix: "/snapshots", label: "Snapshots" },
  { prefix: "/pagos", label: "Lots" },
  { prefix: "/sync", label: "Settings" },
  { prefix: "/fire", label: "Settings" },
  { prefix: "/compliance", label: "Settings" },
  { prefix: "/reconciliation", label: "Settings" },
  { prefix: "/uses", label: "Uses" },
];

function pageTitle(pathname: string) {
  const tab = links.find((l) => pathname.startsWith(l.href));
  if (tab) return tab.label;
  return extraTitles.find((t) => pathname.startsWith(t.prefix))?.label ?? APP_NAME;
}

export function AppShell({
  children,
  displayCurrency,
}: {
  children: React.ReactNode;
  displayCurrency: DisplayCurrency;
}) {
  const pathname = usePathname();
  const title = pageTitle(pathname);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <header className="ios-blur sticky top-0 z-40 border-b border-[var(--separator)]">
        <div className="relative">
          <Suspense fallback={null}>
            <NavigationProgress />
          </Suspense>
          <div
            className="mx-auto max-w-lg px-5"
            style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
          >
            <div className="flex h-11 items-center justify-between gap-3">
              <p key={title} className="ios-headline animate-title leading-none">
                {title}
              </p>
              <CurrencyToggle current={displayCurrency} />
            </div>
          </div>
        </div>
      </header>

      <div
        className="mx-auto max-w-lg px-5 pt-3 md:pb-12"
        style={{ paddingBottom: "calc(var(--tabbar-h) + 28px)" }}
      >
        <aside className="mb-6 hidden md:block">
          <nav className="flex rounded-full bg-[var(--surface-3)] p-1">
            {links.map((l) => (
              <NavTab
                key={l.href}
                href={l.href}
                label={l.label}
                icon={l.icon}
                active={pathname.startsWith(l.href)}
                desktop
              />
            ))}
          </nav>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>

      <nav
        className="ios-blur-nav fixed inset-x-0 bottom-0 z-40 border-t border-[var(--separator)] md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {links.map((l) => (
            <li key={l.href}>
              <NavTab
                href={l.href}
                label={l.label}
                icon={l.icon}
                active={pathname.startsWith(l.href)}
              />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
