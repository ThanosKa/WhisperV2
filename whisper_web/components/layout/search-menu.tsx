"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HelpCircle } from "lucide-react";
import { sessionDisplay } from "@/components/activity/session-display";
import { LoadMoreFailed } from "@/components/shared/load-more-failed";
import { LoadMoreSentinel } from "@/components/shared/load-more-sentinel";
import { RunAfter } from "@/components/shared/run-after";
import { hasItems, usePagedList, type PagedList } from "@/hooks/use-paged-list";
import { searchConversations } from "@/lib/api/conversations";
import { type Session } from "@/lib/api/types";
import { Badge } from "@whisper/ui/components/badge";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandFooter,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
} from "@whisper/ui/components/command";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyState,
  EmptyTitle,
} from "@whisper/ui/components/empty";
import { Kbd } from "@whisper/ui/components/kbd";
import { cn } from "@whisper/ui/lib/cn";
import { parseQuery, type SearchQuery } from "@/components/layout/search-query";

const SEARCH_DEBOUNCE_MS = 300;

const searchFor = (query: Extract<SearchQuery, { kind: "title" | "all" }>) => ({
  fetchPage: (offset: number) =>
    searchConversations({
      query: query.text,
      scope: query.kind,
      offset,
      limit: 10,
    }),
  errorContext: "Failed to search conversations",
});

const itemsOf = (list: PagedList): Session[] =>
  hasItems(list) ? list.items : [];

function ResultRow({ session }: { session: Session }) {
  const display = sessionDisplay(session);
  return (
    <>
      <display.Icon aria-hidden />
      <span title={display.title} className="min-w-0 flex-1 truncate">
        <bdi>{display.title}</bdi>
      </span>
      {display.started ? (
        <span className="hidden shrink-0 text-small whitespace-nowrap text-muted-foreground tabular-nums sm:inline">
          {display.started.dateTime}
        </span>
      ) : null}
      <Badge variant={display.badge} className="shrink-0">
        {display.label}
      </Badge>
    </>
  );
}

function ListEnd({ list, onRetry }: { list: PagedList; onRetry: () => void }) {
  switch (list.kind) {
    case "loadingMore":
      return <CommandLoading className="py-3">Loading more...</CommandLoading>;
    case "ready":
      return list.items.length > 0 && list.nextOffset === null ? (
        <p className="py-3 text-center text-small text-muted-foreground">
          End.
        </p>
      ) : null;
    case "moreFailed":
      return <LoadMoreFailed what="results" onRetry={onRetry} />;
    case "idle":
    case "loading":
    case "failed":
      return null;
    default: {
      const _exhaustive: never = list;
      return _exhaustive;
    }
  }
}

function Status({
  query,
  searchQuery,
  list,
  onRetry,
}: {
  query: SearchQuery;
  searchQuery: string;
  list: PagedList;
  onRetry: () => void;
}) {
  if (query.kind === "empty") return null;
  if (query.kind === "help") {
    return (
      <Empty className="gap-3 px-4 py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <HelpCircle />
          </EmptyMedia>
          <EmptyTitle>Help with searching</EmptyTitle>
          <EmptyDescription>
            Use this tool to quickly search for activity across Whisper.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  switch (list.kind) {
    case "loading":
      return <CommandLoading>Searching...</CommandLoading>;
    case "failed":
      return (
        <EmptyState
          variant="error"
          compact
          title="Could not search your conversations."
          description="The Whisper desktop app did not answer."
          onRetry={onRetry}
          className="py-8"
        />
      );
    case "idle":
      return <CommandEmpty>No results found for “{searchQuery}”</CommandEmpty>;
    case "ready":
      return list.items.length === 0 ? (
        <CommandEmpty>No results found for “{searchQuery}”</CommandEmpty>
      ) : null;
    case "loadingMore":
    case "moreFailed":
      return null;
    default: {
      const _exhaustive: never = list;
      return _exhaustive;
    }
  }
}

function Shortcut({ name, active }: { name: "#" | "?"; active: boolean }) {
  return (
    <Kbd className={cn(active && "bg-primary text-primary-foreground")}>
      {name}
    </Kbd>
  );
}

function ShortcutHint({ query }: { query: SearchQuery }) {
  return (
    <CommandFooter>
      <span className="flex items-center gap-1.5">
        Type <Shortcut name="#" active={query.kind === "all"} /> to search
        summaries, <Shortcut name="?" active={query.kind === "help"} /> for help
      </span>
      <span className="ms-auto flex items-center gap-1.5">
        <Kbd>Esc</Kbd>
        Close
      </span>
    </CommandFooter>
  );
}

export function SearchMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const results = usePagedList();
  const router = useRouter();
  const query = parseQuery(searchQuery);
  const items = itemsOf(results.list);

  const updateQuery = (raw: string) => {
    setSearchQuery(raw);
    const next = parseQuery(raw);
    if (next.kind === "empty" || next.kind === "help") results.clear();
  };

  const select = (session: Session) => {
    router.push(`/activity/details?sessionId=${session.id}`);
    onOpenChange(false);
  };

  const hasNextPage =
    results.list.kind === "ready" && results.list.nextOffset !== null;

  return (
    <>
      {query.kind === "title" || query.kind === "all" ? (
        <RunAfter
          key={searchQuery}
          ms={SEARCH_DEBOUNCE_MS}
          onElapsed={() => results.load(searchFor(query))}
        />
      ) : null}
      <CommandDialog
        title="Search conversations"
        description="Search your sessions by title. Start with # to search their summaries too."
        open={open}
        onOpenChange={onOpenChange}
      >
        <Command
          items={items}
          mode="none"
          itemToStringValue={(session: Session) =>
            sessionDisplay(session).title
          }
          value={searchQuery}
          onValueChange={(value, details) => {
            if (details.reason === "item-press") return;
            updateQuery(value);
          }}
        >
          <CommandInput
            placeholder="Search conversations..."
            aria-label="Search conversations"
          />
          <Status
            query={query}
            searchQuery={searchQuery}
            list={results.list}
            onRetry={results.retry}
          />
          <CommandList
            aria-label="Conversations"
            className={items.length === 0 ? "hidden" : undefined}
          >
            {items.map((session, index) => (
              <CommandItem
                key={session.id}
                value={session}
                index={index}
                onClick={() => select(session)}
              >
                <ResultRow session={session} />
              </CommandItem>
            ))}
            {hasNextPage ? (
              <LoadMoreSentinel
                testId="search-sentinel"
                onVisible={results.loadMore}
              />
            ) : null}
          </CommandList>
          <ListEnd list={results.list} onRetry={results.retry} />
          <ShortcutHint query={query} />
        </Command>
      </CommandDialog>
    </>
  );
}
