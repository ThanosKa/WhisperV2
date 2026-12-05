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
import { type ActivityTab } from "./session-list";
import { reportError } from "@/lib/report-error";

const PAGE_SIZE = 10;

export function useActivitySessions() {
  const meetings = usePagedList();
  const questions = usePagedList();
  const [activeTab, setActiveTab] = useState<ActivityTab>("meetings");

  const [totalMeetingSeconds, setTotalMeetingSeconds] = useState<number>(0);
  const [totalQuestions, setTotalQuestions] = useState<number>(0);
  const [isStatsLoading, setIsStatsLoading] = useState(true);

  useMountEffect(() => {
    const fetchStats = async () => {
      const stats = await getConversationStats().catch((error: unknown) => {
        reportError({ context: "Failed to fetch stats", error });
        return null;
      });
      if (stats) {
        setTotalMeetingSeconds(stats.totalMeetingSeconds || 0);
        setTotalQuestions(stats.totalQuestions || 0);
      }
      setIsStatsLoading(false);
    };
    meetings.load({
      fetchPage: (offset) => getMeetingsPage({ offset, limit: PAGE_SIZE }),
      errorContext: "Failed to load meetings",
    });
    questions.load({
      fetchPage: (offset) => getQuestionsPage({ offset, limit: PAGE_SIZE }),
      errorContext: "Failed to load questions",
    });
    void fetchStats();
  });

  const remove = (id: Session["id"]) => {
    meetings.remove(id);
    questions.remove(id);
  };

  return {
    activeTab,
    setActiveTab,
    isStatsLoading,
    totalMeetingSeconds,
    totalQuestions,
    meetings,
    questions,
    remove,
  };
}
