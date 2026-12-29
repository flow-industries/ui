"use client";

import { Search } from "lucide-react";
import type * as React from "react";

import { cn } from "../../utils/cn";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./select";
import { StableText } from "./stable-text";

/** A control on the page toolbar. Pass it to a trigger that brings its own element, like `SelectTrigger`. */
const pageToolbarItemClassName =
  "relative inline-flex h-9 w-auto min-w-9 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border-[length:var(--border-width-focus)] border-transparent bg-transparent px-2 text-sm font-medium text-foreground outline-none transition-[color,background-color,border-color] hover:bg-foreground/6 focus-visible:border-focus disabled:pointer-events-none disabled:opacity-50 aria-expanded:bg-foreground/8 aria-pressed:bg-foreground/8 pointer-coarse:h-11 pointer-coarse:min-w-11 [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5";

/**
 * The page's own controls on one piece of glass: search, range, filters, or the way back
 * from an opened item. From 1024px it floats in the middle of the top row, between the brand
 * and the profile; below that it is a full-width bar where it is rendered, so put it first
 * in the page. Render it from the page, not the shell, and not inside an ancestor with a
 * transform, filter or containment: the floating bar would be placed on that box.
 *
 * Its size must not depend on what its controls are set to: use `PageToolbarSelect` for a
 * current value, `PageToolbarCount` for a number, and disable a control rather than hide it.
 */
function PageToolbar({
  label,
  className,
  containerClassName,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "role" | "aria-label"> & {
  /** What the controls act on, for assistive technology: "Find requests". */
  label: string;
  /** Classes for the box that places the glass: margins of the in-flow bar. */
  containerClassName?: string;
}) {
  return (
    <div className={cn("flow-page-toolbar", containerClassName)}>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields, and these are the page's controls */}
      <div
        role="group"
        data-slot="page-toolbar"
        aria-label={label}
        className={cn(
          "flex min-w-0 flex-wrap items-center gap-0.5 rounded-xl flow-glass p-1 lg:flex-nowrap",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </div>
  );
}

function PageToolbarButton({
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button">) {
  return (
    <button
      data-slot="page-toolbar-button"
      type={type}
      className={cn(pageToolbarItemClassName, className)}
      {...props}
    />
  );
}

/**
 * A choice that shows its current value just as the menu does, icon included, and lines up
 * with it. It is as wide as its longest option whatever is chosen.
 */
function PageToolbarSelect<Value extends string>({
  label,
  options,
  value,
  onValueChange,
  className,
}: {
  /** What is being chosen, for assistive technology: "Time range". */
  label: string;
  options: readonly {
    value: Value;
    label: string;
    icon?: React.ReactNode;
  }[];
  value: Value;
  onValueChange: (value: Value) => void;
  className?: string;
}) {
  const current = options.find((option) => option.value === value);
  const hasIcons = options.some((option) => option.icon);
  const icon = (option?: { icon?: React.ReactNode }) =>
    hasIcons && (
      <span
        data-slot="page-toolbar-select-icon"
        aria-hidden="true"
        className="grid size-4 shrink-0 place-items-center self-center text-muted-foreground [&_svg]:size-4"
      >
        {option?.icon}
      </span>
    );

  return (
    <Select<Value>
      value={value}
      onValueChange={(next) => next !== null && onValueChange(next)}
    >
      <SelectTrigger
        aria-label={label}
        className={cn(pageToolbarItemClassName, className)}
      >
        {icon(current)}
        <StableText options={options.map((option) => option.label)}>
          {current?.label}
        </StableText>
      </SelectTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        align="start"
        sideOffset={8}
        className="w-max min-w-(--anchor-width)"
      >
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {icon(option)}
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** How many are set, on the corner of an icon control, where it takes no room. Zero shows nothing. */
function PageToolbarCount({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span
      data-slot="page-toolbar-count"
      className="absolute -top-0.5 -right-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-foreground px-0.5 text-[0.625rem] leading-none font-medium tabular-nums text-background"
    >
      <span aria-hidden="true">{count > 9 ? "9+" : count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** The search field. It takes the room the other controls leave; wrap it in a `form` to submit on Enter. */
function PageToolbarSearch({
  className,
  containerClassName,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "aria-label"> & {
  "aria-label": string;
  containerClassName?: string;
}) {
  return (
    <label
      data-slot="page-toolbar-search"
      className={cn(
        "flex h-9 min-w-32 flex-1 cursor-text items-center gap-2 rounded-lg border-[length:var(--border-width-focus)] border-transparent px-2 transition-[border-color] focus-within:border-focus pointer-coarse:h-11 lg:w-48 lg:min-w-16",
        containerClassName,
      )}
    >
      <Search aria-hidden="true" className="size-4 shrink-0" />
      <input
        type="search"
        className={cn(
          "w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm",
          className,
        )}
        {...props}
      />
    </label>
  );
}

export {
  PageToolbar,
  PageToolbarButton,
  PageToolbarCount,
  PageToolbarSearch,
  PageToolbarSelect,
  pageToolbarItemClassName,
};
