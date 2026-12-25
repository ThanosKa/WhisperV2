"use client";

import type * as React from "react";
import { cn } from "@whisper/ui/lib/cn";

type AuthShellProps = {
  productName?: string | undefined;
  logo?: React.ReactNode | undefined;
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6 | undefined;
  appearance?: "card" | "plain" | undefined;
  className?: string | undefined;
  enter?: boolean | undefined;
  title: React.ReactNode;
  description: React.ReactNode;
  headingRef?: React.Ref<HTMLHeadingElement> | undefined;
  footer?: React.ReactNode | undefined;
  children?: React.ReactNode | undefined;
};

function ProductMark({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="flex size-9 items-center justify-center rounded-xl border border-transparent bg-primary text-title text-primary-foreground shadow-primary"
    >
      {Array.from(name.trim())[0]?.toUpperCase()}
    </span>
  );
}

const enterClass =
  "transition-[opacity,translate] duration-base ease-power3-out starting:opacity-0 motion-safe:starting:translate-y-1";

function AuthShell({
  productName = "",
  logo,
  headingLevel = 1,
  appearance = "card",
  className,
  enter = true,
  title,
  description,
  headingRef,
  footer,
  children,
}: AuthShellProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div
      data-slot="auth-form"
      data-appearance={appearance}
      className={cn(
        "@container/auth flex w-full flex-col items-center",
        appearance === "card" ? "gap-5" : "gap-8",
        className,
      )}
    >
      <div
        className={cn(
          "flex w-full max-w-sm flex-col",
          appearance === "card" &&
            "rounded-2xl border border-transparent bg-card p-6 shadow-card @sm/auth:p-8",
        )}
      >
        <div className={cn("flex flex-col gap-6", enter && enterClass)}>
          <div className="flex flex-col items-center gap-4 text-center">
            {logo ?? <ProductMark name={productName} />}
            <div className="flex flex-col gap-1">
              <Heading
                ref={headingRef}
                tabIndex={-1}
                className={cn(
                  "text-balance text-foreground outline-none",
                  appearance === "card" ? "text-title" : "text-heading",
                )}
              >
                {title}
              </Heading>
              <p className="text-body text-pretty text-muted-foreground">
                {description}
              </p>
            </div>
          </div>
          {children}
        </div>
      </div>
      {footer ? (
        <p
          className={cn(
            "max-w-sm text-center text-small text-muted-foreground",
            enter && enterClass,
          )}
        >
          {footer}
        </p>
      ) : null}
    </div>
  );
}

export { AuthShell, type AuthShellProps };
