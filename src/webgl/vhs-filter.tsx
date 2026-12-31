import { useEffect, useRef } from "react";

const VHS_FILTER_ID = "flow-vhs";
const BEATS_PER_SECOND = 12;

/** The `filter` that gives an element the VHS look. Needs a `VhsFilter` on the page. */
export const vhsFilter = `url(#${VHS_FILTER_ID})`;

/**
 * The VHS look for text and controls above a scene, which its shader cannot reach: color bleeds
 * to the right, lines slip sideways, and the tape's grain and dull whites cover it all.
 * Render it once, then set `filter: vhsFilter` on each group, as tight around it as possible.
 */
export function VhsFilter() {
  const rows = useRef<SVGFETurbulenceElement>(null);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let beat = 0;
    const timer = setInterval(() => {
      if (calm.matches) return;
      beat++;
      rows.current?.setAttribute("seed", String(beat % 32));
    }, 1000 / BEATS_PER_SECOND);
    return () => clearInterval(timer);
  }, []);

  return (
    <svg aria-hidden="true" className="absolute size-0">
      <filter
        id={VHS_FILTER_ID}
        x="-6%"
        y="-10%"
        width="112%"
        height="120%"
        colorInterpolationFilters="sRGB"
      >
        <feTurbulence
          ref={rows}
          type="fractalNoise"
          baseFrequency="0.0001 0.19"
          numOctaves="2"
          seed="4"
        />
        <feColorMatrix
          type="matrix"
          values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1"
          result="rows"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="rows"
          scale="3"
          xChannelSelector="R"
          yChannelSelector="G"
          result="slipped"
        />
        <feGaussianBlur in="slipped" stdDeviation="0.6 0.35" result="soft" />
        <feColorMatrix
          in="slipped"
          type="matrix"
          values="1.1 0 0 0 0.12  0 0.5 0 0 0  0 0 1 0 0.1  0 0 0 0.62 0"
          result="warm"
        />
        <feOffset in="warm" dx="3.6" dy="0.6" />
        <feGaussianBlur stdDeviation="2.6 0.4" result="bleed" />
        <feColorMatrix
          in="slipped"
          type="matrix"
          values="0.4 0 0 0 0  0 0.9 0 0 0.12  0 0 1 0 0.22  0 0 0 0.38 0"
        />
        <feOffset dx="-2.2" />
        <feGaussianBlur stdDeviation="1.6 0.3" result="fringe" />
        <feMerge result="signal">
          <feMergeNode in="fringe" />
          <feMergeNode in="bleed" />
          <feMergeNode in="soft" />
        </feMerge>
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.45 0.9"
          numOctaves="1"
          seed="9"
        />
        <feColorMatrix
          type="matrix"
          values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 0 1"
          result="grain"
        />
        <feComposite
          in="signal"
          in2="grain"
          operator="arithmetic"
          k1="0.2"
          k2="0.86"
          k3="0"
          k4="0.0"
          result="grained"
        />
        <feComposite in="grained" in2="signal" operator="in" />
      </filter>
    </svg>
  );
}
