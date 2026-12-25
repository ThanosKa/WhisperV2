import { Loader2 } from "lucide-react";

export function LoadingScreen() {
  return (
    <output className="flex min-h-full items-center justify-center bg-background text-muted-foreground">
      <Loader2
        aria-hidden
        className="size-5 motion-safe:animate-spin motion-reduce:animate-pulse"
      />
      <span className="sr-only">Loading...</span>
    </output>
  );
}
