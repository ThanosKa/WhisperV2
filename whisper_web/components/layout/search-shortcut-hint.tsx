"use client";

import { useState, type RefObject } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";

export type SearchShortcut = "#" | "?";

const toShortcut = (char: string): SearchShortcut | null => {
  if (char === "#") return "#";
  if (char === "?") return "?";
  return null;
};

/** Which of the '#' and '?' shortcuts the first character of the input is, so the hint can light it up. */
export function useActiveShortcut({ isOpen }: { isOpen: boolean }) {
  const [activeShortcut, setActiveShortcut] = useState<SearchShortcut | null>(
    null,
  );

  if (!isOpen && activeShortcut !== null) {
    setActiveShortcut(null);
  }

  return { activeShortcut, setActiveShortcut };
}

/** Watches the keys typed into the open search input and reports which shortcut it starts with. Render it only while the popup is open. */
export function ActiveShortcutListener({
  inputRef,
  onShortcutChange,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  onShortcutChange: (shortcut: SearchShortcut | null) => void;
}) {
  useMountEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!inputRef.current) return;
      const isAtStart =
        inputRef.current.selectionStart === 0 &&
        inputRef.current.selectionEnd === 0;
      const pressedShortcut = toShortcut(e.key);
      if (pressedShortcut && isAtStart) {
        onShortcutChange(pressedShortcut);
      } else if (e.key.length === 1) {
        const nextFirstChar = e.key;
        if (nextFirstChar !== "#" && nextFirstChar !== "?") {
          onShortcutChange(null);
        }
      } else if (e.key === "Backspace" || e.key === "Delete") {
        setTimeout(() => {
          const val = inputRef.current?.value || "";
          const first = val.charAt(0);
          onShortcutChange(toShortcut(first));
        }, 0);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });
  return null;
}

function ShortcutKey({
  shortcut,
  activeShortcut,
}: {
  shortcut: SearchShortcut;
  activeShortcut: SearchShortcut | null;
}) {
  return (
    <span
      className={`mx-2 px-1.5 py-0.5 rounded-sm text-xs font-mono transition-all duration-200 ${
        activeShortcut === shortcut
          ? "bg-primary text-primary-foreground border-primary shadow-md"
          : "bg-background border"
      }`}
    >
      {shortcut}
    </span>
  );
}

export function SearchShortcutHint({
  activeShortcut,
}: {
  activeShortcut: SearchShortcut | null;
}) {
  return (
    <div className="px-3 py-2 bg-muted/50 rounded-md">
      <div className="flex items-center text-sm text-muted-foreground">
        <span>Type</span>
        <ShortcutKey shortcut="#" activeShortcut={activeShortcut} />
        <span>to access summaries,</span>
        <ShortcutKey shortcut="?" activeShortcut={activeShortcut} />
        <span>for help.</span>
      </div>
    </div>
  );
}
