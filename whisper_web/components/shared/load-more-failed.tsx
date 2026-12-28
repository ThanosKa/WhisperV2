"use client";

import { Button } from "@whisper/ui/components/button";

export function LoadMoreFailed({
  what,
  onRetry,
}: {
  what: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 px-3 py-3 text-small text-muted-foreground">
      <p role="alert">Could not load more {what}.</p>
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
