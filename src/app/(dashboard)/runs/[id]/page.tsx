"use client";

import { use, useState } from "react";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle, Clock, ChevronDown, ChevronRight } from "lucide-react";

const statusVariant = {
  completed: "success" as const,
  running: "default" as const,
  failed: "error" as const,
  pending: "secondary" as const,
  skipped: "secondary" as const,
};

const statusIcon = {
  completed: <CheckCircle className="h-4 w-4 text-success" />,
  running: <Clock className="h-4 w-4 text-accent animate-pulse" />,
  failed: <XCircle className="h-4 w-4 text-error" />,
  pending: <Clock className="h-4 w-4 text-text-3" />,
  skipped: <Clock className="h-4 w-4 text-text-3" />,
};

export default function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <>
      <Header title="Run Detail" />
      <div className="p-6 space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Run {id.slice(0, 8)}</CardTitle>
                <p className="text-sm text-text-2 mt-1">No run data available</p>
              </div>
              <Badge variant="secondary">No data</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-text-3">Status</p>
                <p className="text-sm font-medium text-text-2 mt-1">—</p>
              </div>
              <div>
                <p className="text-xs text-text-3">Trigger</p>
                <p className="text-sm font-medium text-text-2 mt-1">—</p>
              </div>
              <div>
                <p className="text-xs text-text-3">Started</p>
                <p className="text-sm font-medium text-text-2 mt-1">—</p>
              </div>
              <div>
                <p className="text-xs text-text-3">Completed</p>
                <p className="text-sm font-medium text-text-2 mt-1">—</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Step Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-text-2">No step data available</p>
              <p className="text-xs text-text-3 mt-1">
                Step details will appear here when a real run executes.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Event Log</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-text-2">No events recorded</p>
              <p className="text-xs text-text-3 mt-1">
                Events will be logged chronologically during execution.
              </p>
            </div>
          </CardContent>
        </Card>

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
                  <p>Run ID: {id}</p>
                  <p>Brale Transfer IDs: —</p>
                  <p>Internal correlation: —</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
