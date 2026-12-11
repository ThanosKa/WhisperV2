"use client";

import * as React from "react";
import * as Recharts from "recharts";
import type {
  LegendPayload,
  TooltipContentProps,
  TooltipValueType,
} from "recharts";
import {
  type ChartEntrance,
  useEntranceAnimation,
  useRechartsEntrance,
} from "@/app/prototypes/kosmos/_kosmos/hooks/use-chart-motion";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";
import { cssVars } from "@/app/prototypes/kosmos/_kosmos/lib/css-vars";
import { duration, ease } from "@/app/prototypes/kosmos/_kosmos/lib/motion";

type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode;
    icon?: React.ComponentType;
    color?: string | undefined;
  }
>;

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null);

function useChart() {
  const context = React.useContext(ChartContext);
  if (!context)
    throw new Error("Chart parts must be used inside <ChartContainer />");
  return context;
}

const [x1, y1, x2, y2] = ease.power3Out;

const chartAnimation = {
  isAnimationActive: "auto" as const,
  animationDuration: duration.slow * 1000,
  animationEasing: `cubic-bezier(${x1},${y1},${x2},${y2})` as const,
};

function useChartAnimation({
  entrance,
  data,
}: {
  entrance?: ChartEntrance;
  data?: unknown;
}) {
  return {
    ...chartAnimation,
    isAnimationActive: useEntranceAnimation({ entrance, data }),
  };
}

const INITIAL_DIMENSION = { width: 320, height: 200 } as const;

const reducedMotionFade =
  "transition-[opacity] duration-reveal ease-power3-out motion-reduce:starting:opacity-0";

