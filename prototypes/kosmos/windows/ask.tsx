import { ArrowUp, Brain, Copy, Monitor, Plus, Sparkles, Square, X } from "lucide-react";
import { useState } from "react";
import { askModels } from "@proto/fake/content";
import { useMain } from "@proto/fake/main";
import { AssistantMessage } from "@proto/ui/assistant-message";
import { Badge } from "@proto/ui/badge";
import { Button } from "@proto/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@proto/ui/input-group";
import { Kbd } from "@proto/ui/kbd";
import { ScrollArea } from "@proto/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@proto/ui/select";
import { Shimmer } from "@proto/ui/shimmer";
import { Markdown } from "@proto/windows/markdown";

export function AskWindow() {
  const main = useMain();
  const api = window.api;
  const [draft, setDraft] = useState("");
  const { status, question, answer, shown } = main.ask;
  const busy = status === "thinking" || status === "streaming";

  const label =
    status === "thinking" ? "Thinking" : status === "idle" ? "Analyze" : "AI Response";
  const Icon = status === "idle" ? Brain : Sparkles;

  const submit = () => {
    if (busy) return api.ask.interruptStream();
    if (!draft.trim()) return;
    api.ask.sendQuestion(draft);
    setDraft("");
  };

  return (
    <div className="flex max-h-[560px] flex-col">
      <div data-slot="window-bar" className="flex h-12 shrink-0 items-center gap-2 ps-4 pe-2.5">
        <Icon aria-hidden className="size-4 text-primary" />
        <span className="text-small font-medium">
          {status === "thinking" ? <Shimmer>Thinking…</Shimmer> : label}
        </span>
        <span className="flex-1" />
        {question ? (
          <Badge variant="secondary" className="max-w-[260px]" title={question}>
            <span className="truncate">{question}</span>
          </Badge>
        ) : null}
        <Button variant="ghost" size="sm" onClick={() => api.ask.newChat()}>
          <Plus aria-hidden />
          New chat
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Copy answer"
          disabled={!answer}
          onClick={() => api.ask.copy()}
        >
          <Copy aria-hidden />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => api.ask.close()}>
          <X aria-hidden />
        </Button>
      </div>

      {question ? (
        <ScrollArea className="min-h-0 flex-1" viewportClassName="px-4 pb-3">
          <div className="flex flex-col gap-4 pt-1">
            <AssistantMessage role="user">{question}</AssistantMessage>
            {status === "thinking" ? (
              <div className="flex items-center gap-2 text-small text-muted-foreground">
                <span aria-hidden className="proto-dots inline-flex gap-1">
                  <span />
                  <span />
                  <span />
                </span>
                <Shimmer>Reading the last two minutes of the call</Shimmer>
              </div>
            ) : (
              <AssistantMessage
                author={{ name: "Whisper" }}
                model={askModels.find(({ value }) => value === main.askModel)?.label}
                status={status === "streaming" ? "streaming" : "done"}
                copyText={answer}
                onCopy={() => api.ask.copy()}
              >
                <Markdown source={answer.slice(0, shown)} />
              </AssistantMessage>
            )}
          </div>
        </ScrollArea>
      ) : (
        <p className="px-4 pt-1 pb-3 text-small text-muted-foreground">
          Ask about the call, the screen, or anything else. Whisper answers here.
        </p>
      )}

      <div data-slot="window-footer" className="flex shrink-0 items-center gap-2 px-3 pt-1 pb-3">
        <InputGroup className="h-9 flex-1">
          <InputGroupInput
            aria-label="Ask anything"
            placeholder="Ask anything"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
          />
          <InputGroupAddon align="inline-end">
            <Select
              items={askModels}
              value={main.askModel}
              onValueChange={(value) => value && api.ask.setModel(value)}
            >
              <SelectTrigger aria-label="AI model" className="h-6.5 bg-transparent ps-2 pe-1.5 text-small shadow-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {askModels.map((model) => (
                  <SelectItem key={model.value} value={model.value}>
                    {model.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </InputGroupAddon>
        </InputGroup>
        <Button
          variant={main.useScreen ? "primary" : "secondary"}
          size="md"
          aria-pressed={main.useScreen}
          data-slot="use-screen"
          onClick={() => api.ask.setUseScreenCapture(!main.useScreen)}
        >
          <Monitor aria-hidden />
          Use Screen
        </Button>
        <Button variant="primary" size="md" onClick={submit} disabled={!busy && !draft.trim()}>
          {busy ? (
            <>
              <Square aria-hidden className="fill-current" />
              Stop
            </>
          ) : (
            <>
              <ArrowUp aria-hidden />
              Submit
              <Kbd className="bg-transparent text-primary-foreground/80 shadow-none">↵</Kbd>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
