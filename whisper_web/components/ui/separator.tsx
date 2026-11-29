import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";
import type * as React from "react";
import { cn } from "@/lib/cn";

type SeparatorProps = SeparatorPrimitive.Props & {
  /** A short label in the middle of a horizontal line, such as "or". The line then splits around it. */
  children?: React.ReactNode;
};

function Separator({
  className,
  orientation = "horizontal",
  children,
  render,
  style,
  ...props
}: SeparatorProps) {
  if (children != null && orientation === "horizontal") {
    // next/og adds `tw` to React's HTML attributes. Base UI's props let it be undefined, which the
    // dashboard's exactOptionalPropertyTypes rejects on a plain div, so it is passed only when set.
    const { tw, ...divProps } = props;
    return (
      <div
        {...divProps}
        {...(tw === undefined ? {} : { tw })}
        style={typeof style === "function" ? undefined : style}
        data-slot="separator"
        data-orientation="horizontal"
        className={cn(
          "flex w-full items-center gap-3 text-caption text-muted-foreground",
          typeof className === "string" ? className : undefined,
        )}
      >
        <span aria-hidden className="flex-1 border-t border-border" />
        <span data-slot="separator-label">{children}</span>
        <span aria-hidden className="flex-1 border-t border-border" />
      </div>
    );
  }
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      render={render}
      style={style}
      className={cn(
        "shrink-0 border-border",
        "data-[orientation=horizontal]:w-full data-[orientation=horizontal]:border-t",
        "data-[orientation=vertical]:self-stretch data-[orientation=vertical]:border-s",
        className,
      )}
      {...props}
    />
  );
}

export { Separator, type SeparatorProps };
