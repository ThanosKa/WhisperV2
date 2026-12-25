export function reportError({
  context,
  error,
}: {
  context: string;
  error: unknown;
}): void {
  // oxlint-disable-next-line no-console -- the dashboard has no logger, so the browser console is the only place a failed request shows up
  console.error(context, error);
}
