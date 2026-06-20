"use client";

import dynamic from "next/dynamic";

const Sidebar = dynamic(() => import("@/components/layout/sidebar").then(m => m.Sidebar), { ssr: false });

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-bg" suppressHydrationWarning>
      <Sidebar />
      <div className="lg:pl-60">
        <main className="min-h-screen" suppressHydrationWarning>{children}</main>
      </div>
    </div>
  );
}
