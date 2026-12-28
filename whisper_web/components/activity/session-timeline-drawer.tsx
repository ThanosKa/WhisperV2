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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@whisper/ui/components/tabs";
import { type Transcript } from "@/lib/api/types";
import { ShowMore } from "@/components/shared/show-more";
import { useGrowingList } from "@/hooks/use-growing-list";
import { formatCount } from "@/lib/count";
import { MessageBubble } from "./message-bubble";
import { type QaPair } from "./qa-pairs";

type SessionTimelineDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
  transcripts: Transcript[];
  pairs: QaPair[];
};

const ALL_SPEAKERS = "all";
const LINES_PER_PAGE = 50;
const QUESTIONS_PER_PAGE = 20;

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

function TranscriptLines({ lines }: { lines: Transcript[] }) {
  const { shown, left, showMore } = useGrowingList({
    items: lines,
    pageSize: LINES_PER_PAGE,
  });

  return (
    <>
      {shown.map((item) => (
        <MessageBubble
          key={item.id}
          content={item.text}
          speaker={item.speaker}
          timestamp={item.start_at}
          isTranscript
        />
      ))}
      <ShowMore left={left} noun="line" onShowMore={showMore} />
    </>
  );
}

function Questions({ pairs }: { pairs: QaPair[] }) {
  const { shown, left, showMore } = useGrowingList({
    items: pairs,
    pageSize: QUESTIONS_PER_PAGE,
  });

  return (
    <>
      {shown.map(({ question, answer }) => (
        <div key={question.id} className="flex flex-col gap-3">
          <MessageBubble
            content={question.content}
            role={question.role}
            timestamp={question.sent_at}
          />
          {answer ? (
            <MessageBubble
              content={answer.content}
              role={answer.role}
              timestamp={answer.sent_at}
            />
          ) : (
            <p className="text-small text-muted-foreground">No answer</p>
          )}
        </div>
      ))}
      <ShowMore left={left} noun="question" onShowMore={showMore} />
    </>
  );
}

export function SessionTimelineDrawer({
  isOpen,
  onClose,
  transcripts,
  pairs,
}: SessionTimelineDrawerProps) {
  const [tab, setTab] = useState<string>("transcript");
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
          <DrawerDescription>Session</DrawerDescription>
          <DrawerTitle>Activity Timeline</DrawerTitle>
        </DrawerHeader>

        <Tabs
          value={tab}
          onValueChange={(next) => setTab(String(next))}
          className="mt-3 min-h-0 flex-1 gap-0"
        >
          <div className="flex flex-wrap items-center gap-x-3 border-b border-border px-5">
            <TabsList className="data-[orientation=horizontal]:border-b-0">
              <TabsTrigger value="transcript">
                Transcript ({formatCount(transcripts.length)})
              </TabsTrigger>
              <TabsTrigger value="questions">
                Questions ({formatCount(pairs.length)})
              </TabsTrigger>
            </TabsList>
            {tab === "transcript" && speakers.length > 0 && (
              <div className="ms-auto py-1.5">
                <SpeakerFilter
                  speakers={speakers}
                  value={speaker}
                  onChange={setSpeaker}
                />
              </div>
            )}
          </div>

          <DrawerBody>
            <TabsContent value="transcript" className="flex flex-col gap-3">
              {shown.length > 0 ? (
                <TranscriptLines key={speaker} lines={shown} />
              ) : (
                <NothingHere>
                  No transcript entries for this selection.
                </NothingHere>
              )}
            </TabsContent>

            <TabsContent value="questions" className="flex flex-col gap-5">
              {pairs.length > 0 ? (
                <Questions pairs={pairs} />
              ) : (
                <NothingHere>No questions asked.</NothingHere>
              )}
            </TabsContent>
          </DrawerBody>
        </Tabs>
      </DrawerContent>
    </Drawer>
  );
}
