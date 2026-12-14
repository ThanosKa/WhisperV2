"use client";

import {
  Panel,
  PanelContent,
  PanelHeader,
  PanelTitle,
} from "@whisper/ui/components/panel";
import { type SessionDetails } from "@/lib/api/types";

function BulletList({ heading, items }: { heading: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-small font-medium text-muted-foreground">
        {heading}
      </h3>
      <ul className="ml-5 list-disc space-y-1.5 text-body text-foreground marker:text-muted-foreground">
        {items.map((item, index) => (
          <li key={index} className="text-pretty wrap-anywhere">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

const flattenInsights = (insights: SessionDetails["insights"]) => {
  if (!insights || insights.length === 0) return null;

  const actions = new Set<string>();
  const summaryBullets = new Set<string>();
  insights.forEach((insight) => {
    insight.payload.actions?.forEach((action) => actions.add(action));
    insight.payload.summary?.forEach((bullet) => summaryBullets.add(bullet));
  });

  return {
    actions: Array.from(actions).reverse(),
    summary: Array.from(summaryBullets).reverse(),
  };
};

function Bullets({
  keyPoints,
  actionItems,
}: {
  keyPoints: string[];
  actionItems: string[];
}) {
  return (
    <>
      {keyPoints.length > 0 && (
        <BulletList heading="Key points" items={keyPoints} />
      )}
      {actionItems.length > 0 && (
        <BulletList heading="Action items" items={actionItems} />
      )}
    </>
  );
}

const isBlank = (summary: NonNullable<SessionDetails["summary"]>) =>
  !summary.tldr?.trim() &&
  summary.key_points.length === 0 &&
  summary.action_items.length === 0;

type SessionSummaryProps = {
  isActiveSession: boolean;
  insights: SessionDetails["insights"];
  summary: SessionDetails["summary"];
};

function SummaryBody({
  isActiveSession,
  insights,
  summary,
}: SessionSummaryProps) {
  if (!isActiveSession) {
    if (!summary || isBlank(summary))
      return (
        <p className="text-body text-muted-foreground">
          This session has no summary.
        </p>
      );
    return (
      <>
        {summary.tldr?.trim() && (
          <p className="text-body text-pretty wrap-anywhere text-foreground">
            {summary.tldr}
          </p>
        )}
        <Bullets
          keyPoints={summary.key_points}
          actionItems={summary.action_items}
        />
      </>
    );
  }
  const flattened = flattenInsights(insights);
  if (!flattened)
    return (
      <p className="text-body text-muted-foreground">
        Summary will appear here once the session is complete.
      </p>
    );
  return (
    <Bullets keyPoints={flattened.summary} actionItems={flattened.actions} />
  );
}

export function SessionSummary(props: SessionSummaryProps) {
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>Summary</PanelTitle>
      </PanelHeader>
      <PanelContent className="flex flex-col gap-5 p-5">
        <SummaryBody {...props} />
      </PanelContent>
    </Panel>
  );
}
