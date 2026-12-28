import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { type RefObject, useEffect, useRef } from "react";

import { type InkUnderlineOptions, inkUnderline } from "../../ink-underline";

/** Draws the underlines inside `root` with an ink-aware pen while it is mounted. */
function useInkUnderline(
  root: RefObject<HTMLElement | null>,
  { of, room, rewrite }: InkUnderlineOptions = {},
) {
  useEffect(() => {
    if (!root.current) return;
    return inkUnderline(root.current, { of, room, rewrite });
  }, [root, of, room, rewrite]);
}

/**
 * Prose whose links are underlined by a round pen that leaves the same room
 * around every letter. Colour, style, thickness and offset stay CSS.
 */
function InkUnderline({
  of,
  room,
  rewrite,
  render,
  ...props
}: useRender.ComponentProps<"div"> & InkUnderlineOptions) {
  const root = useRef<HTMLDivElement>(null);
  useInkUnderline(root, { of, room, rewrite });
  return useRender({
    defaultTagName: "div",
    ref: root,
    props: mergeProps<"div">({}, props),
    render,
    state: { slot: "ink-underline" },
  });
}

export { InkUnderline, type InkUnderlineOptions, useInkUnderline };
