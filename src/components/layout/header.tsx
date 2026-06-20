"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export function Header({ title, description, actions }: HeaderProps) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => setAuthenticated(d.authenticated === true))
      .catch(() => setAuthenticated(false));
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const isConnected = authenticated !== false;
  const dotColor = isConnected ? "bg-accent" : "bg-error";
  const label = isConnected ? "Connected" : "Disconnected";

  return (
    <header className="border-b border-border bg-surface" suppressHydrationWarning>
      <div className="flex h-14 items-center justify-between px-6">
        <h1 className="text-lg font-semibold text-text-1">{title}</h1>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-text-2">
            <span className="relative flex h-2 w-2">
              {isConnected && (
                <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${dotColor} opacity-75`} />
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${dotColor}`} />
            </span>
            <span className="hidden sm:inline">{label}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout} className="text-text-2" aria-label="Log out">
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Log out</span>
          </Button>
        </div>
      </div>
      {(description || actions) && (
        <div className="flex items-center justify-between gap-4 px-6 pb-4 pt-1">
          {description && (
            <p className="text-sm text-text-2">{description}</p>
          )}
          {actions && (
            <div className="ml-auto flex items-center gap-3 shrink-0">
              {actions}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
