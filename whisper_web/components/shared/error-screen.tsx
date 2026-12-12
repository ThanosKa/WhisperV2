import { EmptyState } from "@whisper/ui/components/empty";

export function ErrorScreen({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex min-h-full items-center justify-center bg-background p-8">
      <EmptyState
        variant="error"
        title={title}
        description="The Whisper desktop app did not answer."
        onRetry={onRetry}
      />
    </div>
  );
}
