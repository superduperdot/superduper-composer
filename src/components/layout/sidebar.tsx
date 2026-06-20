"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  GitBranch,
  BookTemplate,
  Wallet,
  Building2,
  Landmark,
  ArrowLeftRight,
  Activity,
  Link as LinkIcon,
  Bell,
  Menu,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const mainNav = [
  { label: "Dashboard", href: "/overview", icon: LayoutDashboard },
  { label: "Workflows", href: "/workflows", icon: GitBranch },
  { label: "Templates", href: "/templates", icon: BookTemplate },
  { label: "Addresses", href: "/wallets", icon: Wallet },
  { label: "Bank Accounts", href: "/bank-accounts", icon: Building2 },
  { label: "Automations", href: "/deposit-accounts", icon: Landmark },
  { label: "Transfers", href: "/transfers", icon: ArrowLeftRight },
  { label: "Runs", href: "/runs", icon: Activity },
];

const settingsNav = [
  { label: "Connections", href: "/settings/connections", icon: LinkIcon },
  { label: "Notifications", href: "/settings/notifications", icon: Bell },
];

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="fixed top-3 left-3 z-50 lg:hidden"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close menu" : "Open menu"}
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-border bg-surface transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-border px-5">
          <div className="h-7 w-7 rounded-[var(--radius-md)] bg-accent flex items-center justify-center">
            <GitBranch className="h-4 w-4 text-[#09090b]" />
          </div>
          <span className="text-lg font-semibold text-accent">Composer</span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {mainNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors",
                    isActive(item.href)
                      ? "bg-accent-muted text-accent"
                      : "text-text-2 hover:bg-surface-raised hover:text-text-1",
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="my-4 h-px bg-border" />

          <p className="px-3 pb-2 text-xs font-medium uppercase tracking-wider text-text-3">
            Settings
          </p>
          <ul className="space-y-1">
            {settingsNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors",
                    isActive(item.href)
                      ? "bg-accent-muted text-accent"
                      : "text-text-2 hover:bg-surface-raised hover:text-text-1",
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-border px-5 py-3">
          <p className="text-[11px] font-medium text-text-3 tracking-wide">Super Duper Composer</p>
          <p className="text-[10px] text-text-3/60 mt-0.5">MIT License</p>
        </div>
      </aside>
    </>
  );
}
