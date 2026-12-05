"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { searchConversationsPage } from "@/lib/api/conversations";
import { usePagedList } from "@/hooks/use-paged-list";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ResetAfter } from "@/components/shared/reset-after";
import { SearchResults } from "./search-results";
import { SearchShortcutHint } from "./search-shortcut-hint";
import { parseQuery, type SearchQuery } from "./search-query";

type SearchPopupProps = {
  isOpen: boolean;
  onClose: () => void;
};

const SEARCH_DEBOUNCE_MS = 300;

const focusInput = (node: HTMLInputElement | null) => {
  node?.focus();
};

const searchFor = (query: Extract<SearchQuery, { kind: "title" | "all" }>) => ({
  fetchPage: (offset: number) =>
    searchConversationsPage({
      query: query.text,
      scope: query.kind,
      offset,
      limit: 10,
    }),
  errorContext: "Failed to search conversations",
});

export function SearchPopup({ isOpen, onClose }: SearchPopupProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const results = usePagedList();
  const router = useRouter();
  const query = parseQuery(searchQuery);

  const updateQuery = (raw: string) => {
    setSearchQuery(raw);
    const next = parseQuery(raw);
    if (next.kind === "empty" || next.kind === "help") results.clear();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {(query.kind === "title" || query.kind === "all") && (
        <ResetAfter
          key={searchQuery}
          ms={SEARCH_DEBOUNCE_MS}
          onElapsed={() => results.load(searchFor(query))}
        />
      )}
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" />
            Search Conversations
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="flex flex-col gap-4 pb-5">
          <div className="flex items-center space-x-2">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                ref={focusInput}
                type="text"
                placeholder="Search conversations..."
                value={searchQuery}
                onChange={(e) => updateQuery(e.target.value)}
                className="pl-8"
              />
            </div>
            <Button variant="ghost" size="sm" onClick={() => updateQuery("")}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          {query.kind !== "empty" && (
            <SearchResults
              query={query}
              searchQuery={searchQuery}
              list={results.list}
              onReachEnd={results.loadMore}
              onRetry={results.retry}
              onSelect={(sessionId) => {
                router.push(`/activity/details?sessionId=${sessionId}`);
                onClose();
              }}
            />
          )}

          <SearchShortcutHint query={query} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
