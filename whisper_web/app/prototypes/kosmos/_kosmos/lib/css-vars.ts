import type * as React from "react";

/** An inline `style` of CSS custom properties only, typed so a plain property such as `height` cannot slip in. */
export function cssVars(
  vars: Record<`--${string}`, string | number | undefined>,
): React.CSSProperties {
  return vars;
}
