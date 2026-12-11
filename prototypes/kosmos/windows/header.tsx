import { ChevronDown, ChevronUp, EllipsisVertical, Move, Pause, Play } from "lucide-react";
import { forwardRef } from "react";
import { useMain } from "@proto/fake/main";
import { Button } from "@proto/ui/button";
import { Kbd, KbdGroup } from "@proto/ui/kbd";
import { Separator } from "@proto/ui/separator";
import { SoundBars } from "@proto/windows/shell";

// The header's content. The Scene wraps it in the positioned window.
export const HeaderBar = forwardRef<HTMLDivElement>(function HeaderBar(_, ref) {
  const main = useMain();
  const api = window.api;
  const status = main.listenStatus;

  return (
    <div ref={ref} className="flex h-[47px] items-center gap-1 ps-2 pe-1.5">
      <Button
        variant="primary"
        size="sm"
        data-slot="plan-pill"
        className="rounded-full"
        onClick={() => api.settings.action("Opening pricing page")}
      >
        Upgrade to Pro
      </Button>

      {status === "beforeSession" ? (
        <Button variant="secondary" size="sm" onClick={() => api.listen.changeSession("toggle")}>
          Listen
          <SoundBars live={false} />
        </Button>
      ) : null}
      {status === "inSession" ? (
        <Button
          variant="secondary"
          size="sm"
          aria-label="Stop listening"
          data-listening=""
          onClick={() => api.listen.changeSession("toggle")}
        >
          <Pause aria-hidden className="fill-current" />
          <SoundBars live />
        </Button>
      ) : null}
      {status === "paused" ? (
        <>
          <Button variant="primary" size="sm" onClick={() => api.listen.changeSession("toggle")}>
            <Play aria-hidden className="fill-current" />
            Resume
          </Button>
          <Button variant="secondary" size="sm" onClick={() => api.listen.changeSession("done")}>
            Done
          </Button>
        </>
      ) : null}
      {status === "afterSession" ? (
        <Button variant="secondary" size="sm" onClick={() => api.listen.changeSession("toggle")}>
          Done
        </Button>
      ) : null}

      {status !== "beforeSession" ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={main.listenVisible ? "Hide Listen" : "Show Listen"}
          onClick={() => api.listen.setWindowVisibility(!main.listenVisible)}
        >
          {main.listenVisible ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
        </Button>
      ) : null}

      <Separator orientation="vertical" className="mx-0.5 h-4 self-center!" />

      <Button
        variant="ghost"
        size="sm"
        className="pe-1"
        onClick={() => api.shortcuts.toggleAllWindowsVisibility()}
      >
        Show / Hide
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>\</Kbd>
        </KbdGroup>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="pe-1"
        data-pressed={main.askVisible || undefined}
        onClick={() => api.ask.toggle()}
      >
        Ask
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>↵</Kbd>
        </KbdGroup>
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Settings"
        aria-expanded={main.settingsVisible}
        data-slot="settings-trigger"
        onMouseEnter={() => api.settings.show()}
        onMouseLeave={() => api.settings.hide()}
        onClick={() => api.settings.togglePinned()}
      >
        <EllipsisVertical aria-hidden />
      </Button>
      <span
        aria-hidden
        title="Drag to move"
        className="flex size-6 cursor-grab items-center justify-center text-muted-foreground"
      >
        <Move className="size-3.5" />
      </span>
    </div>
  );
});
