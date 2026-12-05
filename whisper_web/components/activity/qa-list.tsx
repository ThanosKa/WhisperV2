"use client";

import { Sparkles, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/activity/markdown";
import { type QaPair } from "@/components/activity/qa-pairs";

type CopyButtonProps = {
  copied: boolean;
  onCopy: () => void;
};

function CopyButton({ copied, onCopy }: CopyButtonProps) {
  return (
    <Button
      onClick={onCopy}
      variant="ghost"
      size="sm"
      className="h-6 w-6 p-0 text-session-ink-faint hover:text-session-ink-muted"
    >
      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
    </Button>
  );
}

type QaListProps = {
  pairs: QaPair[];
  copiedMessages: Set<string>;
  onCopy: (args: { text: string; messageId: string }) => void;
};

export function QaList({ pairs, copiedMessages, onCopy }: QaListProps) {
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
                <CopyButton
                  copied={copiedMessages.has(question.id)}
                  onCopy={() =>
                    onCopy({
                      text: question.content ?? "",
                      messageId: question.id,
                    })
                  }
                />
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
                  <CopyButton
                    copied={copiedMessages.has(answer.id)}
                    onCopy={() =>
                      onCopy({
                        text: answer.content ?? "",
                        messageId: answer.id,
                      })
                    }
                  />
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
