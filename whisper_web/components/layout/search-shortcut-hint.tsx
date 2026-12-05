"use client";

import { type SearchQuery } from "./search-query";

type SearchShortcut = "#" | "?";

const ACTIVE_SHORTCUT = {
  empty: null,
  help: "?",
  title: null,
  all: "#",
} satisfies Record<SearchQuery["kind"], SearchShortcut | null>;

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

export function SearchShortcutHint({ query }: { query: SearchQuery }) {
  const activeShortcut = ACTIVE_SHORTCUT[query.kind];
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
