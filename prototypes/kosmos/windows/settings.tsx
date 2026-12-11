import { ArrowLeft, ArrowRight, EyeOff } from "lucide-react";
import { listenModels } from "@proto/fake/content";
import { useMain } from "@proto/fake/main";
import { Button } from "@proto/ui/button";
import { Kbd, KbdGroup } from "@proto/ui/kbd";
import { ScrollArea } from "@proto/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@proto/ui/select";
import { Separator } from "@proto/ui/separator";
import { Switch } from "@proto/ui/switch";

const credits = { left: 1240, total: 2000 };

export function SettingsWindow() {
  const main = useMain();
  const api = window.api;
  const act = (label: string) => () => api.settings.action(label);

  return (
    <ScrollArea className="max-h-[400px]" viewportClassName="px-3 py-3">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5 px-0.5">
          <span className="text-small font-semibold">Whisper</span>
          <span className="truncate text-caption text-muted-foreground">alex@ledgerline.example</span>
        </div>

        <div data-slot="credits" className="flex flex-col gap-2 rounded-lg bg-muted/60 p-2.5 shadow-inset">
          <div className="flex items-baseline justify-between">
            <span className="text-caption font-medium text-muted-foreground">Credits</span>
            <span className="text-small font-medium tabular-nums">
              {credits.left.toLocaleString("en-US")} left
            </span>
          </div>
          <div
            role="meter"
            aria-label="Credits left"
            aria-valuenow={credits.left}
            aria-valuemin={0}
            aria-valuemax={credits.total}
            className="h-1.5 overflow-hidden rounded-full bg-muted shadow-inset"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(credits.left / credits.total) * 100}%` }}
            />
          </div>
          <span className="text-caption text-muted-foreground">About 9 hours of listening</span>
          <Button variant="primary" size="sm" className="w-full" onClick={act("Opening Buy Credits")}>
            Buy Credits
          </Button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="px-0.5 text-caption font-medium text-muted-foreground">Listen model</span>
          <Select
            items={listenModels}
            value={main.listenModel}
            onValueChange={(value) => value && api.settings.setListenModel(value)}
          >
            <SelectTrigger className="h-7.5 w-full text-small">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {listenModels.map((model) => (
                <SelectItem key={model.value} value={model.value}>
                  {model.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="flex items-center gap-2 px-0.5">
          <EyeOff aria-hidden className="size-3.5 text-muted-foreground" />
          <span className="flex-1 text-small font-medium">Stealth Mode</span>
          <Switch checked={main.stealth} onCheckedChange={() => api.settings.toggleContentProtection()} />
        </label>

        <Separator />

        <dl className="flex flex-col gap-2 px-0.5 text-small">
          {[
            ["Show / Hide", "\\"],
            ["Ask Anything", "↵"],
            ["Scroll answer", "↑↓"],
          ].map(([label, key]) => (
            <div key={label} className="flex items-center justify-between">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>
                <KbdGroup>
                  <Kbd>⌘</Kbd>
                  <Kbd>{key}</Kbd>
                </KbdGroup>
              </dd>
            </div>
          ))}
        </dl>

        <Separator />

        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="secondary" size="sm" className="col-span-2" onClick={act("Opening Personalize")}>
            Personalize / Meeting Notes
          </Button>
          <Button variant="secondary" size="sm" onClick={act("Moved left")}>
            <ArrowLeft aria-hidden />
            Move
          </Button>
          <Button variant="secondary" size="sm" onClick={act("Moved right")}>
            Move
            <ArrowRight aria-hidden />
          </Button>
          <Button variant="secondary" size="sm" onClick={act("Signed out")}>
            Logout
          </Button>
          <Button variant="destructive" size="sm" onClick={act("Quitting Whisper")}>
            Quit
          </Button>
          <Button variant="ghost" size="sm" className="col-span-2" onClick={act("Opening onboarding")}>
            View Onboarding
          </Button>
          <Button variant="ghost" size="sm" className="col-span-2" onClick={act("Opening Whisper Storage")}>
            Open Whisper Storage
          </Button>
        </div>

        <p className="text-center text-caption text-muted-foreground tabular-nums">Version 2.4.1</p>
      </div>
    </ScrollArea>
  );
}
