"use client";

import { Sparkles } from "lucide-react";
import { CopyButton } from "@/components/activity/copy-button";
import { Markdown } from "@/components/activity/markdown";
import { type QaPair } from "@/components/activity/qa-pairs";

type QaListProps = {
  pairs: QaPair[];
};

export function QaList({ pairs }: QaListProps) {
  return (
    <div className="border-t border-session-line pt-6">
      <h2 className="text-lg font-medium text-session-ink mb-4">Q&A</h2>
      <div className="space-y-4">
        {pairs.map(({ question, answer }) => (
          <div
            key={question.id}
            className="rounded-lg border border-session-line bg-surface overflow-hidden shadow-xs"
          >
            <div className="p-4 bg-session-canvas border-b border-session-line">
              <div className="flex items-start justify-between mb-2">
                <p className="text-xs font-semibold text-session-ink-muted uppercase tracking-wide">
                  Your Question
                </p>
                <CopyButton text={question.content ?? ""} look="card" />
              </div>
              <p className="text-session-ink-secondary font-medium text-sm">
                {question.content}
              </p>
            </div>

            {answer && (
              <div className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-info-accent" />
                    <p className="text-xs font-semibold text-session-ink-muted uppercase tracking-wide">
                      AI Response
                    </p>
                  </div>
                  <CopyButton text={answer.content ?? ""} look="card" />
                </div>
                <Markdown
                  content={answer.content ?? ""}
                  className="text-session-ink-secondary"
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
