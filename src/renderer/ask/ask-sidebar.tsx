import { MoreHorizontal, Pencil, Search, Trash2 } from "lucide-react";
import {
  startTransition,
  useEffectEvent,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Button } from "@whisper/ui/components/button";
import {
  createDropdownMenuHandle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@whisper/ui/components/dropdown-menu";
import { Input } from "@whisper/ui/components/input";
import { ScrollArea } from "@whisper/ui/components/scroll-area";
import { cn } from "@whisper/ui/lib/cn";
import { showFocusRing } from "@/renderer/shared/keyboard-focus";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { type AskChatId, type AskChatSummary } from "@/shared/ask-thread";
import { SESSION_TITLE_MAX_LENGTH } from "@/shared/session-title";
import {
  focusAfterDelete,
  foundText,
  groupChats,
  movedTo,
  rowMoveOf,
} from "./chat-list-state";
import { chatsMotion } from "./chats-motion";
import { DeleteChatDialog } from "./delete-chat-dialog";

export const SIDEBAR_ID = "ask-past-chats";

const ROWS_WHILE_OPENING = 40;

const NONE_RETITLED: ReadonlySet<AskChatId> = new Set();

type LoadedChats = {
  chats: AskChatSummary[];
  query: string;
  at: Date;
  retitled: ReadonlySet<AskChatId>;
};
type Deletion = { chat: AskChatSummary; open: boolean };
type RowMenu = ComponentProps<
  typeof DropdownMenuTrigger<AskChatSummary>
>["handle"];

const ROW = "data-chat-row";
const OPTIONS = "data-chat-options";

export function AskSidebar({
  isOpen,
  onClosed,
  openChatId,
  dialogContainer,
  menuContainer,
  onChatOpened,
  onDeleteDialogChange,
}: {
  isOpen: boolean;
  onClosed: () => void;
  openChatId: AskChatId | undefined;
  dialogContainer: RefObject<HTMLElement | null>;
  menuContainer: RefObject<HTMLElement | null>;
  onChatOpened: () => void;
  onDeleteDialogChange: (open: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<LoadedChats | null>(null);
  const [query, setQuery] = useState("");
  const [focusedId, setFocusedId] = useState<AskChatId | null>(null);
  const [renamingId, setRenamingId] = useState<AskChatId | null>(null);
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const showDeletion = (next: Deletion) => {
    setDeletion(next);
    onDeleteDialogChange(next.open);
  };
  const [problem, setProblem] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [menu] = useState(() => createDropdownMenuHandle<AskChatSummary>());

  const [hasOpened, setHasOpened] = useState(false);

  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const lastLoad = useRef(0);
  const menuPick = useRef(false);
  const focusAfterDialog = useRef<() => HTMLElement | null>(() => null);

  const load = ({ query: wanted }: { query: string }) => {
    lastLoad.current += 1;
    const ticket = lastLoad.current;
    window.api.ask.listChats({ query: wanted }).then(
      (chats) => {
        if (ticket !== lastLoad.current) return;
        setLoaded((current) => ({
          chats,
          query: wanted,
          at: new Date(),
          retitled: retitledChats({ before: current?.chats ?? [], now: chats }),
        }));
        setLoadFailed(false);
      },
      () => {
        if (ticket === lastLoad.current) setLoadFailed(true);
      },
    );
  };
  const reload = () => load({ query });

  useIpcEvent({ channel: "ask:chats-changed", listener: reload });
  const reloadOnShow = useEffectEvent(reload);
  useMountEffect(() => {
    const listener = () => reloadOnShow();
    listener();
    window.addEventListener("focus", listener);
    return () => window.removeEventListener("focus", listener);
  });

  useMountEffect(() => {
    const moves = nav.current?.getAnimations({ subtree: true }) ?? [];
    void Promise.allSettled(moves.map((move) => move.finished)).then(() =>
      startTransition(() => setHasOpened(true)),
    );
  });

  const chats = loaded?.chats ?? [];
  const rows = hasOpened ? chats : chats.slice(0, ROWS_WHILE_OPENING);
  const reachableId =
    [focusedId, openChatId].find((id) =>
      chats.some((chat) => chat.id === id),
    ) ?? chats[0]?.id;

  const elementOf = ({
    id,
    part,
  }: {
    id: AskChatId;
    part: typeof ROW | typeof OPTIONS;
  }) =>
    list.current?.querySelector<HTMLElement>(`[${part}="${CSS.escape(id)}"]`) ??
    null;

  const focusRow = (id: AskChatId | undefined) => {
    if (id !== undefined) elementOf({ id, part: ROW })?.focus();
  };

  const changeQuery = (next: string) => {
    setQuery(next);
    setProblem(null);
    load({ query: next });
  };

  const openChat = (chat: AskChatSummary) => {
    setProblem(null);
    window.api.ask.openChat({ chatId: chat.id }).then(
      (outcome) => {
        if (outcome.success) return;
        setProblem(outcome.error);
        reload();
      },
      () => setProblem("Could not open this chat. Try again."),
    );
    onChatOpened();
  };

  const saveTitle = ({
    chat,
    title,
  }: {
    chat: AskChatSummary;
    title: string;
  }) => {
    if (title === "" || title === chat.title) return;
    setProblem(null);
    setLoaded(
      (current) =>
        current && {
          ...current,
          retitled: NONE_RETITLED,
          chats: current.chats.map((other) =>
            other.id === chat.id ? { ...other, title } : other,
          ),
        },
    );
    const failed = (error: string) => {
      setProblem(error);
      reload();
    };
    window.api.ask.renameChat({ chatId: chat.id, title }).then(
      (outcome) => {
        if (!outcome.success) failed(outcome.error);
      },
      () => failed("Could not rename this chat. Try again."),
    );
  };

  const askToDelete = (chat: AskChatSummary) => {
    focusAfterDialog.current = () => elementOf({ id: chat.id, part: OPTIONS });
    showDeletion({ chat, open: true });
  };

  const deleteChat = async (chat: AskChatSummary): Promise<string | null> => {
    const outcome = await window.api.ask
      .deleteChat({ chatId: chat.id })
      .catch(() => ({
        success: false as const,
        error: "Could not delete this chat. Try again.",
      }));
    if (!outcome.success) return outcome.error;
    const next = focusAfterDelete({ chats, deleted: chat.id });
    focusAfterDialog.current = () =>
      (next && elementOf({ id: next, part: ROW })) ?? search.current;
    setLoaded(
      (current) =>
        current && {
          ...current,
          chats: current.chats.filter(({ id }) => id !== chat.id),
        },
    );
    showDeletion({ chat, open: false });
    return null;
  };

  const onRowKeyDown = ({
    event,
    from,
  }: {
    event: KeyboardEvent;
    from: AskChatId;
  }) => {
    const move = rowMoveOf({ key: event.key });
    if (move === undefined) return;
    event.preventDefault();
    const to = movedTo({ chats, from, move });
    if (to !== undefined) focusRow(to);
    else if (move === "previous") search.current?.focus();
  };

  const onSearchKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      showFocusRing();
      focusRow(chats[0]?.id);
    }
    if (event.key === "Escape" && query !== "") {
      event.preventDefault();
      changeQuery("");
    }
  };

  return (
    <nav
      ref={nav}
      id={SIDEBAR_ID}
      aria-label="Past chats"
      inert={!isOpen}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && !isOpen) onClosed();
      }}
      className={cn(
        "relative shrink-0 overflow-clip transition-[width] starting:w-0",
        "after:pointer-events-none after:absolute after:inset-y-0 after:end-0 after:w-px after:bg-border",
        "max-sm:absolute max-sm:inset-y-0 max-sm:start-0 max-sm:z-10 max-sm:rounded-s-2xl max-sm:bg-popover",
        chatsMotion({ isOpen }),
        isOpen ? "w-56" : "w-0",
      )}
    >
      <div className="absolute inset-y-0 start-0 flex w-56 flex-col motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:ease-power3-out motion-reduce:starting:opacity-0">
        <div className="relative mt-12 shrink-0 px-2 pb-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute start-4.5 top-2 size-3.5 text-muted-foreground"
          />
          <Input
            ref={search}
            type="search"
            aria-label="Search chats"
            placeholder="Search chats"
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            onKeyDown={onSearchKeyDown}
            className="box-border h-7.5 ps-8 pe-2 font-sans text-small sm:text-small"
          />
          <output className="sr-only">
            {loaded === null
              ? ""
              : foundText({ query: loaded.query, count: chats.length })}
          </output>
        </div>
        {problem !== null && (
          <p
            role="alert"
            className="m-0 shrink-0 px-4 py-1.5 text-caption text-destructive"
          >
            {problem}
          </p>
        )}
        {loadFailed && (
          <div className="flex shrink-0 flex-col items-start gap-1 px-4 py-1.5">
            <p role="alert" className="m-0 text-caption text-destructive">
              Could not load your chats.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                search.current?.focus();
                setLoadFailed(false);
                reload();
              }}
            >
              Try again
            </Button>
          </div>
        )}
        <ScrollArea
          className="min-h-0 flex-1"
          viewportClassName="overscroll-contain [&>[data-slot=scroll-area-content]]:min-w-0!"
        >
          <div ref={list} className="flex flex-col gap-2 px-2 pt-1 pb-2">
            {loaded !== null && chats.length === 0 && (
              <p className="m-0 px-2 py-1.5 text-small wrap-anywhere text-muted-foreground">
                {loaded.query.trim() === ""
                  ? "No past chats yet. What you ask here will show up in this list."
                  : `No chats match “${loaded.query.trim()}”`}
              </p>
            )}
            {loaded !== null &&
              groupChats({ chats: rows, now: loaded.at }).map((group) => (
                <section key={group.label}>
                  <h2 className="m-0 px-2 py-1 text-caption font-medium text-muted-foreground">
                    {group.label}
                  </h2>
                  <ul className="m-0 flex list-none flex-col gap-px p-0">
                    {group.chats.map((chat) => (
                      <ChatRow
                        key={chat.id}
                        chat={chat}
                        isOpen={chat.id === openChatId}
                        reachable={chat.id === reachableId}
                        isRetitled={loaded?.retitled.has(chat.id) ?? false}
                        menu={menu}
                        onFocus={setFocusedId}
                        onOpen={openChat}
                        onKeyDown={onRowKeyDown}
                        renameField={
                          chat.id === renamingId ? (
                            <RenameField
                              title={chat.title}
                              onSave={(title) => saveTitle({ chat, title })}
                              onDone={({ byKey }) => {
                                setRenamingId(null);
                                if (byKey)
                                  requestAnimationFrame(() =>
                                    focusRow(chat.id),
                                  );
                              }}
                            />
                          ) : null
                        }
                      />
                    ))}
                  </ul>
                </section>
              ))}
          </div>
        </ScrollArea>
      </div>

      <DropdownMenu
        handle={menu}
        onOpenChange={(open) => {
          if (open) menuPick.current = false;
        }}
      >
        {({ payload: chat }) => (
          <DropdownMenuContent
            align="start"
            container={menuContainer}
            finalFocus={() => !menuPick.current}
            className="min-w-36 font-sans"
          >
            {chat !== undefined && (
              <>
                <DropdownMenuItem
                  onClick={() => {
                    menuPick.current = true;
                    setRenamingId(chat.id);
                  }}
                >
                  <Pencil aria-hidden />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => {
                    menuPick.current = true;
                    askToDelete(chat);
                  }}
                >
                  <Trash2 aria-hidden />
                  Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        )}
      </DropdownMenu>

      {deletion !== null && (
        <DeleteChatDialog
          key={deletion.chat.id}
          chat={deletion.chat}
          open={deletion.open}
          container={dialogContainer}
          focusAfter={() => focusAfterDialog.current()}
          onDelete={() => deleteChat(deletion.chat)}
          onClose={() => showDeletion({ ...deletion, open: false })}
        />
      )}
    </nav>
  );
}

