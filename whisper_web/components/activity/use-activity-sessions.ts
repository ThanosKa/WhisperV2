"use client";

import { useState } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { usePagedList } from "@/hooks/use-paged-list";
import {
  deleteSession,
  getConversationStats,
  getMeetingsPage,
  getQuestionsPage,
} from "@/lib/api/conversations";
import { useToast } from "@/hooks/use-toast";
import { type ActivityTab } from "./session-list";
import { reportError } from "@/lib/report-error";

const PAGE_SIZE = 10;

export function useActivitySessions() {
  const meetings = usePagedList();
  const questions = usePagedList();
  const [activeTab, setActiveTab] = useState<ActivityTab>("meetings");

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [totalMeetingSeconds, setTotalMeetingSeconds] = useState<number>(0);
  const [totalQuestions, setTotalQuestions] = useState<number>(0);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const { toast } = useToast();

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

  const handleDelete = async (sessionId: string) => {
    setDeletingId(sessionId);
    try {
      const result = await deleteSession(sessionId);
      meetings.remove(sessionId);
      questions.remove(sessionId);
      toast({
        title: { deleted: "Activity deleted", notFound: "Session not found" }[
          result
        ],
      });
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
    setDeletingId(null);
    setDeleteConfirmId(null);
  };

  return {
    activeTab,
    setActiveTab,
    isStatsLoading,
    totalMeetingSeconds,
    totalQuestions,
    meetings,
    questions,
    deletingId,
    deleteConfirmId,
    setDeleteConfirmId,
    handleDelete,
  };
}
