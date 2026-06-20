import { Header } from "@/components/layout/header";

export default function DashboardLoading() {
  return (
    <>
      <Header title="" />
      <div className="p-6 space-y-6" role="status" aria-busy={true} aria-label="Loading content">
        {/* Title skeleton */}
        <div className="h-7 w-48 animate-pulse rounded-[var(--radius-sm)] bg-surface" />

        {/* Stat cards row */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[var(--radius-lg)] border border-border bg-surface-raised"
            />
          ))}
        </div>

        {/* Content area */}
        <div className="h-64 animate-pulse rounded-[var(--radius-lg)] border border-border bg-surface-raised" />
      </div>
    </>
  );
}
