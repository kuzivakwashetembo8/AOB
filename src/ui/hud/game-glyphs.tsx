import { useId, type SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { size?: number };
function glyph(path: string, angle = 0) {
  return function GameGlyph({ size = 22, ...props }: Props) {
    const id = "metal" + useId().replace(/[^a-zA-Z0-9]/g, "");
    return (
      <svg viewBox="0 0 28 28" width={size} height={size} style={{width:size,height:size}} aria-hidden="true" {...props}>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#fff" />
            <stop offset=".45" stopColor="#fafafa" />
            <stop offset=".5" stopColor="#c9cdd2" />
            <stop offset="1" stopColor="#ffffff" />
          </linearGradient>
        </defs>
        <g fillRule="evenodd" strokeLinejoin="round">
          <path
            d={path}
            transform={`translate(0 2) rotate(${angle} 14 13)`}
            fill="#636972"
            stroke="#101215"
            strokeWidth="2"
          />
          <path
            d={path}
            transform={`rotate(${angle} 14 13)`}
            fill={`url(#${id})`}
            stroke="#ffffff"
            strokeWidth=".65"
          />
        </g>
      </svg>
    );
  };
}
const arrow = "M2 14 14 2l12 12h-7v9H9v-9Z";
export const ArrowUp = glyph(arrow),
  ArrowRight = glyph(arrow, 90),
  ArrowDown = glyph(arrow, 180),
  ArrowLeft = glyph(arrow, 270);
export const ArrowDownToLine = glyph("M10 2h8v8h6L14 19 4 10h6ZM4 21h20v3H4Z");
export const Car = glyph(
  "M2 13 6 5h16l4 8v9h-5v-3H7v3H2Zm5-1h14l-2-4H9Zm-2 2v3h5v-2Zm18 0-5 1v2h5Z",
);
export const Footprints = glyph(
  "M14 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0ZM5 12l4-4h6l5 5 5-2-1 4-6 2-3-3-2 3 5 3-1 5-4-1 1-3-5-2-4 4H1l6-7 4-5Z",
);
export const Rocket = glyph(
  "M8 14Q9 5 14 2q5 3 6 12l5 6-7-2H10l-7 2Zm3-4a3 3 0 1 0 6 0 3 3 0 1 0-6 0Zm0 10 3 5 3-5Z",
);
export const HandFist = glyph(
  "M3 7 7 5v7h1V4l5-1v8h1V3l5 1v7h1V5l4 2v9l-5 7H8l-5-7Zm5 6 2 4h5v4h2v-6h-6l-1-2Z",
);
export const Hand = glyph("M9 23 2 12l2-2 5 5V5l3-1v9h1V2h3v10h1V4h3v9h1V7h3v10l-5 6Z");
export const PistolIcon009 = glyph("M3 5h20l2 2v5H15l-2 5H9l-1 6H2l3-11H2Zm7 7-1 3h3l1-3Z");
export const MessageCircle = glyph("M2 4h24v15H12l-7 5v-5H2Zm4 6v3h3v-3Zm6 0v3h3v-3Zm6 0v3h3v-3Z");
export const Info = glyph("M12 2h6l-1 5h-6ZM8 9h9l-2 10h4v4H7v-4h3l1-6H8Z");
export const Pause = glyph("M5 4h7v18H5Zm11 0h7v18h-7Z");
export const Camera = glyph(
  "M2 8h6l2-4h8l2 4h6v14H2Zm6 6a6 6 0 1 0 12 0 6 6 0 1 0-12 0Zm3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z",
);
export const Eye = glyph(
  "M1 13Q14-5 27 13 14 31 1 13Zm7 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0Zm3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z",
);
export const Crosshair = glyph("M12 2h4v7h-4Zm0 15h4v7h-4ZM3 11h7v4H3Zm15 0h7v4h-7Zm-6 0h4v4h-4Z");
export const ListOrdered = glyph(
  "M3 4h4v4H3Zm7 0h15v4H10Zm-7 7h4v4H3Zm7 0h15v4H10Zm-7 7h4v4H3Zm7 0h15v4H10Z",
);
const plus = "M11 2h6v8h8v6h-8v8h-6v-8H3v-6h8Z";
export const Plus = glyph(plus),
  X = glyph(plus, 45),
  Minus = glyph("M3 10h22v6H3Z");
export const MapPinned = glyph("M14 24Q-3 4 14 2q17 2 0 22Zm-3-14a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z");
export const Zap = glyph("M12 2h10l-7 9h8L7 25l5-11H5Z");
export const Check = glyph("M2 13l4-4 6 6L22 3l4 4-14 16Z");
export const RotateCcw = glyph("M2 3l4 4a11 11 0 1 1 1 14l4-4a6 6 0 1 0-1-7l4 4H2Z");
export const RefreshCw = glyph(
  "M4 12Q7 0 20 6l4-4v11H13l3-4Q10 7 8 12Zm20 3Q21 27 8 21l-4 4V14h11l-3 4q6 2 8-3Z",
);
export const Monitor = glyph("M2 4h24v15H2Zm4 3v9h16V7Zm2 14h12v3H8Z");
export const PanelsTopLeft = glyph("M2 4h24v5H2Zm0 7h7v11H2Zm9 0h15v11H11Z");
export const Smartphone = glyph("M7 2h14v22H7Zm3 4v13h8V6Z");
export const Gamepad2 = glyph(
  "M2 21 5 6h18l3 15h-5l-4-4h-6l-4 4Zm5-10v2h2v2h2v-2h2v-2h-2V9H9v2Zm9 1v3h3v-3Zm4-3v3h2V9Z",
);
export const Volume2 = glyph("M3 9h5l7-6v20l-7-6H3Zm15-3q7 7 0 14l4 2q8-9 0-18Z");
export const Activity = glyph("M2 12h5l4-10 5 14 3-7h7v4h-5l-6 11-5-13-1 5H2Z");
