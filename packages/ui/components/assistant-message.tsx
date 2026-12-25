import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  RotateCcw,
} from "lucide-react";
import * as React from "react";
import { Avatar, AvatarFallback } from "@whisper/ui/components/avatar";
import { Button } from "@whisper/ui/components/button";
import {
  Collapsible,
  CollapsibleChevron,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@whisper/ui/components/collapsible";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@whisper/ui/components/tooltip";
import { cn } from "@whisper/ui/lib/cn";

type Source = {
  id: string;
  title: string;
  url: string;
  domain?: string | undefined;
};

type AssistantMessageProps = {
  from?: "assistant" | "user" | undefined;
  author?: { name: string } | null | undefined;
  status?: "streaming" | "done" | "error" | undefined;
  caret?: boolean | undefined;
  error?: string | undefined;
  children: React.ReactNode;
  sources?: Source[] | undefined;
  onOpenSource?: ((source: { url: string }) => void) | undefined;
  copyText?: (() => string | null) | undefined;
  onRetry?: (() => void) | undefined;
  onEdit?: (() => void) | undefined;
  editButtonRef?: React.Ref<HTMLButtonElement> | undefined;
  footer?: React.ReactNode;
  bodyRef?: React.Ref<HTMLDivElement> | undefined;
  actionsVisibility?: "always" | "hover" | undefined;
  className?: string | undefined;
};

const COPIED_FOR_MS = 1500;

const iconSwap = cn(
  "opacity-0 transition-[opacity,scale,filter] duration-fast data-visible:opacity-100 data-visible:duration-base",
  "motion-safe:scale-25 motion-safe:blur-xs motion-safe:data-visible:scale-100 motion-safe:data-visible:blur-none",
);

const hoverOnly =
  "transition-[opacity] pointer-fine:opacity-0 pointer-fine:group-hover/message:opacity-100 pointer-fine:focus-within:opacity-100";

function SourceList({
  sources,
  onOpenSource,
}: {
  sources: Source[];
  onOpenSource: ((source: { url: string }) => void) | undefined;
}) {
  return (
    <Collapsible data-slot="assistant-message-sources">
      <CollapsibleTrigger variant="ghost" size="sm" className="-ms-2">
        <span className="tabular-nums">{sources.length}</span>{" "}
        {sources.length === 1 ? "source" : "sources"}
        <CollapsibleChevron size="sm" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="m-0 list-none divide-y divide-border ps-0 pt-1">
          {sources.map((source, index) => (
            <li key={source.id}>
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => {
                  if (!onOpenSource) return;
                  event.preventDefault();
                  onOpenSource({ url: source.url });
                }}
                className="flex min-h-9 items-center gap-2 rounded-lg px-2 py-1.5 text-foreground no-underline transition-[background-color] hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span className="w-4 shrink-0 text-caption text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-small font-medium wrap-break-word">
                    {source.title}
                  </span>
                  {source.domain ? (
                    <span className="block text-caption text-muted-foreground wrap-break-word">
                      {source.domain}
                    </span>
                  ) : null}
                </span>
                <ExternalLink
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="sr-only">(opens in your browser)</span>
              </a>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ActionButton({
  label,
  onClick,
  ref,
  children,
}: {
  label: string;
  onClick: () => void;
  ref?: React.Ref<HTMLButtonElement> | undefined;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            ref={ref}
            aria-label={label}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function CopyAction({
  copyText,
  label,
}: {
  copyText: () => string | null;
  label: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const timer = React.useRef<number | undefined>(undefined);

  const copy = () => {
    const text = copyText();
    if (text === null) return;
    void navigator.clipboard.writeText(text).then(
      () => {
        window.clearTimeout(timer.current);
        setCopied(true);
        timer.current = window.setTimeout(
          () => setCopied(false),
          COPIED_FOR_MS,
        );
      },
      () => undefined,
    );
  };

  return (
    <>
      <ActionButton label={copied ? "Copied" : label} onClick={copy}>
        <span aria-hidden className="relative size-3 *:absolute *:inset-0">
          <Copy data-visible={!copied || undefined} className={iconSwap} />
          <Check data-visible={copied || undefined} className={iconSwap} />
        </span>
      </ActionButton>
      <output className="sr-only">{copied ? "Copied" : ""}</output>
    </>
  );
}

function AssistantMessage({
  from = "assistant",
  author = { name: "Assistant" },
  status = "done",
  caret = true,
  error,
  children,
  sources,
  onOpenSource,
  copyText,
  onRetry,
  onEdit,
  editButtonRef,
  footer,
  bodyRef,
  actionsVisibility = "always",
  className,
}: AssistantMessageProps) {
  if (from === "user") {
    return (
      <article
        data-slot="assistant-message"
        data-role="user"
        className={cn("group/message flex flex-col items-end gap-1", className)}
      >
        <div className="flex w-full items-center justify-end gap-1">
          {copyText || onEdit ? (
            <TooltipProvider>
              <div className={cn("flex shrink-0 items-center", hoverOnly)}>
                {onEdit ? (
                  <ActionButton
                    ref={editButtonRef}
                    label="Edit message"
                    onClick={onEdit}
                  >
                    <Pencil />
                  </ActionButton>
                ) : null}
                {copyText ? (
                  <CopyAction copyText={copyText} label="Copy message" />
                ) : null}
              </div>
            </TooltipProvider>
          ) : null}
          <div
            ref={bodyRef}
            className="box-border max-w-[80%] rounded-2xl border border-transparent bg-secondary px-3 py-2 text-body wrap-break-word whitespace-pre-wrap text-secondary-foreground shadow-control"
          >
            {children}
          </div>
        </div>
        {footer}
      </article>
    );
  }

  return (
    <article
      data-slot="assistant-message"
      data-role="assistant"
      data-status={status}
      aria-busy={status === "streaming"}
      className={cn("group/message flex flex-col gap-2", className)}
    >
      {author === null ? null : (
        <header className="flex items-center gap-2">
          <Avatar size="sm">
            <AvatarFallback>{author.name.charAt(0)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 text-small font-medium wrap-break-word">
            {author.name}
          </span>
        </header>
      )}

      <div
        ref={bodyRef}
        data-slot="assistant-message-body"
        className="max-w-[40em] text-body text-pretty wrap-break-word"
      >
        {children}
        {status === "streaming" && caret ? (
          <span
            aria-hidden
            className="ms-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-foreground align-middle"
          />
        ) : null}
      </div>

      <div role="alert" className="empty:sr-only">
        {status === "error" ? (
          <div className="flex flex-wrap items-center gap-2">
            <AlertCircle
              aria-hidden
              className="size-3.5 shrink-0 text-destructive"
            />
            <span className="text-small">
              {error ?? "This reply didn’t finish."}
            </span>
            {onRetry ? (
              <Button variant="secondary" onClick={onRetry}>
                <RotateCcw aria-hidden />
                Retry
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {sources && sources.length > 0 && status !== "streaming" ? (
        <div className="max-w-[40em]">
          <SourceList sources={sources} onOpenSource={onOpenSource} />
        </div>
      ) : null}

      {status === "done" && (copyText || onRetry) ? (
        <TooltipProvider>
          <div
            data-slot="assistant-message-actions"
            className={cn(
              "-ms-1.5 flex items-center gap-0.5",
              actionsVisibility === "hover" && hoverOnly,
            )}
          >
            {copyText ? <CopyAction copyText={copyText} label="Copy" /> : null}
            {onRetry ? (
              <ActionButton label="Retry" onClick={onRetry}>
                <RotateCcw aria-hidden />
              </ActionButton>
            ) : null}
          </div>
        </TooltipProvider>
      ) : null}
    </article>
  );
}

export {
  AssistantMessage,
  CopyAction,
  type AssistantMessageProps,
  type Source,
};
