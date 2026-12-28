"use client";

import { useState } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { usePagedList } from "@/hooks/use-paged-list";
import {
  getConversationStats,
  getMeetingsPage,
  getQuestionsPage,
} from "@/lib/api/conversations";
import { type Session } from "@/lib/api/types";
import { type StatsLoad } from "./stats-cards";
import { reportError } from "@/lib/report-error";

const PAGE_SIZE = 10;

export type ActivityTab = "meetings" | "questions";

export function useActivitySessions() {
  const meetings = usePagedList();
  const questions = usePagedList();
  const [activeTab, setActiveTab] = useState<ActivityTab>("meetings");

  const [stats, setStats] = useState<StatsLoad>({ kind: "loading" });

  const loadStats = () => {
    getConversationStats().then(
      (loaded) => setStats({ kind: "loaded", stats: loaded }),
      (error: unknown) => {
        reportError({ context: "Failed to fetch stats", error });
        setStats({ kind: "failed" });
      },
    );
  };

  useMountEffect(() => {
    loadStats();
    meetings.load({
      fetchPage: (offset) => getMeetingsPage({ offset, limit: PAGE_SIZE }),
      errorContext: "Failed to load meetings",
    });
    questions.load({
      fetchPage: (offset) => getQuestionsPage({ offset, limit: PAGE_SIZE }),
      errorContext: "Failed to load questions",
    });
  });

  const remove = (id: Session["id"]) => {
    meetings.remove(id);
    questions.remove(id);
    loadStats();
  };

  return {
    activeTab,
    setActiveTab,
    stats,
    meetings,
    questions,
    remove,
  };
}
