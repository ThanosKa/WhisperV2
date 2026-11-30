"use client";

import { useState, useEffect, useRef } from "react";
import {
  deleteSession,
  getConversationStats,
  getMeetingsPage,
  getQuestionsPage,
} from "@/lib/api/conversations";
import { type Session } from "@/lib/api/types";
import { useToast } from "@/hooks/use-toast";
import { type ActivityTab } from "./session-list";
import { reportError } from "@/lib/report-error";

const PAGE_SIZE = 10;

/** The activity page's data: both session lists with infinite scroll, the stats, and deleting a session. */
export function useActivitySessions() {
  const [meetings, setMeetings] = useState<Session[]>([]);
  const [questions, setQuestions] = useState<Session[]>([]);
  const [activeTab, setActiveTab] = useState<ActivityTab>("meetings");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMoreMeetings, setIsLoadingMoreMeetings] = useState(false);
  const [isLoadingMoreQuestions, setIsLoadingMoreQuestions] = useState(false);
  const [meetingsOffset, setMeetingsOffset] = useState<number>(0);
  const [questionsOffset, setQuestionsOffset] = useState<number>(0);
  const [hasMoreMeetings, setHasMoreMeetings] = useState<boolean>(true);
  const [hasMoreQuestions, setHasMoreQuestions] = useState<boolean>(true);
  const meetingsSentinelRef = useRef<HTMLDivElement | null>(null);
  const questionsSentinelRef = useRef<HTMLDivElement | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [totalMeetingSeconds, setTotalMeetingSeconds] = useState<number>(0);
  const [totalQuestions, setTotalQuestions] = useState<number>(0);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const { toast } = useToast();

  const fetchSessions = async () => {
    const pages = await Promise.all([
      getMeetingsPage({ offset: 0, limit: PAGE_SIZE }),
      getQuestionsPage({ offset: 0, limit: PAGE_SIZE }),
    ]).catch((error: unknown) => {
      reportError({ context: "Failed to fetch conversations", error });
      return null;
    });
    if (pages) {
      const [meetingsPage, questionsPage] = pages;
      setMeetings(meetingsPage.items);
      setQuestions(questionsPage.items);
      setMeetingsOffset(meetingsPage.nextOffset ?? meetingsPage.items.length);
      setQuestionsOffset(
        questionsPage.nextOffset ?? questionsPage.items.length,
      );
      setHasMoreMeetings(meetingsPage.nextOffset !== null);
      setHasMoreQuestions(questionsPage.nextOffset !== null);
    }
    setIsLoading(false);
  };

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

  useEffect(() => {
    const loadInitialData = async () => {
      await Promise.all([fetchSessions(), fetchStats()]);
    };
    void loadInitialData();

    const handleSessionUpdate = () => {
      setIsStatsLoading(true);
      void fetchSessions();
      void fetchStats();
    };

    window.addEventListener("sessionUpdated", handleSessionUpdate);

    return () => {
      window.removeEventListener("sessionUpdated", handleSessionUpdate);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- React Compiler keeps fetchSessions and fetchStats stable (they read only state setters), so this subscribes and loads once, as with useCallback
  }, [fetchSessions, fetchStats]);

  const loadMoreMeetings = async () => {
    if (isLoadingMoreMeetings || !hasMoreMeetings) return;
    setIsLoadingMoreMeetings(true);
    const page = await getMeetingsPage({
      offset: meetingsOffset,
      limit: PAGE_SIZE,
    }).catch((error: unknown) => {
      reportError({ context: "Failed to load more meetings", error });
      return null;
    });
    if (page) {
      setMeetings((prev) => [...prev, ...page.items]);
      setMeetingsOffset(page.nextOffset ?? meetingsOffset + page.items.length);
      setHasMoreMeetings(page.nextOffset !== null);
    }
    setIsLoadingMoreMeetings(false);
  };

  const loadMoreQuestions = async () => {
    if (isLoadingMoreQuestions || !hasMoreQuestions) return;
    setIsLoadingMoreQuestions(true);
    const page = await getQuestionsPage({
      offset: questionsOffset,
      limit: PAGE_SIZE,
    }).catch((error: unknown) => {
      reportError({ context: "Failed to load more questions", error });
      return null;
    });
    if (page) {
      setQuestions((prev) => [...prev, ...page.items]);
      setQuestionsOffset(
        page.nextOffset ?? questionsOffset + page.items.length,
      );
      setHasMoreQuestions(page.nextOffset !== null);
    }
    setIsLoadingMoreQuestions(false);
  };

  useEffect(() => {
    const sentinel =
      activeTab === "meetings"
        ? meetingsSentinelRef.current
        : questionsSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first?.isIntersecting) {
          if (activeTab === "meetings") {
            void loadMoreMeetings();
          } else {
            void loadMoreQuestions();
          }
        }
      },
      { root: null, rootMargin: "200px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- React Compiler gives loadMoreMeetings and loadMoreQuestions a new identity only when their state inputs change; that is what makes the observer look again while the sentinel stays in view, as with useCallback
  }, [activeTab, loadMoreMeetings, loadMoreQuestions]);

  const handleDelete = async (sessionId: string) => {
    setDeletingId(sessionId);
    try {
      await deleteSession(sessionId);
      setMeetings((meetings) => meetings.filter((s) => s.id !== sessionId));
      setQuestions((questions) => questions.filter((s) => s.id !== sessionId));

      await fetchSessions();

      toast({ title: "Activity deleted" });
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
    setDeletingId(null);
    setDeleteConfirmId(null);
  };

  return {
    activeTab,
    setActiveTab,
    isLoading,
    isStatsLoading,
    totalMeetingSeconds,
    totalQuestions,
    meetings: {
      sessions: meetings,
      isLoadingMore: isLoadingMoreMeetings,
      hasMore: hasMoreMeetings,
      sentinelRef: meetingsSentinelRef,
    },
    questions: {
      sessions: questions,
      isLoadingMore: isLoadingMoreQuestions,
      hasMore: hasMoreQuestions,
      sentinelRef: questionsSentinelRef,
    },
    deletingId,
    deleteConfirmId,
    setDeleteConfirmId,
    handleDelete,
    fetchSessions,
  };
}