function ChartContainer({
  config,
  className,
  style,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  config: ChartConfig;
  children: React.ComponentProps<
    typeof Recharts.ResponsiveContainer
  >["children"];
}) {
  const colorVars = cssVars(
    Object.fromEntries(
      Object.entries(config).flatMap(([key, item]) =>
        item.color ? [[`--color-${key}`, item.color]] : [],
      ),
    ),
  );

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        style={{ ...colorVars, ...style }}
        className={cn(
          "flex aspect-video w-full justify-center text-caption tabular-nums",
          "[&_.recharts-cartesian-axis-tick-value]:fill-muted-foreground",
          "[&_.recharts-cartesian-grid_line]:stroke-border",
          "[&_.recharts-curve.recharts-tooltip-cursor]:stroke-border",
          "[&_.recharts-rectangle.recharts-tooltip-cursor]:fill-accent",
          "[&_.recharts-reference-line_line]:stroke-border",
          "[&_.recharts-surface]:overflow-visible [&_.recharts-surface]:rounded-lg [&_.recharts-wrapper]:rounded-lg",
          "[&_.recharts-surface]:focus-visible:outline-2 [&_.recharts-surface]:focus-visible:outline-offset-2 [&_.recharts-surface]:focus-visible:outline-ring",
          "[&_.recharts-wrapper]:focus-visible:outline-2 [&_.recharts-wrapper]:focus-visible:outline-offset-2 [&_.recharts-wrapper]:focus-visible:outline-ring",
          className,
        )}
        {...props}
      >
        <Recharts.ResponsiveContainer initialDimension={INITIAL_DIMENSION}>
          {children}
        </Recharts.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

const seriesColor = (key: string) => `var(--color-${key})`;

function SeriesSwatch({
  seriesKey,
  fallback,
  previous,
}: {
  seriesKey: string;
  fallback?: string | undefined;
  previous?: boolean;
}) {
  return (
    <span
      aria-hidden
      style={cssVars({
        "--series": `var(--color-${seriesKey}, ${fallback ?? "currentColor"})`,
      })}
      className={cn(
        "size-2 shrink-0 rounded-sm bg-(--series) forced-colors:bg-[CanvasText]",
        previous && "opacity-45",
      )}
    />
  );
}

const ChartTooltip = Recharts.Tooltip;

const defaultNumber = new Intl.NumberFormat("en-US");

function formatValue(value: TooltipValueType | undefined) {
  if (typeof value === "number") return defaultNumber.format(value);
  if (Array.isArray(value)) return value.join(" – ");
  return value;
}

type ChartTooltipContentProps = Partial<
  Pick<TooltipContentProps, "active" | "payload" | "label">
> & {
  className?: string;
  hideLabel?: boolean;
  hideIndicator?: boolean;
  labelFormatter?: (label: React.ReactNode) => React.ReactNode;
  valueFormatter?: (value: TooltipValueType, key: string) => React.ReactNode;
  previousKeys?: string[];
};

function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  hideLabel = false,
  hideIndicator = false,
  labelFormatter,
  valueFormatter,
  previousKeys = [],
}: ChartTooltipContentProps) {
  const { config } = useChart();
  if (!active || !payload?.length) return null;

  return (
    <div
      data-slot="chart-tooltip"
      className={cn(
        "grid min-w-32 gap-1.5 rounded-xl border border-transparent bg-popover px-2.5 py-1.5 text-caption text-popover-foreground tabular-nums shadow-popover",
        className,
      )}
    >
      {!hideLabel && label !== undefined && (
        <div className="font-medium">
          {labelFormatter ? labelFormatter(label) : label}
        </div>
      )}
      <ul className="grid gap-1">
        {payload.map((item) => {
          const key = String(item.dataKey ?? item.name ?? "value");
          const series = config[key];
          const Icon = series?.icon;
          const seriesName = series?.label ?? item.name;
          return (
            <li key={key} className="flex items-center gap-2">
              {Icon ? (
                <Icon />
              ) : (
                !hideIndicator && (
                  <SeriesSwatch
                    seriesKey={key}
                    fallback={item.color}
                    previous={previousKeys.includes(key)}
                  />
                )
              )}
              <span
                title={
                  typeof seriesName === "string" ||
                  typeof seriesName === "number"
                    ? String(seriesName)
                    : undefined
                }
                className="min-w-0 flex-1 truncate text-muted-foreground"
              >
                {seriesName}
              </span>
              <span className="font-medium text-foreground">
                {item.value === undefined
                  ? null
                  : valueFormatter
                    ? valueFormatter(item.value, key)
                    : formatValue(item.value)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const ChartLegend = Recharts.Legend;

function ChartLegendContent({
  payload,
  className,
  verticalAlign = "bottom",
  previousKeys = [],
}: {
  payload?: readonly LegendPayload[];
  className?: string;
  verticalAlign?: "top" | "middle" | "bottom";
  previousKeys?: string[];
}) {
  const { config } = useChart();
  if (!payload?.length) return null;
  const order = Object.keys(config);
  const rank = (item: LegendPayload) => {
    const index = order.indexOf(String(item.dataKey));
    return index === -1 ? order.length : index;
  };
  const items = [...payload].sort((a, b) => rank(a) - rank(b));

  return (
    <ul
      data-slot="chart-legend"
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-caption text-muted-foreground",
        verticalAlign === "top" ? "pb-3" : "pt-3",
        className,
      )}
    >
      {items.map((item) => {
        const key = String(item.dataKey ?? item.value ?? "value");
        const series = config[key];
        const Icon = series?.icon;
        return (
          <li key={key} className="flex items-center gap-1.5">
            {Icon ? (
              <Icon />
            ) : (
              <SeriesSwatch
                seriesKey={key}
                fallback={item.color}
                previous={previousKeys.includes(key)}
              />
            )}
            {series?.label ?? item.value}
          </li>
        );
      })}
    </ul>
  );
}

type Datum = Record<string, string | number | null | undefined>;

type SparklineProps = Omit<
  React.ComponentProps<"div">,
  "children" | "color"
> & {
  data: readonly Datum[];
  dataKey?: string;
  variant?: "line" | "bar";
  color?: string;
  fill?: boolean;
  entrance?: ChartEntrance;
  "aria-label": string;
};

function Sparkline({
  data,
  dataKey = "value",
  variant = "line",
  color = "var(--chart-1)",
  fill = true,
  entrance,
  className,
  ...props
}: SparklineProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const entranceState = useRechartsEntrance({ ref, entrance, data });
  if (variant === "bar") {
    return (
      <SparklineBars
        ref={ref}
        data={data}
        dataKey={dataKey}
        color={color}
        entranceState={entranceState}
        className={className}
        {...props}
      />
    );
  }
  const { revealed, isAnimationActive, remountKey } = entranceState;
  return (
    <div
      ref={ref}
      data-slot="sparkline"
      role="img"
      className={cn("aspect-auto h-8 w-24", className)}
      {...props}
    >
      {revealed ? (
        <ChartContainer
          key={remountKey}
          config={{ [dataKey]: { color } }}
          className={cn("size-full", reducedMotionFade)}
        >
          <Recharts.AreaChart
            data={data}
            margin={{ top: 2, right: 2, bottom: 2, left: 2 }}
            accessibilityLayer={false}
          >
            <Recharts.YAxis hide domain={["dataMin", "dataMax"]} />
            <Recharts.Area
              dataKey={dataKey}
              type="linear"
              stroke={seriesColor(dataKey)}
              strokeWidth={1.5}
              strokeLinejoin="round"
              fill={seriesColor(dataKey)}
              fillOpacity={fill ? 0.05 : 0}
              dot={false}
              activeDot={false}
              baseValue="dataMin"
              {...chartAnimation}
              isAnimationActive={isAnimationActive}
            />
          </Recharts.AreaChart>
        </ChartContainer>
      ) : null}
    </div>
  );
}

const BAR_SLOT = 6;

function SparklineBars({
  ref,
  data,
  dataKey,
  color,
  entranceState: { revealed, isAnimationActive, remountKey },
  className,
  ...props
}: Omit<SparklineProps, "variant" | "fill" | "entrance"> & {
  dataKey: string;
  entranceState: ReturnType<typeof useRechartsEntrance>;
}) {
  const bars = data.map((datum) => {
    const value = Number(datum[dataKey]);
    return { [dataKey]: Number.isFinite(value) ? Math.max(value, 0) : 0 };
  });
  return (
    <div
      ref={ref}
      data-slot="sparkline"
      role="img"
      className={cn(
        "flex h-9 w-fit max-w-full justify-end overflow-hidden",
        className,
      )}
      {...props}
    >
      {revealed ? (
        <ChartContainer
          key={remountKey}
          config={{ [dataKey]: { color } }}
          style={cssVars({
            "--sparkline-width": `${bars.length * BAR_SLOT}px`,
          })}
          className={cn(
            "aspect-auto h-full w-(--sparkline-width) shrink-0",
            reducedMotionFade,
          )}
        >
          <Recharts.BarChart
            data={bars}
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            barCategoryGap={0}
            accessibilityLayer={false}
          >
            <Recharts.YAxis hide domain={[0, "dataMax"]} />
            <Recharts.Bar
              dataKey={dataKey}
              barSize={BAR_SLOT - 2}
              radius={2}
              minPointSize={4}
              shape={(bar: Recharts.BarShapeProps) => {
                const latest = bar.index === bars.length - 1;
                return (
                  <Recharts.Rectangle
                    {...bar}
                    fill={seriesColor(dataKey)}
                    fillOpacity={latest ? 1 : 0.25}
                    className={
                      latest
                        ? "forced-colors:fill-[CanvasText]"
                        : "forced-colors:fill-[GrayText]"
                    }
                  />
                );
              }}
              {...chartAnimation}
              isAnimationActive={isAnimationActive}
            />
          </Recharts.BarChart>
        </ChartContainer>
      ) : null}
    </div>
  );
}

const paddedDomain = ([min, max]: readonly [number, number]): [
  number,
  number,
] => {
  const pad = (max - min) * 0.1 || 1;
  return [min - pad, max + pad];
};

function EndTick({
  x,
  y,
  payload,
  first,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
  first: string;
}) {
  return (
    <text
      x={x}
      y={y}
      dy={14}
      textAnchor={payload?.value === first ? "start" : "end"}
      className="fill-muted-foreground"
    >
      {payload?.value}
    </text>
  );
}

function GrowthChart({
  data,
  config,
  xKey,
  xLabel = xKey,
  title,
  valueFormatter,
  xFormatter,
  previousKeys = [],
  grid = false,
  legend,
  defaultIndex,
  entrance,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children" | "title"> & {
  data: readonly Datum[];
  config: ChartConfig;
  xKey: string;
  xLabel?: string;
  title: string;
  valueFormatter?: (value: number) => string;
  xFormatter?: (value: string) => string;
  previousKeys?: string[];
  grid?: boolean;
  legend?: boolean;
  defaultIndex?: number;
  entrance?: ChartEntrance;
}) {
  const figure = React.useRef<HTMLElement>(null);
  const { revealed, isAnimationActive, remountKey } = useRechartsEntrance({
    ref: figure,
    entrance,
    data,
  });
  const keys = Object.keys(config);
  const formatX = (value: unknown) =>
    xFormatter ? xFormatter(String(value)) : String(value);
  const formatY = (value: number) =>
    valueFormatter ? valueFormatter(value) : defaultNumber.format(value);
  const first = data.length > 0 ? String(data[0]?.[xKey]) : "";
  const last = data.length > 0 ? String(data[data.length - 1]?.[xKey]) : "";
  const filledKey = keys.find((key) => !previousKeys.includes(key));
  const ends = first === last ? [first] : [first, last];

  return (
    <figure
      ref={figure}
      data-slot="growth-chart"
      className={cn("m-0 flex w-full flex-col", className)}
    >
      {revealed ? (
        <ChartContainer
          key={remountKey}
          config={config}
          className={cn(
            "aspect-auto h-60 [&_.recharts-cartesian-grid_line]:stroke-foreground/15",
            reducedMotionFade,
          )}
          {...props}
        >
          <Recharts.AreaChart
            title={title}
            data={data}
            margin={{ top: 8, right: 4, bottom: 0, left: 4 }}
          >
            {grid ? (
              <Recharts.CartesianGrid
                horizontal={false}
                strokeDasharray="1 5"
                strokeLinecap="round"
              />
            ) : null}
            <Recharts.XAxis
              dataKey={xKey}
              ticks={ends}
              interval={0}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tickFormatter={formatX}
              tick={<EndTick first={first} />}
            />
            <Recharts.YAxis hide domain={paddedDomain} />
            <ChartTooltip
              cursor={{ strokeWidth: 1 }}
              {...(defaultIndex !== undefined && { defaultIndex })}
              isAnimationActive={false}
              content={
                <ChartTooltipContent
                  labelFormatter={(label) => formatX(label)}
                  valueFormatter={(value) =>
                    typeof value === "number" ? formatY(value) : String(value)
                  }
                  previousKeys={previousKeys}
                />
              }
            />
            {(legend ?? keys.length > 1) && (
              <ChartLegend
                // oxlint-disable-next-line typescript/no-deprecated -- recharts 3.10 `position` sizes and places the legend differently (max-content width, translate), so the switch needs a visual check of every chart
                verticalAlign="top"
                content={
                  <ChartLegendContent
                    verticalAlign="top"
                    previousKeys={previousKeys}
                  />
                }
              />
            )}
            {[
              ...keys.filter((key) => previousKeys.includes(key)),
              ...keys.filter((key) => !previousKeys.includes(key)),
            ].map((key) => {
              const isPrevious = previousKeys.includes(key);
              const label = config[key]?.label;
              return (
                <Recharts.Area
                  key={key}
                  dataKey={key}
                  name={typeof label === "string" ? label : key}
                  type="linear"
                  stroke={seriesColor(key)}
                  strokeOpacity={isPrevious ? 0.45 : 1}
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                  fill={seriesColor(key)}
                  fillOpacity={key === filledKey ? 0.05 : 0}
                  dot={false}
                  activeDot={
                    isPrevious
                      ? false
                      : { r: 3, strokeWidth: 1.5, stroke: "var(--card)" }
                  }
                  {...chartAnimation}
                  isAnimationActive={isAnimationActive}
                />
              );
            })}
          </Recharts.AreaChart>
        </ChartContainer>
      ) : null}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">{xLabel}</th>
              {keys.map((key) => (
                <th key={key} scope="col">
                  {config[key]?.label ?? key}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((datum, index) => (
              <tr key={index}>
                <th scope="row">{formatX(datum[xKey])}</th>
                {keys.map((key) => (
                  <td key={key}>
                    {typeof datum[key] === "number"
                      ? formatY(datum[key])
                      : datum[key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export {
  ChartContainer,
  chartAnimation,
  useChartAnimation,
  type ChartConfig,
  type ChartEntrance,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  Sparkline,
  GrowthChart,
  useChart,
};
