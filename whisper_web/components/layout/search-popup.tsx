"use client";

import { useState, useRef } from "react";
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
import {
  ActiveShortcutListener,
  SearchShortcutHint,
  useActiveShortcut,
} from "./search-shortcut-hint";

type SearchPopupProps = {
  isOpen: boolean;
  onClose: () => void;
};

const parseQuery = (rawQuery: string) => {
  const trimmed = rawQuery.trim();
  const isSummaryScope = trimmed.startsWith("#");
  const scope: "all" | "title" = isSummaryScope ? "all" : "title";
  return {
    trimmed,
    query: isSummaryScope ? trimmed.slice(1).trim() : trimmed,
    scope,
  };
};

const SEARCH_DEBOUNCE_MS = 300;

export function SearchPopup({ isOpen, onClose }: SearchPopupProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const results = usePagedList();
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { activeShortcut, setActiveShortcut } = useActiveShortcut({ isOpen });

  const focusInput = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    node?.focus();
  };

  const handleSearch = (rawQuery: string) => {
    const { trimmed, query, scope } = parseQuery(rawQuery);
    if (!trimmed) {
      results.clear();
      return;
    }
    results.load({
      fetchPage: (offset) =>
        searchConversationsPage({ query, scope, offset, limit: 10 }),
      errorContext: "Failed to search conversations",
    });
  };

  const updateQuery = (query: string) => {
    setSearchQuery(query);
    const trimmedQuery = query.trim();
    if (!trimmedQuery || trimmedQuery === "?") results.clear();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateQuery(e.target.value);
  };

  const searchable = searchQuery.trim() !== "" && searchQuery.trim() !== "?";

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {isOpen && (
        <ActiveShortcutListener
          inputRef={inputRef}
          onShortcutChange={setActiveShortcut}
        />
      )}
      {searchable && (
        <ResetAfter
          key={searchQuery}
          ms={SEARCH_DEBOUNCE_MS}
          onElapsed={() => handleSearch(searchQuery)}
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
                onChange={handleInputChange}
                className="pl-8"
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                updateQuery("");
                setActiveShortcut(null);
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {searchQuery && (
            <SearchResults
              searchQuery={searchQuery}
              list={results.list}
              onReachEnd={results.loadMore}
              onSelect={(sessionId) => {
                router.push(`/activity/details?sessionId=${sessionId}`);
                onClose();
              }}
            />
          )}

          <SearchShortcutHint activeShortcut={activeShortcut} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
