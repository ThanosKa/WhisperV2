import { useState } from "react";
import { ResetAfter } from "./reset-after";

const COPIED_FOR_MS = 1500;

export function useCopied() {
  const [copies, setCopies] = useState(0);
  return {
    copied: copies > 0,
    markCopied: () => setCopies((count) => count + 1),
    resetTimer:
      copies > 0 ? (
        <ResetAfter
          key={copies}
          ms={COPIED_FOR_MS}
          onElapsed={() => setCopies(0)}
        />
      ) : null,
  };
}
