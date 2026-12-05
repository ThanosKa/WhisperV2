"use client";

import { LoadMoreSentinel } from "@/components/shared/load-more-sentinel";
import { Search, MessageSquare, HelpCircle } from "lucide-react";
import { type Session } from "@/lib/api/types";
import { sessionDisplay } from "@/components/activity/session-display";
import { TryAgain } from "@/components/shared/try-again";
import { type PagedList } from "@/hooks/use-paged-list";
import { type SearchQuery } from "./search-query";

function SearchResultRow({
  result,
  onSelect,
}: {
  result: Session;
  onSelect: (sessionId: string) => void;
}) {
  const display = sessionDisplay(result);

  return (
    <button
      type="button"
      className="w-full text-left p-3 hover:bg-muted/50 cursor-pointer transition-colors rounded-sm"
      onClick={() => onSelect(result.id)}
    >
      <div className="flex items-start gap-3">
        <MessageSquare className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="text-sm font-medium truncate">{display.title}</h3>
            <span
              className={`capitalize inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${display.tint} ${display.ink}`}
            >
              {display.label}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {display.started?.dateTime}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}

type ListedProps = {
  searchQuery: string;
  list: PagedList;
  onReachEnd: () => void;
  onRetry: () => void;
  onSelect: (sessionId: string) => void;
};

function Listed({
  searchQuery,
  list,
  onReachEnd,
  onRetry,
  onSelect,
}: ListedProps) {
  switch (list.kind) {
    case "loading":
      return (
        <div className="p-6 text-center">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary mx-auto mb-3"></div>
          <p className="text-muted-foreground text-sm">Searching...</p>
        </div>
      );
    case "idle":
      return <NoResults searchQuery={searchQuery} />;
    case "failed":
      return (
        <div className="p-6">
          <TryAgain
            message="Could not search your conversations."
            onRetry={onRetry}
          />
        </div>
      );
    case "ready":
    case "loadingMore":
      break;
    default: {
      const _exhaustive: never = list;
      return _exhaustive;
    }
  }
  if (list.items.length === 0) return <NoResults searchQuery={searchQuery} />;
  return (
    <div className="divide-y">
      {list.items.map((result) => (
        <SearchResultRow key={result.id} result={result} onSelect={onSelect} />
      ))}
      {list.kind === "loadingMore" && (
        <div className="p-4 text-center">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary mx-auto mb-2"></div>
          <p className="text-muted-foreground text-xs">Loading more...</p>
        </div>
      )}
      {list.nextOffset === null ? (
        <div className="text-center py-4 text-muted-foreground text-xs">
          End.
        </div>
      ) : (
        <LoadMoreSentinel testId="search-sentinel" onVisible={onReachEnd} />
      )}
    </div>
  );
}

function NoResults({ searchQuery }: { searchQuery: string }) {
  return (
    <div className="p-6 text-center">
      <Search className="h-8 w-8 text-muted-foreground/50 mx-auto mb-3" />
      <p className="text-muted-foreground text-sm">
        No results found for &quot;{searchQuery}&quot;
      </p>
    </div>
  );
}

export function SearchResults({
  query,
  ...listed
}: ListedProps & { query: Exclude<SearchQuery, { kind: "empty" }> }) {
  return (
    <div className="max-h-[400px] overflow-y-auto">
      {query.kind === "help" ? (
        <div className="p-6 text-center">
          <HelpCircle className="h-8 w-8 text-muted-foreground/60 mx-auto mb-3" />
          <h3 className="font-medium text-base mb-2">Help with searching</h3>
          <p className="text-muted-foreground text-sm">
            Use this tool to quickly search for activity across Whisper.
          </p>
        </div>
      ) : (
        <Listed {...listed} />
      )}
    </div>
  );
}
