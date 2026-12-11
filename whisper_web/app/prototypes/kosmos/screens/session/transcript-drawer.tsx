"use client";

import { Check, Copy } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { copyText } from "../../_kosmos/hooks/use-copy";
import { cn } from "../../_kosmos/lib/cn";
import { Button } from "../../_kosmos/ui/button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "../../_kosmos/ui/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../_kosmos/ui/select";
import { StatusDot } from "../../_kosmos/ui/status";
import type { Session, TranscriptLine } from "../../whisper/data";
import { formatOffset } from "../../whisper/format";

const ALL = "all";

function speakerItems(lines: TranscriptLine[]) {
  const names = [...new Set(lines.map((line) => line.name))];
  return [
    { value: ALL, label: "All speakers" },
    ...names.map((name) => ({ value: name, label: name })),
  ];
}

function asText(lines: TranscriptLine[]) {
  return lines
    .map((line) => `[${formatOffset(line.at)}] ${line.name}: ${line.text}`)
    .join("\n");
}

function Timeline({ lines }: { lines: TranscriptLine[] }) {
  return (
    <ol aria-label="Transcript" className="flex flex-col gap-3">
      {lines.map((line, i) => {
        const mine = line.speaker === "me";
        const sameSpeaker = lines[i - 1]?.name === line.name;
        return (
          <li
            key={line.id}
            data-speaker={line.speaker}
            className={cn(
              "flex flex-col gap-1",
              mine ? "items-end ps-10" : "items-start pe-10",
              sameSpeaker && "-mt-1.5",
            )}
          >
            <p className="flex items-center gap-2 text-caption text-muted-foreground">
              {sameSpeaker ? null : (
                <span className="font-medium text-foreground">
                  {mine ? `${line.name} (you)` : line.name}
                </span>
              )}
              <time className="tabular-nums">{formatOffset(line.at)}</time>
            </p>
            <p
              className={cn(
                "max-w-full rounded-2xl px-3 py-2 text-body text-pretty wrap-break-word",
                mine
                  ? "rounded-ee-md bg-primary text-primary-foreground"
                  : "rounded-es-md bg-muted text-foreground",
              )}
            >
              {line.text}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function TranscriptDrawer({
  session,
  open,
  onOpenChange,
}: {
  session: Session;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [speaker, setSpeaker] = React.useState<string>(ALL);
  const [copied, setCopied] = React.useState(false);
  const items = speakerItems(session.transcript);
  const shown =
    speaker === ALL
      ? session.transcript
      : session.transcript.filter((line) => line.name === speaker);

  const copy = () =>
    void copyText({ text: asText(shown) }).then((result) => {
      if (result === "failed") {
        toast.error("Could not copy the transcript");
        return;
      }
      toast("Transcript copied");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="sm:data-[swipe-direction=right]:max-w-[32rem]">
        <DrawerHeader>
          <DrawerTitle>Transcript</DrawerTitle>
          <DrawerDescription>
            {session.title} · {session.transcript.length} lines
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-5 pt-4 pb-3">
          <Select
            items={items}
            value={speaker}
            onValueChange={(value) => setSpeaker(value ?? ALL)}
          >
            <SelectTrigger aria-label="Speaker" className="h-7.5 min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="secondary"
            className="ms-auto"
            onClick={copy}
            aria-label={
              speaker === ALL ? "Copy transcript" : `Copy ${speaker}'s lines`
            }
          >
            {copied ? (
              <Check aria-hidden data-icon="inline-start" />
            ) : (
              <Copy aria-hidden data-icon="inline-start" />
            )}
            Copy
          </Button>
        </div>
        <DrawerBody className="pt-4">
          <Timeline lines={shown} />
          {session.active ? (
            <p className="mt-5 text-small text-muted-foreground">
              <StatusDot status="running">
                Listening. New lines appear as they are said.
              </StatusDot>
            </p>
          ) : null}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
