export function TryAgain({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="text-center">
      <p className="text-ink">{message}</p>
      <button className="mt-4 text-info-strong underline" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
