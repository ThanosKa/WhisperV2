"use client";

import { Button } from "@whisper/ui/components/button";
import "./kosmos-proof.css";

export default function KosmosProofPage() {
  return (
    <div className="p-8">
      <Button variant="primary" data-testid="kosmos-proof-button">
        Shared Kosmos button
      </Button>
    </div>
  );
}
