import { StrictMode, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

export function mountWindow({ app }: { app: ReactNode }): void {
  const container = document.getElementById("root");
  if (container === null)
    throw new Error("The window page has no #root element");
  const root = createRoot(container);
  flushSync(() => root.render(<StrictMode>{app}</StrictMode>));
}
