import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";
import "@proto/glass";
import { installFakeApi } from "@proto/fake/main";
import { Harness } from "@proto/harness/harness";

installFakeApi();

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");
createRoot(root).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
);
