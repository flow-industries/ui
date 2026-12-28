import type * as React from "react";

import { cn } from "../../utils/cn";

/**
 * Text that changes in place, in a box as wide as its longest option, so nothing beside it
 * moves. For a trigger that shows its current value, a button that turns into "Saving",
 * or any other label with a known set of texts.
 */
function StableText({
  options,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & {
  /** Every text it can show. */
  options: readonly string[];
}) {
  return (
    <span
      data-slot="stable-text"
      className={cn(
        "inline-grid text-start whitespace-nowrap *:col-start-1",
        className,
      )}
      {...props}
    >
      <span className="row-start-1">{children}</span>
      {options.map((option) => (
        <span
          key={option}
          aria-hidden="true"
          data-text={option}
          className="invisible row-start-1 before:content-[attr(data-text)]"
        />
      ))}
    </span>
  );
}

export { StableText };
