import { Switch } from "@whisper/ui/components/switch";
import { useId, type ReactNode } from "react";

const ROW = "flex min-h-9 items-center gap-4 py-1.5";
const TITLE = "flex items-center gap-1.5 text-body font-medium";

export function SettingRow({
  title,
  children,
}: {
  title: string;
  children: (row: { titleId: string }) => ReactNode;
}) {
  const titleId = useId();
  return (
    <div className={ROW}>
      <span id={titleId} className={`min-w-0 flex-1 ${TITLE}`}>
        {title}
      </span>
      {children({ titleId })}
    </div>
  );
}

export function SwitchRow({
  icon,
  title,
  hint,
  checked,
  onToggle,
}: {
  icon?: ReactNode;
  title: string;
  hint: string;
  checked: boolean | null;
  onToggle: () => void;
}) {
  const switchId = useId();
  const hintId = useId();
  return (
    <label htmlFor={switchId} className={ROW}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={TITLE}>
          {icon}
          {title}
        </span>
        <span id={hintId} className="text-caption text-muted-foreground">
          {hint}
        </span>
      </span>
      <Switch
        id={switchId}
        aria-label={title}
        aria-describedby={hintId}
        checked={checked === true}
        disabled={checked === null}
        onCheckedChange={onToggle}
      />
    </label>
  );
}
