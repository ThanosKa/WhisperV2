"use client";

import { useEffectEvent, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { searchConversationsPage } from "@/lib/api/conversations";
import { type Session, type SessionPage } from "@/lib/api/types";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ResetAfter } from "@/components/ui/reset-after";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { SearchResults } from "./search-results";
import {
  ActiveShortcutListener,
  SearchShortcutHint,
  useActiveShortcut,
} from "./search-shortcut-hint";
import { reportError } from "@/lib/report-error";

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

function CloseOnEscape({ onClose }: { onClose: () => void }) {
  const close = useEffectEvent(onClose);
  useMountEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  });
  return null;
}

export function SearchPopup({ isOpen, onClose }: SearchPopupProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [nextOffset, setNextOffset] = useState<number | null>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { activeShortcut, setActiveShortcut } = useActiveShortcut({ isOpen });

  const focusInput = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    node?.focus();
  };

  const handleSearch = async (query: string) => {
    const { trimmed, query: q, scope } = parseQuery(query || "");

    if (!trimmed) {
      setIsLoading(false);
      setSearchResults([]);
      setHasMore(false);
      setNextOffset(0);
      return;
    }

    setIsLoading(true);
    try {
      const page: SessionPage = await searchConversationsPage({
        query: q,
        scope,
        offset: 0,
        limit: 10,
      });
      setSearchResults(page.items);
      setHasMore(page.nextOffset !== null);
      setNextOffset(page.nextOffset);
    } catch {
      setSearchResults([]);
      setHasMore(false);
      setNextOffset(0);
    }
    setIsLoading(false);
  };

  const loadMore = async () => {
    if (isLoadingMore || !hasMore || nextOffset === null) return;
    const { trimmed, query: q, scope } = parseQuery(searchQuery || "");
    if (!trimmed) return;

    setIsLoadingMore(true);
    const page = await searchConversationsPage({
      query: q,
      scope,
      offset: nextOffset || 0,
      limit: 10,
    }).catch((error: unknown) => {
      reportError({ context: "Failed to load more search results", error });
      return null;
    });
    if (page) {
      setSearchResults((prev) => [...prev, ...page.items]);
      setHasMore(page.nextOffset !== null);
      setNextOffset(page.nextOffset);
    }
    setIsLoadingMore(false);
  };

  const updateQuery = (query: string) => {
    setSearchQuery(query);
    setHasMore(false);
    setNextOffset(0);
    const trimmedQuery = query.trim();
    if (!trimmedQuery || trimmedQuery === "?") {
      setIsLoading(false);
      setSearchResults([]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateQuery(e.target.value);
  };

  const searchable = searchQuery.trim() !== "" && searchQuery.trim() !== "?";

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {isOpen && (
        <>
          <CloseOnEscape onClose={onClose} />
          <ActiveShortcutListener
            inputRef={inputRef}
            onShortcutChange={setActiveShortcut}
          />
        </>
      )}
      {searchable && (
        <ResetAfter
          key={searchQuery}
          ms={SEARCH_DEBOUNCE_MS}
          onElapsed={() => void handleSearch(searchQuery)}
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
              results={searchResults}
              isLoading={isLoading}
              isLoadingMore={isLoadingMore}
              hasMore={hasMore}
              onReachEnd={() => void loadMore()}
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
