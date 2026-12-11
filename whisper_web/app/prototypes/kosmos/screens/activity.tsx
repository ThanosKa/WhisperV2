"use client";

import { functionalUpdate } from "@tanstack/react-table";
import {
  Clock,
  Ellipsis,
  ExternalLink,
  MessageSquare,
  Mic,
  Pencil,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "../_kosmos/ui/button";
import {
  createDataTableColumnHelper,
  DataTable,
  DataTableColumnHeader,
  DataTableContent,
  DataTableFooter,
  DataTableToolbar,
  useDataTable,
} from "../_kosmos/ui/data-table";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../_kosmos/ui/dropdown-menu";
import { EmptyState } from "../_kosmos/ui/empty";
import { Field, FieldLabel } from "../_kosmos/ui/field";
import { Input } from "../_kosmos/ui/input";
import {
  Panel,
  PanelAction,
  PanelContent,
  PanelDescription,
  PanelHeader,
  PanelTitle,
} from "../_kosmos/ui/panel";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../_kosmos/ui/segmented-control";
import {
  StatCard,
  StatCardContent,
  StatCardDescription,
  StatCardHeader,
  StatCardIcon,
  StatCardLabel,
  StatCardValue,
} from "../_kosmos/ui/stat-card";
import { StatusDot } from "../_kosmos/ui/status";
import { profile, type Session, type SessionKind } from "../whisper/data";
import {
  formatDuration,
  formatStarted,
  formatTotal,
  greeting,
  kindLabel,
} from "../whisper/format";
import { useWhisper } from "../whisper/store";

const kindIcon = { meeting: Mic, question: MessageSquare } as const;

const kinds: { kind: SessionKind; label: string; noun: string }[] = [
  { kind: "meeting", label: "Meetings", noun: "meetings" },
  { kind: "question", label: "Questions", noun: "questions" },
];

const emptyCopy: Record<SessionKind, { title: string; description: string }> = {
  meeting: {
    title: "No meetings yet",
    description:
      "Start a meeting in the desktop app using the Listen feature to see your meeting transcripts and summaries here.",
  },
  question: {
    title: "No questions yet",
    description:
      "Ask questions in the desktop app to see your Q&A history here.",
  },
};

const PAGE_SIZE = 10;

const titleMatches = (session: Session, query: string) =>
  session.title.toLowerCase().includes(query.trim().toLowerCase());

/** The dialog a row's menu opened. It stays set while the dialog animates out. */
type RowDialog = { kind: "rename" | "delete"; session: Session };

const RowActionsContext = React.createContext<{
  open: (session: Session) => void;
  ask: (dialog: RowDialog) => void;
}>({ open: () => {}, ask: () => {} });

function KindTile({ kind }: { kind: SessionKind }) {
  const Icon = kindIcon[kind];
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-transparent bg-secondary text-muted-foreground shadow-control"
    >
      <Icon className="size-4" />
    </span>
  );
}

function SessionCell({ session }: { session: Session }) {
  const { open } = React.useContext(RowActionsContext);
  return (
    <div className="flex max-w-96 min-w-0 items-center gap-3">
      <KindTile kind={session.kind} />
      <div className="flex min-w-0 flex-1 flex-col items-start">
        <Button
          variant="item"
          size="sm"
          onClick={() => open(session)}
          className="-mx-1 h-5 max-w-full justify-start rounded-sm px-1 text-body font-medium"
        >
          <span title={session.title} className="truncate">
            {session.title}
          </span>
        </Button>
        <span className="flex items-center gap-2 text-caption text-muted-foreground">
          {kindLabel[session.kind]}
          {session.active ? (
            <StatusDot status="running" className="text-foreground">
              Listening
            </StatusDot>
          ) : null}
        </span>
      </div>
    </div>
  );
}

