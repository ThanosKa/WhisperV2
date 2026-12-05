export function LoadingScreen({
  background = "bg-canvas",
}: {
  background?: "bg-canvas" | "bg-session-loading";
}) {
  return (
    <div
      className={`min-h-screen ${background} flex items-center justify-center`}
    >
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-muted mx-auto"></div>
        <p className="mt-4 text-ink-muted">Loading...</p>
      </div>
    </div>
  );
}
