"use client";

import { useState } from "react";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@whisper/ui/components/drawer";
import { Empty, EmptyHeader, EmptyTitle } from "@whisper/ui/components/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whisper/ui/components/select";
import { type Transcript } from "@/lib/api/types";
import { ShowMore } from "@/components/shared/show-more";
import { useGrowingList } from "@/hooks/use-growing-list";
import { countOf } from "@/lib/count";
import { MessageBubble } from "./message-bubble";

type SessionTimelineDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
  transcripts: Transcript[];
};

const ALL_SPEAKERS = "all";
const LINES_PER_PAGE = 50;

function NothingHere({ children }: { children: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle className="font-normal text-muted-foreground">
          {children}
        </EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}

function SpeakerFilter({
  speakers,
  value,
  onChange,
}: {
  speakers: string[];
  value: string;
  onChange: (speaker: string) => void;
}) {
  const options = [
    { value: ALL_SPEAKERS, label: "All speakers" },
    ...speakers.map((speaker) => ({ value: speaker, label: speaker })),
  ];
  return (
    <Select
      items={options}
      value={value}
      onValueChange={(next) => onChange(next ?? ALL_SPEAKERS)}
    >
      <SelectTrigger aria-label="Speaker" className="w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const speakerOf = (line: Transcript | undefined) =>
  line?.speaker?.toLowerCase();

function TranscriptLines({ lines }: { lines: Transcript[] }) {
  const { shown, left, showMore } = useGrowingList({
    items: lines,
    pageSize: LINES_PER_PAGE,
  });

  return (
    <>
      {shown.map((item, index) => (
        <MessageBubble
          key={item.id}
          content={item.text}
          speaker={item.speaker}
          timestamp={item.start_at}
          showSpeaker={speakerOf(item) !== speakerOf(shown[index - 1])}
        />
      ))}
      <ShowMore left={left} noun="line" onShowMore={showMore} />
    </>
  );
}

export function SessionTimelineDrawer({
  isOpen,
  onClose,
  transcripts,
}: SessionTimelineDrawerProps) {
  const [speaker, setSpeaker] = useState<string>(ALL_SPEAKERS);

  const speakers = [
    ...new Set(transcripts.flatMap((item) => item.speaker ?? [])),
  ];
  const shown =
    speaker === ALL_SPEAKERS
      ? transcripts
      : transcripts.filter(
          (item) => item.speaker?.toLowerCase() === speaker.toLowerCase(),
        );

  return (
    <Drawer open={isOpen} onOpenChange={onClose} swipeDirection="right">
      <DrawerContent className="sm:data-[swipe-direction=right]:max-w-xl">
        <DrawerHeader>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <DrawerTitle>Transcript</DrawerTitle>
            {speakers.length > 0 && (
              <SpeakerFilter
                speakers={speakers}
                value={speaker}
                onChange={setSpeaker}
              />
            )}
          </div>
          <DrawerDescription className="tabular-nums">
            {countOf({ count: shown.length, one: "line", many: "lines" })}
          </DrawerDescription>
        </DrawerHeader>

        <DrawerBody className="flex flex-col gap-3">
          {shown.length > 0 ? (
            <TranscriptLines key={speaker} lines={shown} />
          ) : (
            <NothingHere>No transcript entries for this selection.</NothingHere>
          )}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
