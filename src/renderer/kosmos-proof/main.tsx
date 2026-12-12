import "./kosmos-proof.css";
import { Button } from "@whisper/ui/components/button";
import { createRoot } from "react-dom/client";

const container = document.getElementById("root");
if (container === null) throw new Error("The proof page has no #root element");
createRoot(container).render(
  <Button variant="primary" data-testid="kosmos-proof-button">
    Shared Kosmos button
  </Button>,
);
