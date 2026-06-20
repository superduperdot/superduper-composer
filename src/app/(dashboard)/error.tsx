"use client";

import { useEffect } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error boundary:", error);
  }, [error]);

  return (
    <>
      <Header title="Error" />
      <div className="flex items-center justify-center p-6" style={{ minHeight: "calc(100vh - 3.5rem)" }}>
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <CardTitle>Something went wrong</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-text-2">
              An error occurred while loading this page. Please try again.
            </p>
            {error.digest && (
              <p className="mt-3 font-mono text-xs text-text-3">
                Error ID: {error.digest}
              </p>
            )}
          </CardContent>
          <CardFooter className="justify-center">
            <Button onClick={reset}>Try again</Button>
          </CardFooter>
        </Card>
      </div>
    </>
  );
}
