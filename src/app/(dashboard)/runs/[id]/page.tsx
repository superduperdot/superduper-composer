"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  CheckCircle,
  XCircle,
  Clock,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { timeAgo } from "@/lib/utils";

interface RunDetail {
  id: string;
  workflowId: string;
  workflowName: string;
  status: "running" | "completed" | "failed" | "pending";
  triggerType: string;
  triggerPayload: unknown;
  startedAt: string | null;
  completedAt: string | null;
  duration: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  cfWorkflowInstanceId: string | null;
}

interface StepRun {
  id: string;
  stepId: string;
  stepType: string;
  status: string;
  attemptCount: number;
  input: unknown;
  output: unknown;
  braleTransferId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  duration: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

interface RunEvent {
  id: string;
  stepRunId: string | null;
  eventType: string;
  message: string;
  metadata: unknown;
  createdAt: string;
}

const statusVariant: Record<string, "success" | "error" | "default" | "secondary"> = {
  completed: "success",
  succeeded: "success",
  running: "default",
  failed: "error",
  pending: "secondary",
  skipped: "secondary",
};

const statusIcon: Record<string, React.ReactNode> = {
  completed: <CheckCircle className="h-4 w-4 text-success" />,
  succeeded: <CheckCircle className="h-4 w-4 text-success" />,
  running: <Clock className="h-4 w-4 text-accent animate-pulse" />,
  failed: <XCircle className="h-4 w-4 text-error" />,
  pending: <Clock className="h-4 w-4 text-text-3" />,
  skipped: <Clock className="h-4 w-4 text-text-3" />,
};

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-6 w-40 animate-pulse rounded bg-surface-raised" />
              <div className="h-4 w-24 animate-pulse rounded bg-surface-raised" />
            </div>
            <div className="h-6 w-20 animate-pulse rounded bg-surface-raised" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-3 w-12 animate-pulse rounded bg-surface-raised" />
                <div className="h-4 w-20 animate-pulse rounded bg-surface-raised" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Step Timeline</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded bg-surface-raised" />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [run, setRun] = useState<RunDetail | null>(null);
  const [stepRuns, setStepRuns] = useState<StepRun[]>([]);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/runs/${id}`);
        if (res.status === 404) {
          setError("Run not found");
          return;
        }
        if (!res.ok) throw new Error("Failed to load run");
        const data = await res.json();
        setRun(data.run);
        setStepRuns(data.stepRuns ?? []);
        setEvents(data.events ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load run");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <>
        <Header title="Run Detail" />
        <div className="p-6"><DetailSkeleton /></div>
      </>
    );
  }

  if (error || !run) {
    return (
      <>
        <Header title="Run Detail" />
        <div className="p-6">
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="h-10 w-10 text-error mb-3" />
              <p className="text-sm font-medium text-text-2">{error ?? "Run not found"}</p>
              <p className="text-xs text-text-3 mt-1">Run ID: {id}</p>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="Run Detail" />
      <div className="p-6 space-y-6">
        {/* Run summary */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>{run.workflowName}</CardTitle>
                <p className="text-sm text-text-2 mt-1">Run {id.slice(0, 8)}</p>
              </div>
              <Badge variant={statusVariant[run.status] ?? "secondary"}>{run.status}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-text-3">Status</p>
                <div className="flex items-center gap-1.5 mt-1">
                  {statusIcon[run.status]}
                  <p className="text-sm font-medium text-text-1">{run.status}</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-text-3">Trigger</p>
                <p className="text-sm font-medium text-text-1 mt-1">{run.triggerType}</p>
              </div>
              <div>
                <p className="text-xs text-text-3">Started</p>
                <p className="text-sm font-medium text-text-1 mt-1">
                  {run.startedAt ? timeAgo(run.startedAt) : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-3">Duration</p>
                <p className="text-sm font-medium text-text-1 mt-1">{run.duration ?? "—"}</p>
              </div>
            </div>

            {run.errorMessage && (
              <div className="mt-4 rounded-[var(--radius-md)] border border-error/30 bg-error/5 px-3 py-2">
                <p className="text-xs font-medium text-error">
                  {run.errorCode ? `${run.errorCode}: ` : ""}{run.errorMessage}
                </p>
              </div>
            )}

            {run.triggerPayload != null && (
              <div className="mt-4">
                <p className="text-xs text-text-3 mb-1">Trigger Payload</p>
                <pre className="rounded-[var(--radius-md)] bg-surface px-3 py-2 text-xs font-mono text-text-2 overflow-x-auto max-h-40">
                  {JSON.stringify(run.triggerPayload as Record<string, unknown>, null, 2)}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step timeline */}
        <Card>
          <CardHeader>
            <CardTitle>Step Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            {stepRuns.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-sm text-text-2">No step data available</p>
                <p className="text-xs text-text-3 mt-1">
                  Step details will appear here when a real run executes.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {stepRuns.map((step, idx) => (
                  <div
                    key={step.id}
                    className="flex items-start gap-3 rounded-[var(--radius-md)] border border-border p-3"
                  >
                    <div className="mt-0.5">
                      {statusIcon[step.status] ?? <Clock className="h-4 w-4 text-text-3" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-text-3">#{idx + 1}</span>
                          <span className="text-sm font-medium text-text-1">{step.stepType}</span>
                          <Badge variant={statusVariant[step.status] ?? "secondary"} className="text-[10px]">
                            {step.status}
                          </Badge>
                        </div>
                        <span className="text-xs font-mono text-text-3 shrink-0">
                          {step.duration ?? "—"}
                        </span>
                      </div>
                      {step.errorMessage && (
                        <p className="text-xs text-error mt-1">{step.errorMessage}</p>
                      )}
                      {step.braleTransferId && (
                        <p className="text-xs text-text-3 mt-1">
                          Transfer:{" "}
                          <Link
                            href={`/transfers/${step.braleTransferId}`}
                            className="text-accent hover:underline inline-flex items-center gap-1"
                          >
                            {step.braleTransferId}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Event log */}
        <Card>
          <CardHeader>
            <CardTitle>Event Log</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-sm text-text-2">No events recorded</p>
                <p className="text-xs text-text-3 mt-1">
                  Events will be logged chronologically during execution.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {events.map((event) => (
                  <div
                    key={event.id}
                    className="flex items-start gap-3 rounded-[var(--radius-md)] px-3 py-2 hover:bg-surface-raised/50 transition-colors"
                  >
                    <span className="text-[10px] font-mono text-text-3 shrink-0 mt-0.5 w-16 text-right">
                      {event.createdAt ? timeAgo(event.createdAt) : "—"}
                    </span>
                    <Badge variant="secondary" className="text-[10px] shrink-0">{event.eventType}</Badge>
                    <span className="text-xs text-text-2 min-w-0">{event.message}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Advanced section */}
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="text-text-3"
          >
            {showAdvanced ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            Advanced
          </Button>
          {showAdvanced && (
            <Card className="mt-2">
              <CardContent className="p-4">
                <div className="space-y-2 text-xs font-mono text-text-3">
                  <p>Run ID: {run.id}</p>
                  <p>Workflow ID: {run.workflowId}</p>
                  <p>CF Workflow Instance: {run.cfWorkflowInstanceId ?? "—"}</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
