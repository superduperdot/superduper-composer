"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function RootPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    async function check() {
      try {
        const statusRes = await fetch("/api/config/status");
        const { configured } = await statusRes.json();

        if (!configured) {
          router.replace("/setup");
          return;
        }

        const sessionRes = await fetch("/api/auth/session");
        const { authenticated } = await sessionRes.json();

        if (authenticated) {
          router.replace("/overview");
        } else {
          router.replace("/login");
        }
      } catch {
        router.replace("/setup");
      } finally {
        setChecking(false);
      }
    }

    check();
  }, [router]);

  if (!checking) return null;

  return (
    <div className="flex min-h-screen items-center justify-center" role="status" aria-busy={true} aria-label="Loading">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
    </div>
  );
}
