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

        // Check if we have a valid session cookie
        const cookie = document.cookie
          .split("; ")
          .find((c) => c.startsWith("session="));
        const token = cookie?.split("=")[1];

        if (!token) {
          router.replace("/login");
          return;
        }

        // Validate session by hitting a protected endpoint
        const authRes = await fetch("/api/accounts", {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (authRes.ok) {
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
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
    </div>
  );
}
