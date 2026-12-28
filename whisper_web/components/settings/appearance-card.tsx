"use client";

import { useId } from "react";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@whisper/ui/components/card";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@whisper/ui/components/segmented-control";
import {
  chooseTheme,
  isThemeChoice,
  THEME_CHOICES,
  useThemeChoice,
  type ThemeChoice,
} from "@/lib/theme";

const LOOK: Record<ThemeChoice, { label: string; Icon: LucideIcon }> = {
  system: { label: "System", Icon: Monitor },
  light: { label: "Light", Icon: Sun },
  dark: { label: "Dark", Icon: Moon },
};

export function AppearanceCard() {
  const choice = useThemeChoice();
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
          <h2 id={titleId} className="text-body font-medium text-foreground">
            Appearance
          </h2>
          <p id={descriptionId} className="text-small text-muted-foreground">
            How these pages look. The Whisper windows over your screen stay
            dark.
          </p>
        </div>
        <SegmentedControl
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          value={choice}
          onValueChange={(next) => {
            if (isThemeChoice(next)) chooseTheme(next);
          }}
        >
          {THEME_CHOICES.map((value) => {
            const { label, Icon } = LOOK[value];
            return (
              <SegmentedControlItem key={value} value={value}>
                <Icon aria-hidden />
                {label}
              </SegmentedControlItem>
            );
          })}
        </SegmentedControl>
      </CardContent>
    </Card>
  );
}
