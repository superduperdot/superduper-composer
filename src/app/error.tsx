"use client";

import { useEffect } from "react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Root error boundary:", error);
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-bg p-4 font-sans text-text-1 antialiased">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <CardTitle>Something went wrong</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-text-2">
              An unexpected error occurred. Please try again, or contact support
              if the problem persists.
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
      </body>
    </html>
  );
}
