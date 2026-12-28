"use client";

import { Button } from "@whisper/ui/components/button";
import { LoadMoreSentinel } from "@/components/shared/load-more-sentinel";
import { formatCount } from "@/lib/count";

export function ShowMore({
  left,
  noun,
  onShowMore,
}: {
  left: number;
  noun: "line" | "question";
  onShowMore: () => void;
}) {
  if (left === 0) return null;
  return (
    <>
      <LoadMoreSentinel
        key={left}
        testId={`${noun}-sentinel`}
        onVisible={onShowMore}
      />
      <Button variant="ghost" className="self-center" onClick={onShowMore}>
        Show more {noun}s ({formatCount(left)} left)
      </Button>
    </>
  );
}
