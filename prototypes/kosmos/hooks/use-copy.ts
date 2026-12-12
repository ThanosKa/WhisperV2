"use client";

import * as React from "react";

const copiedFor = 2000;

type CopyResult = "idle" | "copied" | "failed";

type Clipboard = { writeText: (text: string) => Promise<void> };

async function copyText({
  text,
  clipboard = globalThis.navigator?.clipboard ?? null,
}: {
  text: string;
  clipboard?: Clipboard | null;
}): Promise<"copied" | "failed"> {
  if (!clipboard) return "failed";
  try {
    await clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

function useCopy({
  text,
  onFailure,
}: {
  text: string;
  onFailure?: () => void;
}) {
  const [last, setLast] = React.useState<{
    text: string;
    result: CopyResult;
  } | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    clearTimeout(timer.current);
    setLast(null);
    void copyText({ text }).then((result) => {
      if (result === "failed") onFailure?.();
      setLast({ text, result });
      if (result === "copied")
        timer.current = setTimeout(() => setLast(null), copiedFor);
    });
  };
  return [last?.text === text ? last.result : "idle", copy] as const;
}

export { copyText, useCopy, type CopyResult };
