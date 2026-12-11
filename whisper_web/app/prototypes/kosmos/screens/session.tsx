"use client";

import {
  AudioLines,
  BookOpen,
  Calendar,
  Copy,
  Pencil,
  ScrollText,
  SearchX,
  Timer,
  Trash2,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { copyText } from "../_kosmos/hooks/use-copy";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../_kosmos/ui/accordion";
import { Badge } from "../_kosmos/ui/badge";
import { Button } from "../_kosmos/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../_kosmos/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../_kosmos/ui/empty";
import { Field, FieldError, FieldLabel } from "../_kosmos/ui/field";
import { Input } from "../_kosmos/ui/input";
import {
  Panel,
  PanelContent,
  PanelDescription,
  PanelHeader,
  PanelTitle,
} from "../_kosmos/ui/panel";
import { StatusDot } from "../_kosmos/ui/status";
import { Tooltip, TooltipContent, TooltipTrigger } from "../_kosmos/ui/tooltip";
import type { QaPair, Session, SessionSummary } from "../whisper/data";
import { formatDuration, formatStarted, kindLabel } from "../whisper/format";
import { presetTitle, useWhisper } from "../whisper/store";
import { TranscriptDrawer } from "./session/transcript-drawer";

/** What the page body shows: a question has only its answers; a meeting has a summary once it ends. */
type Body =
  | { kind: "question" }
  | { kind: "listening" }
  | { kind: "ended"; summary: SessionSummary | undefined };

function bodyOf(session: Session): Body {
  if (session.kind === "question") return { kind: "question" };
  if (session.active) return { kind: "listening" };
  return { kind: "ended", summary: session.summary };
}

const kindBadge = { meeting: "blue", question: "violet" } as const;

function NotFound() {
  const { navigate } = useWhisper();
  return (
    <Empty className="min-h-[60svh]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle render={<h1 />}>Session not found</EmptyTitle>
        <EmptyDescription>
          We couldn’t locate that session, it may have been removed.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          variant="secondary"
          onClick={() => navigate({ screen: "activity" })}
        >
          Return to activity
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function RenameDialog({
  session,
  open,
  onOpenChange,
}: {
  session: Session;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { renameSession } = useWhisper();
  const [draft, setDraft] = React.useState(session.title);
  const [empty, setEmpty] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(session.title);
      setEmpty(false);
    }
  }

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const title = draft.trim();
    if (!title) {
      setEmpty(true);
      return;
    }
    if (title !== session.title) renameSession(session.id, title);
    onOpenChange(false);
    toast("Renamed");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={save} className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Rename session</DialogTitle>
            <DialogDescription>
              The new title shows in My Activity and in search.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field invalid={empty}>
              <FieldLabel>Title</FieldLabel>
              <Input
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setEmpty(false);
                }}
                placeholder="Enter title..."
                autoFocus
              />
              <FieldError>{empty ? "Enter a title." : null}</FieldError>
            </Field>
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>
              Cancel
            </DialogClose>
            <Button type="submit" variant="primary">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  session,
  open,
  onOpenChange,
}: {
  session: Session;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { deleteSession, navigate } = useWhisper();
  const remove = () => {
    navigate({ screen: "activity" });
    deleteSession(session.id);
    toast("Session deleted");
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this session?</DialogTitle>
          <DialogDescription>
            “{session.title}” and its transcript, summary and answers are
            deleted for good.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>
            Cancel
          </DialogClose>
          <Button variant="destructive" onClick={remove}>
            Delete session
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TranscriptButton({
  session,
  onOpen,
}: {
  session: Session;
  onOpen: () => void;
}) {
  if (session.transcript.length > 0)
    return (
      <Button variant="primary" onClick={onOpen}>
        <ScrollText aria-hidden data-icon="inline-start" />
        View transcript
      </Button>
    );
  const reason =
    session.kind === "question"
      ? "A question asked on its own has no transcript."
      : "Nothing was said yet.";
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button variant="primary" disabled focusableWhenDisabled />}
      >
        <ScrollText aria-hidden data-icon="inline-start" />
        View transcript
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

function Header({
  session,
  onTranscript,
  onRename,
  onDelete,
}: {
  session: Session;
  onTranscript: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <header className="flex flex-col gap-4 @2xl:flex-row @2xl:items-start @2xl:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={kindBadge[session.kind]}>
            {kindLabel[session.kind]}
          </Badge>
          {session.active ? (
            <StatusDot status="running" className="text-small">
              Listening
            </StatusDot>
          ) : null}
        </div>
        <h1 className="text-title font-medium text-pretty wrap-break-word">
          {session.title}
        </h1>
        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <dt className="sr-only">Started</dt>
            <Calendar aria-hidden className="size-3.5 shrink-0" />
            <dd className="tabular-nums">
              <time dateTime={session.startedAt}>
                {formatStarted(session.startedAt)}
              </time>
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="sr-only">Duration</dt>
            <Timer aria-hidden className="size-3.5 shrink-0" />
            <dd className="tabular-nums">
              {formatDuration(session.duration)}
              {session.active ? " so far" : null}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="sr-only">Role preset</dt>
            <BookOpen aria-hidden className="size-3.5 shrink-0" />
            <dd>{presetTitle(session.presetId)}</dd>
          </div>
        </dl>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <TranscriptButton session={session} onOpen={onTranscript} />
        <Button variant="secondary" onClick={onRename}>
          <Pencil aria-hidden data-icon="inline-start" />
          Rename
        </Button>
        <Button variant="destructive" onClick={onDelete}>
          <Trash2 aria-hidden data-icon="inline-start" />
          Delete
        </Button>
      </div>
    </header>
  );
}

function BulletList({ heading, items }: { heading: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-body font-medium">{heading}</h3>
      <ul className="flex list-disc flex-col gap-1.5 ps-5 text-body text-pretty marker:text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function SummaryPanel({ body }: { body: Exclude<Body, { kind: "question" }> }) {
  return (
    <Panel render={<section aria-labelledby="session-summary" />}>
      <PanelHeader>
        <PanelTitle id="session-summary">Summary</PanelTitle>
        <PanelDescription>
          {body.kind === "listening"
            ? "Written when the session ends"
            : "Written by Whisper when the session ended"}
        </PanelDescription>
      </PanelHeader>
      <PanelContent className="p-5">
        {body.kind === "listening" ? (
          <Empty className="p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AudioLines />
              </EmptyMedia>
              <EmptyTitle>
                <StatusDot status="running">Listening</StatusDot>
              </EmptyTitle>
              <EmptyDescription>
                Summary will appear here once the session is complete.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : body.summary ? (
          <div className="flex flex-col gap-5">
            <p className="text-body text-pretty">{body.summary.tldr}</p>
            <BulletList heading="Key points" items={body.summary.keyPoints} />
            <BulletList
              heading="Action items"
              items={body.summary.actionItems}
            />
          </div>
        ) : (
          <p className="text-body text-muted-foreground">
            No summary for this session.
          </p>
        )}
      </PanelContent>
    </Panel>
  );
}

function QaPanel({ pairs, open }: { pairs: QaPair[]; open: boolean }) {
  const copyAnswer = (answer: string) =>
    void copyText({ text: answer }).then((result) =>
      result === "copied"
        ? toast("Answer copied")
        : toast.error("Could not copy the answer"),
    );
  return (
    <Panel render={<section aria-labelledby="session-qa" />}>
      <PanelHeader>
        <PanelTitle id="session-qa">Q&A</PanelTitle>
        <PanelDescription>
          {pairs.length === 1
            ? "1 question asked"
            : `${pairs.length} questions asked`}
        </PanelDescription>
      </PanelHeader>
      <PanelContent className="px-3 py-1">
        <Accordion
          multiple
          defaultValue={open ? pairs.map((pair) => pair.id) : []}
        >
          {pairs.map((pair) => (
            <AccordionItem key={pair.id} value={pair.id}>
              <AccordionTrigger>{pair.question}</AccordionTrigger>
              <AccordionContent className="flex flex-col items-start gap-2">
                <p className="text-foreground">{pair.answer}</p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ms-2"
                  onClick={() => copyAnswer(pair.answer)}
                >
                  <Copy aria-hidden data-icon="inline-start" />
                  Copy answer
                </Button>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </PanelContent>
    </Panel>
  );
}

type Overlay = "none" | "transcript" | "rename" | "delete";

export function SessionScreen({ id }: { id: string }) {
  const { state } = useWhisper();
  const [overlay, setOverlay] = React.useState<Overlay>("none");
  const session = state.sessions.find((s) => s.id === id);
  if (!session) return <NotFound />;

  const body = bodyOf(session);
  const openWhen = (name: Overlay) => ({
    open: overlay === name,
    onOpenChange: (open: boolean) => setOverlay(open ? name : "none"),
  });

  return (
    <div className="@container mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 pt-8 pb-16">
      <Header
        session={session}
        onTranscript={() => setOverlay("transcript")}
        onRename={() => setOverlay("rename")}
        onDelete={() => setOverlay("delete")}
      />
      {body.kind === "question" ? null : <SummaryPanel body={body} />}
      {session.questions.length > 0 ? (
        <QaPanel pairs={session.questions} open={body.kind === "question"} />
      ) : null}
      {session.transcript.length > 0 ? (
        <TranscriptDrawer session={session} {...openWhen("transcript")} />
      ) : null}
      <RenameDialog session={session} {...openWhen("rename")} />
      <DeleteDialog session={session} {...openWhen("delete")} />
    </div>
  );
}
