import { init } from "@sentry/electron/renderer";

export function startErrorReports(): void {
  if (!("__SENTRY_IPC__" in window)) return;
  init({ beforeBreadcrumb: () => null });
}
