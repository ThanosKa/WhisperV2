"use client";

import { Sparkles } from "lucide-react";
import {
  Panel,
  PanelContent,
  PanelDescription,
  PanelHeader,
  PanelTitle,
} from "@whisper/ui/components/panel";
import { CopyButton } from "@/components/activity/copy-button";
import { Markdown } from "@/components/activity/markdown";
import { ShowMore } from "@/components/shared/show-more";
import { useGrowingList } from "@/hooks/use-growing-list";
import { countOf } from "@/lib/count";
import { type QaPair } from "@/components/activity/qa-pairs";

const QUESTIONS_PER_PAGE = 20;

type QaListProps = {
  pairs: QaPair[];
};

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-small font-medium text-muted-foreground">
      {children}
    </p>
  );
}

export function QaList({ pairs }: QaListProps) {
  const { shown, left, showMore } = useGrowingList({
    items: pairs,
    pageSize: QUESTIONS_PER_PAGE,
  });

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>Q&A</PanelTitle>
        <PanelDescription>
          {countOf({ count: pairs.length, one: "question", many: "questions" })}
        </PanelDescription>
      </PanelHeader>
      <PanelContent>
        <ul className="divide-y divide-border">
          {shown.map(({ question, answer }) => (
            <li key={question.id} className="flex flex-col gap-4 p-5">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label>Your Question</Label>
                  <CopyButton text={question.content ?? ""} look="card" />
                </div>
                <p
                  dir="auto"
                  className="text-body font-medium text-pretty whitespace-pre-wrap wrap-anywhere text-foreground"
                >
                  {question.content}
                </p>
              </div>

              {answer ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label>
                      <Sparkles aria-hidden className="size-3.5" />
                      AI Response
                    </Label>
                    <CopyButton text={answer.content ?? ""} look="card" />
                  </div>
                  <Markdown content={answer.content ?? ""} />
                </div>
              ) : (
                <p className="text-small text-muted-foreground">No answer</p>
              )}
            </li>
          ))}
        </ul>
        {left > 0 && (
          <div className="flex flex-col border-t border-border p-2">
            <ShowMore left={left} noun="question" onShowMore={showMore} />
          </div>
        )}
      </PanelContent>
    </Panel>
  );
}