function RowActions({ session }: { session: Session }) {
  const { open, ask } = React.useContext(RowActionsContext);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="item"
            size="icon-sm"
            aria-label={`Actions for ${session.title}`}
            className="text-muted-foreground"
          />
        }
      >
        <Ellipsis aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => open(session)}>
          <ExternalLink />
          Open
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => ask({ kind: "rename", session })}>
          <Pencil />
          Rename
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => ask({ kind: "delete", session })}
        >
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const column = createDataTableColumnHelper<Session>();
const columns = column.columns([
  column.accessor("title", {
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    cell: ({ row }) => <SessionCell session={row.original} />,
    sortFn: (a, b, id) =>
      a.getValue<string>(id).localeCompare(b.getValue<string>(id)),
    enableHiding: false,
    meta: {
      label: "Title",
      sortLabels: ["A to Z", "Z to A"],
      className: "ps-4",
    },
  }),
  column.accessor("startedAt", {
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    cell: ({ row }) => (
      <time dateTime={row.original.startedAt}>
        {formatStarted(row.original.startedAt)}
      </time>
    ),
    sortFn: (a, b, id) =>
      a.getValue<string>(id).localeCompare(b.getValue<string>(id)),
    enableHiding: false,
    meta: {
      label: "Started",
      sortLabels: ["Oldest first", "Newest first"],
      className: "hidden @min-[34rem]:table-cell",
      cellClassName: "text-muted-foreground",
    },
  }),
  column.accessor("duration", {
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    cell: ({ row }) => formatDuration(row.original.duration),
    sortFn: "basic",
    enableHiding: false,
    meta: {
      label: "Duration",
      align: "end",
      sortLabels: ["Shortest first", "Longest first"],
    },
  }),
  column.display({
    id: "actions",
    enableSorting: false,
    enableHiding: false,
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => <RowActions session={row.original} />,
    meta: {
      className: "pe-4 text-end",
      headerClassName: "w-12",
      skeleton: null,
    },
  }),
]);

// DataTableSearch reads the table's filter without subscribing to it, so under
// React Compiler the field keeps its first value. This one reads `query`.
function TitleSearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = React.useId();
  return (
    <div className="relative w-full @lg:w-56">
      <Search
        aria-hidden
        className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input
        id={id}
        type="search"
        placeholder="Search titles…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-7.5 ps-8"
      />
    </div>
  );
}

function Stats({ sessions }: { sessions: Session[] }) {
  const meetings = sessions.filter((s) => s.kind === "meeting");
  const meetingSeconds = meetings.reduce((sum, s) => sum + s.duration, 0);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <StatCard>
        <StatCardHeader>
          <StatCardIcon>
            <Clock />
          </StatCardIcon>
          <StatCardLabel>Total time in meetings</StatCardLabel>
        </StatCardHeader>
        <StatCardContent>
          <StatCardValue>{formatTotal(meetingSeconds)}</StatCardValue>
          <StatCardDescription>
            Across {meetings.length}{" "}
            {meetings.length === 1 ? "meeting" : "meetings"}
          </StatCardDescription>
        </StatCardContent>
      </StatCard>
      <StatCard>
        <StatCardHeader>
          <StatCardIcon>
            <Sparkles />
          </StatCardIcon>
          <StatCardLabel>Whisper Uses</StatCardLabel>
        </StatCardHeader>
        <StatCardContent>
          <StatCardValue>{sessions.length}</StatCardValue>
          <StatCardDescription>Meetings and questions</StatCardDescription>
        </StatCardContent>
      </StatCard>
    </div>
  );
}

