import { StrictMode, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { startErrorReports } from "./error-reports";

export function mountWindow({ app }: { app: ReactNode }): void {
  startErrorReports();
  const container = document.getElementById("root");
  if (container === null)
    throw new Error("The window page has no #root element");
  const root = createRoot(container);
  flushSync(() => root.render(<StrictMode>{app}</StrictMode>));
}
