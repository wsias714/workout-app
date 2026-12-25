import React from "react";
import { C } from "../../lib/theme";
import { MUSCLE_NAMES } from "../../lib/muscles.ts";
import { LEVEL_NAMES } from "../../lib/standards.ts";
import { BACK, FRONT, SILHOUETTE } from "./figure";
import { LEVEL_COLORS } from "./ui";

const MIRROR = "matrix(-1 0 0 1 200 0)";

/** One view of the body. Color is the level; hatched means no level, own trend only; faded means tested over 12 weeks ago. */
export default function BodyFigure({ side, statuses, selected, onSelect, viewBox = "12 2 176 408", width = "100%", id }) {
  const shapes = Object.entries(side === "back" ? BACK : FRONT);
  const hatch = `hatch-${id}`;
  const half = (key, draw) => (
    <React.Fragment key={key}>
      <g>{shapes.map(draw)}</g>
      <g transform={MIRROR}>{shapes.map(draw)}</g>
    </React.Fragment>
  );
  return (
    <svg viewBox={viewBox} width={width} role="img" aria-label={`Body, ${side} view`} style={{ display: "block" }}>
      <defs>
        <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="#F4F3EF" /><rect width="1.8" height="5" fill="#A9ADB5" />
        </pattern>
      </defs>
      <g fill="#DEDCD4"><path d={SILHOUETTE} /><path d={SILHOUETTE} transform={MIRROR} /></g>
      {/* A wider invisible edge under the drawn shapes, so thin ones are easier to hit without stealing a neighbour's taps. */}
      {onSelect && half("hit", ([m, ps]) => ps.map((d) => (
        <path key={d} d={d} fill="none" stroke="transparent" strokeWidth="12" pointerEvents="stroke" onClick={() => onSelect(m)} />
      )))}
      {half("draw", ([m, ps]) => {
        const s = statuses[m];
        const level = s.scored?.level;
        return (
          <g key={m} data-muscle={m} onClick={onSelect && (() => onSelect(m))} style={onSelect && { cursor: "pointer" }} opacity={s.scored && s.stale ? 0.45 : 1}>
            <title>{`${MUSCLE_NAMES[m]}: ${s.scored ? LEVEL_NAMES[level] : "trend only"}`}</title>
            {ps.map((d) => (
              <path key={d} d={d} fill={s.scored ? LEVEL_COLORS[level] : `url(#${hatch})`} stroke={selected === m ? C.ink : "#fff"} strokeWidth={selected === m ? 2 : 1} strokeLinejoin="round" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
