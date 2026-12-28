"use client";

import { useRef, useState } from "react";
import { type Session, type SessionPage } from "@/lib/api/types";
import { reportError } from "@/lib/report-error";

export type PageSource = {
  fetchPage: (offset: number) => Promise<SessionPage>;
  errorContext: string;
};

type Request = { source: PageSource };

export type PagedList =
  | { kind: "idle" }
  | { kind: "loading"; request: Request }
  | { kind: "failed"; request: Request }
  | {
      kind: "ready";
      request: Request;
      items: Session[];
      nextOffset: number | null;
    }
  | {
      kind: "loadingMore";
      request: Request;
      items: Session[];
      nextOffset: number;
    }
  | {
      kind: "moreFailed";
      request: Request;
      items: Session[];
      nextOffset: number;
    };

export const hasItems = (
  list: PagedList,
): list is Extract<PagedList, { items: Session[] }> => "items" in list;

const appendNew = ({ items, page }: { items: Session[]; page: Session[] }) => {
  const loaded = new Set(items.map((item) => item.id));
  return [...items, ...page.filter((item) => !loaded.has(item.id))];
};

export function usePagedList() {
  const [list, setList] = useState<PagedList>({ kind: "idle" });
  const nextPageInFlightFor = useRef<Request | null>(null);

  const answer = ({
    request,
    next,
  }: {
    request: Request;
    next: (current: Exclude<PagedList, { kind: "idle" }>) => PagedList;
  }) =>
    setList((current) =>
      current.kind !== "idle" && current.request === request
        ? next(current)
        : current,
    );

  const load = (source: PageSource) => {
    const request = { source };
    setList({ kind: "loading", request });
    request.source.fetchPage(0).then(
      (page) =>
        answer({
          request,
          next: () => ({
            kind: "ready",
            request,
            items: page.items,
            nextOffset: page.nextOffset,
          }),
        }),
      (error: unknown) => {
        reportError({ context: request.source.errorContext, error });
        answer({ request, next: () => ({ kind: "failed", request }) });
      },
    );
  };

  const loadMore = () => {
    if (list.kind !== "ready" && list.kind !== "moreFailed") return;
    if (list.nextOffset === null) return;
    const { request, items, nextOffset } = list;
    if (nextPageInFlightFor.current === request) return;
    nextPageInFlightFor.current = request;
    setList({ kind: "loadingMore", request, items, nextOffset });
    const settle = () => {
      if (nextPageInFlightFor.current === request)
        nextPageInFlightFor.current = null;
    };
    request.source.fetchPage(nextOffset).then(
      (page) => {
        settle();
        answer({
          request,
          next: (current) =>
            current.kind === "loadingMore"
              ? {
                  kind: "ready",
                  request,
                  items: appendNew({ items: current.items, page: page.items }),
                  nextOffset: page.nextOffset,
                }
              : current,
        });
      },
      (error: unknown) => {
        settle();
        reportError({ context: request.source.errorContext, error });
        answer({
          request,
          next: (current) =>
            current.kind === "loadingMore"
              ? { ...current, kind: "moreFailed" }
              : current,
        });
      },
    );
  };

  const remove = (id: string) =>
    setList((current) => {
      if (!hasItems(current)) return current;
      if (!current.items.some((item) => item.id === id)) return current;
      const items = current.items.filter((item) => item.id !== id);
      switch (current.kind) {
        case "ready":
          return {
            ...current,
            items,
            nextOffset:
              current.nextOffset === null ? null : current.nextOffset - 1,
          };
        case "moreFailed":
          return { ...current, items, nextOffset: current.nextOffset - 1 };
        case "loadingMore":
          return { ...current, items };
        default: {
          const _exhaustive: never = current;
          return _exhaustive;
        }
      }
    });

  const replace = (item: Session) =>
    setList((current) =>
      hasItems(current)
        ? {
            ...current,
            items: current.items.map((old) =>
              old.id === item.id ? item : old,
            ),
          }
        : current,
    );

  return {
    list,
    load,
    clear: () => setList({ kind: "idle" }),
    retry: () => {
      if (list.kind === "failed") load(list.request.source);
      if (list.kind === "moreFailed") loadMore();
    },
    loadMore,
    remove,
    replace,
  };
}