function RenameDialog({
  dialog,
  open,
  onOpenChange,
}: {
  dialog: RowDialog | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { renameSession } = useWhisper();
  const [draft, setDraft] = React.useState("");
  const [shownFor, setShownFor] = React.useState<RowDialog | null>(null);
  if (open && dialog !== shownFor) {
    setShownFor(dialog);
    setDraft(dialog?.session.title ?? "");
  }
  const title = draft.trim();
  const canSave = title !== "" && title !== dialog?.session.title;
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!dialog || !canSave) return;
    renameSession(dialog.session.id, title);
    onOpenChange(false);
    toast("Renamed");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={save} className="contents">
          <DialogHeader>
            <DialogTitle>
              Rename{" "}
              {dialog
                ? kindLabel[dialog.session.kind].toLowerCase()
                : "session"}
            </DialogTitle>
            <DialogDescription>
              The new title shows in your activity and in the desktop app.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field>
              <FieldLabel>Title</FieldLabel>
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                autoFocus
                autoComplete="off"
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" type="button" />}>
              Cancel
            </DialogClose>
            <Button variant="primary" type="submit" disabled={!canSave}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  dialog,
  open,
  onOpenChange,
}: {
  dialog: RowDialog | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { deleteSession } = useWhisper();
  const remove = () => {
    if (!dialog) return;
    deleteSession(dialog.session.id);
    onOpenChange(false);
    toast("Session deleted");
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this activity?</DialogTitle>
          <DialogDescription>
            {dialog ? `“${dialog.session.title}”` : "This session"} and its
            transcript, summary and answers are deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>
            Cancel
          </DialogClose>
          <Button variant="destructive" onClick={remove}>
            <Trash2 aria-hidden data-icon="inline-start" />
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ActivityScreen() {
  const { state, navigate } = useWhisper();
  const [kind, setKind] = React.useState<SessionKind>("meeting");
  const [query, setQuery] = React.useState("");
  const [sorting, setSorting] = React.useState([
    { id: "startedAt", desc: true },
  ]);
  const [pageIndex, setPageIndex] = React.useState(0);
  const [dialog, setDialog] = React.useState<RowDialog | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const rows = React.useMemo(
    () => state.sessions.filter((s) => s.kind === kind),
    [state.sessions, kind],
  );
  const matching = rows.filter((s) => titleMatches(s, query)).length;
  const lastPage = Math.max(0, Math.ceil(matching / PAGE_SIZE) - 1);
  const pagination = React.useMemo(
    () => ({ pageIndex: Math.min(pageIndex, lastPage), pageSize: PAGE_SIZE }),
    [pageIndex, lastPage],
  );

  const table = useDataTable({
    data: rows,
    columns,
    getRowId: (row) => row.id,
    getColumnCanGlobalFilter: (candidate) => candidate.id === "title",
    globalFilterFn: (row, _columnId, value: string) =>
      titleMatches(row.original, value),
    state: { globalFilter: query, sorting, pagination },
    onGlobalFilterChange: (updater) => {
      setQuery(String(functionalUpdate(updater, query) ?? ""));
      setPageIndex(0);
    },
    onSortingChange: (updater) => {
      setSorting(functionalUpdate(updater, sorting));
      setPageIndex(0);
    },
    onPaginationChange: (updater) =>
      setPageIndex(functionalUpdate(updater, pagination).pageIndex),
  });

  const current = kinds.find((k) => k.kind === kind) ?? kinds[0]!;
  const firstName = profile.displayName.split(" ")[0];
  const actions = React.useMemo(
    () => ({
      open: (session: Session) =>
        navigate({ screen: "session", id: session.id }),
      ask: (next: RowDialog) => {
        setDialog(next);
        setDialogOpen(true);
      },
    }),
    [navigate],
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-title font-medium">
          {greeting()}, {firstName}
        </h1>
        <p className="text-small text-muted-foreground">
          Your meetings and questions from the Whisper desktop app.
        </p>
      </div>

      <Stats sessions={state.sessions} />

      <Panel>
        <PanelHeader>
          <PanelTitle>Your Past Activity</PanelTitle>
          <PanelDescription>
            Open a session to read its summary, transcript and answers.
          </PanelDescription>
          <PanelAction>
            <SegmentedControl
              aria-label="Activity type"
              value={kind}
              onValueChange={(value) => {
                setKind(value === "question" ? "question" : "meeting");
                setPageIndex(0);
              }}
            >
              {kinds.map((k) => (
                <SegmentedControlItem key={k.kind} value={k.kind}>
                  {k.label}
                  <span className="text-caption font-normal text-muted-foreground tabular-nums">
                    {state.sessions.filter((s) => s.kind === k.kind).length}
                  </span>
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </PanelAction>
        </PanelHeader>
        <PanelContent>
          <RowActionsContext.Provider value={actions}>
            <DataTable>
              <DataTableToolbar>
                <TitleSearch
                  label={`Search ${current.noun}`}
                  value={query}
                  onChange={(next) => {
                    setQuery(next);
                    setPageIndex(0);
                  }}
                />
              </DataTableToolbar>
              <DataTableContent
                table={table}
                aria-label={current.label}
                onRowClick={(row) => actions.open(row.original)}
                empty={
                  rows.length === 0 ? (
                    <EmptyState
                      className="py-10"
                      headingLevel={3}
                      variant="first-use"
                      icon={<KindTile kind={kind} />}
                      title={emptyCopy[kind].title}
                      description={emptyCopy[kind].description}
                    />
                  ) : (
                    <EmptyState
                      className="py-10"
                      headingLevel={3}
                      variant="no-results"
                      noun={current.noun}
                      query={query}
                      onClear={() => setQuery("")}
                      clearLabel="Clear search"
                    />
                  )
                }
              />
              <DataTableFooter
                table={table}
                noun={current.noun.replace(/s$/, "")}
              />
            </DataTable>
          </RowActionsContext.Provider>
        </PanelContent>
      </Panel>

      <RenameDialog
        dialog={dialog?.kind === "rename" ? dialog : null}
        open={dialogOpen && dialog?.kind === "rename"}
        onOpenChange={setDialogOpen}
      />
      <DeleteDialog
        dialog={dialog?.kind === "delete" ? dialog : null}
        open={dialogOpen && dialog?.kind === "delete"}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}
