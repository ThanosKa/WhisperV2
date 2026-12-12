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
import { type QaPair } from "@/components/activity/qa-pairs";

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
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>Q&A</PanelTitle>
        <PanelDescription>
          {pairs.length === 1 ? "1 question" : `${pairs.length} questions`}
        </PanelDescription>
      </PanelHeader>
      <PanelContent>
        <ul className="divide-y divide-border">
          {pairs.map(({ question, answer }) => (
            <li key={question.id} className="flex flex-col gap-4 p-5">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label>Your Question</Label>
                  <CopyButton text={question.content ?? ""} look="card" />
                </div>
                <p className="text-body font-medium text-pretty wrap-break-word text-foreground">
                  {question.content}
                </p>
              </div>

              {answer && (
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
              )}
            </li>
          ))}
        </ul>
      </PanelContent>
    </Panel>
  );
}
