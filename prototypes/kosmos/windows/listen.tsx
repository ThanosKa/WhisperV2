import { Copy, CornerDownRight, MessageSquareText, Sparkles } from "lucide-react";
import { useEffect, useRef } from "react";
import { analysisPresets, fixedPrompts, followUps } from "@proto/fake/content";
import { formatElapsed, useMain } from "@proto/fake/main";
import { Button } from "@proto/ui/button";
import { EmptyState } from "@proto/ui/empty";
import { ScrollArea } from "@proto/ui/scroll-area";
import { SegmentedControl, SegmentedControlItem } from "@proto/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@proto/ui/select";
import { cn } from "@proto/lib/cn";

const presetItems = analysisPresets.map(({ id, label }) => ({ value: id, label }));

export function ListenWindow() {
  const main = useMain();
  const api = window.api;
  const preset = analysisPresets.find(({ id }) => id === main.analysisPreset) ?? analysisPresets[0];
  const viewportRef = useRef<HTMLDivElement>(null);
  const live = main.listenStatus === "inSession";

  // Keep the newest line in view, like the real window does.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport && main.listenView === "transcript") viewport.scrollTop = viewport.scrollHeight;
  }, [main.lines.length, main.partial?.text, main.listenView]);

  const title =
    main.listenStatus === "inSession"
      ? `Listening ${formatElapsed(main.elapsed)}`
      : main.listenStatus === "paused"
        ? `Paused ${formatElapsed(main.elapsed)}`
        : "Live insights";

  return (
    <div className="flex h-full flex-col">
      <div data-slot="window-bar" className="flex h-11 shrink-0 items-center gap-2 ps-3.5 pe-2">
        <span className="flex min-w-0 flex-1 items-center gap-2 text-small font-medium">
          <span
            aria-hidden
            data-live={live || undefined}
            className={cn(
              "proto-live-dot size-1.5 shrink-0 rounded-full",
              live ? "bg-destructive" : "bg-muted-foreground",
            )}
          />
          <span className="truncate tabular-nums">{title}</span>
        </span>
        <Select
          items={presetItems}
          value={main.analysisPreset}
          onValueChange={(value) => value && api.listen.setAnalysisPreset(value)}
        >
          <SelectTrigger aria-label="Analysis preset" className="h-7 w-[118px] ps-2.5 pe-2 text-small">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {presetItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SegmentedControl
          size="sm"
          aria-label="View"
          value={main.listenView}
          onValueChange={(value) => api.listen.setView(value === "insights" ? "insights" : "transcript")}
        >
          <SegmentedControlItem value="transcript" aria-label="Transcript">
            <MessageSquareText aria-hidden />
          </SegmentedControlItem>
          <SegmentedControlItem value="insights" aria-label="Insights">
            <Sparkles aria-hidden />
          </SegmentedControlItem>
        </SegmentedControl>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={main.listenView === "transcript" ? "Copy transcript" : "Copy insights"}
          onClick={() => api.listen.copy(main.listenView)}
        >
          <Copy aria-hidden />
        </Button>
      </div>

      <ScrollArea className="min-h-0 flex-1" viewportRef={viewportRef} viewportClassName="px-3.5 pb-3">
        {main.listenView === "transcript" ? (
          main.lines.length === 0 && !main.partial ? (
            <EmptyState
              variant="first-use"
              compact
              title={main.listenStatus === "inSession" ? "Waiting for speech" : "No transcript yet"}
              description="What you and the other side say shows up here."
              icon={<MessageSquareText aria-hidden />}
            />
          ) : (
            <ol className="flex flex-col gap-1.5 pt-1" aria-live="polite">
              {main.lines.map((line, i) => (
                <Bubble key={i} speaker={line.speaker} text={line.text} />
              ))}
              {main.partial ? <Bubble speaker={main.partial.speaker} text={main.partial.text} partial /> : null}
            </ol>
          )
        ) : (
          <div className="flex flex-col gap-4 pt-1">
            <section className="flex flex-col gap-2">
              <h2 data-slot="insights-title" className="text-title">
                {preset.title}
              </h2>
              <ul className="flex list-disc flex-col gap-1.5 ps-4 text-small text-foreground/90 marker:text-muted-foreground">
                {preset.summary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
            <section className="flex flex-col gap-1">
              <h3 data-slot="group-label" className="px-1 text-caption font-medium text-muted-foreground">
                {main.listenStatus === "afterSession" ? "Follow-Ups" : "Actions"}
              </h3>
              <ul className="-mx-1 flex flex-col">
                {(main.listenStatus === "afterSession"
                  ? followUps
                  : [...fixedPrompts, ...preset.actions]
                ).map((text) => (
                  <li key={text}>
                    <Button
                      variant="item"
                      size="sm"
                      onClick={() => api.listen.sendQuestionFromSummary(text)}
                      className="h-auto min-h-7 w-full justify-start gap-2 px-2 py-1 text-start whitespace-normal"
                    >
                      <CornerDownRight aria-hidden className="text-muted-foreground" />
                      {text}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
            <p className="text-center text-caption text-muted-foreground">Click to ask Whisper</p>
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

function Bubble({ speaker, text, partial = false }: { speaker: "me" | "them"; text: string; partial?: boolean }) {
  return (
    <li
      data-slot="transcript-line"
      data-speaker={speaker}
      className={cn("flex", speaker === "me" ? "justify-end" : "justify-start")}
    >
      <span
        className={cn(
          "max-w-[82%] rounded-2xl px-3 py-1.5 text-small",
          speaker === "me"
            ? "rounded-ee-md bg-primary text-primary-foreground shadow-primary"
            : "rounded-es-md bg-secondary text-secondary-foreground shadow-control",
          partial && "opacity-70",
        )}
      >
        {text}
      </span>
    </li>
  );
}
