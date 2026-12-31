import type * as React from "react";

import { cn } from "../../utils/cn";
import { cssVars } from "../../utils/css-vars";

const cssUrl = (address: string) => `url(${JSON.stringify(address)})`;

type SceneProps = React.ComponentProps<"div"> & {
  /** Address of the picture, landscape, dark and calm where the content sits. */
  image: string;
  /** The same scene redrawn for a phone held upright. */
  portraitImage?: string;
  /** The part of the picture that stays in view, as a CSS `background-position`. */
  position?: string;
  portraitPosition?: string;
};

/**
 * A screen with one thing to do, set in a picture: write a post, sign in, join a room.
 * The picture is an inset panel shaped like an old monitor's screen, edge to edge on a phone,
 * and scrolls its own content. It fills the window alone, or the space beside
 * `<Sidebar variant="plain">`, where its corners ease to plain round ones. Put one
 * `flow-glass` object in it; anything people scan or read belongs on a plain page.
 */
function Scene({
  image,
  portraitImage,
  position,
  portraitPosition,
  className,
  style,
  ...props
}: SceneProps) {
  return (
    <div
      data-slot="scene"
      className={cn("flow-scene", className)}
      style={cssVars({
        "--flow-scene-image": cssUrl(image),
        "--flow-scene-portrait-image": portraitImage && cssUrl(portraitImage),
        "--flow-scene-position": position,
        "--flow-scene-portrait-position": portraitPosition,
        ...style,
      })}
      {...props}
    />
  );
}

/**
 * The row along the top edge: the sidebar's opener, the brand, then the profile or Sign in.
 * It stands in for a closed `Sidebar` and leaves while that is open. Beside the sidebar's flat
 * pages, use the same row so nothing moves between them.
 */
function SceneBar({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="scene-bar"
      className={cn("flow-scene-bar", className)}
      {...props}
    />
  );
}

/** Centres one column of at most 44rem, a little above the middle. */
function SceneContent({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<"div"> & {
  /** Classes for the box that places the column: its room at the edges. */
  containerClassName?: string;
}) {
  return (
    <div className={cn("flow-scene-content", containerClassName)}>
      <div data-slot="scene-content" className={className} {...props} />
    </div>
  );
}

/** The question the screen asks, in white on the picture. */
function SceneTitle({ className, ...props }: React.ComponentProps<"h1">) {
  return (
    <h1
      data-slot="scene-title"
      className={cn(
        "mb-6 text-balance text-center text-2xl leading-tight text-white md:mb-7 md:text-3xl",
        className,
      )}
      {...props}
    />
  );
}

export type { SceneProps };
export { Scene, SceneBar, SceneContent, SceneTitle };