const retitledChats = ({
  before,
  now,
}: {
  before: AskChatSummary[];
  now: AskChatSummary[];
}): ReadonlySet<AskChatId> => {
  const titles = new Map(before.map(({ id, title }) => [id, title]));
  return new Set(
    now
      .filter(({ id, title }) => (titles.get(id) ?? title) !== title)
      .map(({ id }) => id),
  );
};

function ChatRow({
  chat,
  isOpen,
  isRetitled,
  reachable,
  menu,
  onFocus,
  onOpen,
  onKeyDown,
  renameField,
}: {
  chat: AskChatSummary;
  isOpen: boolean;
  isRetitled: boolean;
  reachable: boolean;
  menu: RowMenu;
  onFocus: (id: AskChatId) => void;
  onOpen: (chat: AskChatSummary) => void;
  onKeyDown: (press: { event: KeyboardEvent; from: AskChatId }) => void;
  renameField: ReactNode;
}) {
  const tabIndex = reachable ? 0 : -1;
  const focused = () => onFocus(chat.id);
  const isRenaming = renameField !== null;
  return (
    <li
      className={cn(
        "group relative flex items-center rounded-lg pe-1 hover:bg-accent has-data-popup-open:bg-accent",
        isOpen && "bg-accent",
      )}
    >
      <Button
        {...{ [ROW]: chat.id }}
        variant="item"
        tabIndex={tabIndex}
        aria-current={isOpen ? "true" : undefined}
        title={chat.title}
        onClick={() => onOpen(chat)}
        onFocus={focused}
        onKeyDown={(event) => onKeyDown({ event, from: chat.id })}
        className={cn(
          "h-8 min-w-0 flex-1 justify-start px-2 font-sans text-small font-normal hover:not-data-disabled:bg-transparent",
          isOpen && "font-medium",
          isRenaming && "invisible",
        )}
      >
        <span
          key={chat.title}
          dir="auto"
          className={cn(
            "truncate text-start transition-[opacity] duration-base ease-power3-out",
            isRetitled && "starting:opacity-0",
          )}
        >
          {chat.title}
        </span>
      </Button>
      <DropdownMenuTrigger
        {...{ [OPTIONS]: chat.id }}
        handle={menu}
        payload={chat}
        tabIndex={tabIndex}
        onFocus={focused}
        aria-label={`Options for ${chat.title}`}
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn(
              "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-popup-open:opacity-100",
              isOpen && "opacity-100",
              isRenaming && "invisible",
            )}
          />
        }
      >
        <MoreHorizontal aria-hidden className="size-3.5" />
      </DropdownMenuTrigger>
      {renameField}
    </li>
  );
}

function RenameField({
  title,
  onSave,
  onDone,
}: {
  title: string;
  onSave: (title: string) => void;
  onDone: (end: { byKey: boolean }) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const ended = useRef(false);
  const titleBefore = useRef(title);

  useMountEffect(() => {
    field.current?.focus();
    field.current?.select();
  });

  const end = ({ save, byKey }: { save: boolean; byKey: boolean }) => {
    if (ended.current) return;
    ended.current = true;
    const typed = field.current?.value.trim() ?? "";
    if (save && typed !== titleBefore.current) onSave(typed);
    onDone({ byKey });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    end({ save: event.key === "Enter", byKey: true });
  };

  return (
    <Input
      ref={field}
      aria-label="Chat name"
      dir="auto"
      defaultValue={title}
      maxLength={SESSION_TITLE_MAX_LENGTH}
      onKeyDown={onKeyDown}
      onBlur={() => end({ save: true, byKey: false })}
      className="absolute inset-0 box-border h-8 px-2 font-sans text-small sm:text-small"
    />
  );
}
