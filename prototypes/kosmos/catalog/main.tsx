import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import "./catalog.css";
import "@proto/glass";
import { Catalog } from "./catalog";

// For scripts/catalog-screens.mjs: clear the toasts through Sonner. Removing their nodes by hand
// crashes React on the next toast.
Object.assign(window, { dismissCatalogToasts: () => toast.dismiss() });

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from catalog.html");
createRoot(root).render(
  <StrictMode>
    <Catalog />
  </StrictMode>,
);
