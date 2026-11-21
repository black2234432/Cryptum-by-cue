import { useId } from "react";

type ChessPieceType = "k" | "q" | "r" | "b" | "n" | "p";
type PieceColor = "w" | "b";

export function ChessPiece({
  type,
  color,
  variant = "board",
}: {
  type: ChessPieceType;
  color: PieceColor;
  variant?: "board" | "promotion";
}) {
  const gradientId = `piece-glass-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const light = color === "w";
  const edge = light ? "#326e83" : "#c4f5ff";
  const facet = light ? "#ffffff" : "#a5f3ff";
  const gradient = light
    ? ["#ffffff", "#bdebf4", "#e8fbff"]
    : ["#55c6d7", "#16749a", "#103f61"];
  const shapeProps = {
    fill: `url(#${gradientId})`,
    stroke: edge,
    strokeWidth: 1.8,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };

  return (
    <span
      className={`chess-piece ${light ? "piece-white" : "piece-black"} ${variant === "promotion" ? "chess-piece-promotion" : ""}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" focusable="false" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={gradient[0]} />
            <stop offset="0.48" stopColor={gradient[1]} />
            <stop offset="1" stopColor={gradient[2]} />
          </linearGradient>
        </defs>
        <g {...shapeProps}>
          {type === "p" && <>
            <path d="M16 54 19 51 24 49 27 43 25 39 27 34Q23 30 24 26 25 22 28 21 26 18 26 15a6 6 0 0 1 12 0q0 3-2 6 4 1 5 5 1 4-3 8l3 8 5 7 5 2 2 3-2 4H18Z" />
            <path d="M29 24q3 2 6 0" fill="none" stroke={facet} strokeWidth="1.1" opacity=".9" />
            <path d="M29 39 26 48m9-9 4 9" fill="none" stroke={facet} strokeWidth="1.1" opacity=".72" />
          </>}
          {type === "r" && <>
            <path d="M16 54 19 51 23 49 25 44 23 41V26l-3-3V10h7v6h5v-6h7v6h5v-6h7v13l-3 3v15l-2 3 3 5 4 2 2 3-2 4H18Z" />
            <path d="M23 27h18M26 29v10m12-10v10M25 42h14" fill="none" stroke={facet} strokeWidth="1.1" opacity=".78" />
          </>}
          {type === "n" && <>
            <path d="M16 54 19 51 24 49 26 44 23 39Q20 35 20 31 20 26 24 22l5-5 1-5q7 1 10 5l6 2q5 2 5 7l-1 7q-1 5-6 8l1 5 5 3 4 2 2 3-2 4H18Z" />
            <path d="m27 22 5-2 5 3-2 5-7-1z" fill="none" stroke={facet} strokeWidth="1.1" opacity=".82" />
            <circle cx="38" cy="22" r="1.35" fill={light ? "#275c72" : "#e8feff"} stroke="none" />
            <path d="M26 32q4 5 10 5m-8 6 11 1" fill="none" stroke={facet} strokeWidth="1.1" opacity=".76" />
          </>}
          {type === "b" && <>
            <path d="M16 54 19 51 24 49 27 43 28 38Q22 34 22 28 22 21 28 17l4-9 4 9q7 5 6 12-1 6-6 9l2 10 6 1 5 3 3 3-2 4H18Z" />
            <path d="m35 13-6 11" fill="none" stroke={facet} strokeWidth="2" opacity=".95" />
            <path d="M27 30q5 3 10 0m-8 13 7 5" fill="none" stroke={facet} strokeWidth="1.1" opacity=".76" />
          </>}
          {type === "q" && <>
            <path d="M16 54 19 51 24 49 25 44 22 40l2-12 5 5 3-18 4 18 6-6 4 13-3 4 1 5 5 2 4 3-2 4H18Z" />
            <circle cx="24" cy="25" r="2.5" />
            <circle cx="32" cy="12" r="2.6" />
            <circle cx="43" cy="25" r="2.5" />
            <path d="M27 39h11m-13 5h15m-17 5h18" fill="none" stroke={facet} strokeWidth="1.1" opacity=".82" />
          </>}
          {type === "k" && <>
            <path d="M16 54 19 51 24 49 26 44 23 40 25 31 29 27v-5h-6v-6h6v-7h6v7h6v6h-6v5l4 4 2 9-3 5 5 2 4 2 3 3-2 4H18Z" />
            <path d="M25 36h14m-12 7h10m-14 6h17" fill="none" stroke={facet} strokeWidth="1.1" opacity=".82" />
            <path d="M32 10v12m-3-9h6" fill="none" stroke={facet} strokeWidth="1.05" opacity=".9" />
          </>}
        </g>
        <path d="M20 53q12 3 24 0" fill="none" stroke={facet} strokeWidth="1.2" strokeLinecap="round" opacity=".92" />
        <path d="M21 56h22" fill="none" stroke={edge} strokeWidth="1" strokeLinecap="round" opacity=".65" />
      </svg>
    </span>
  );
}
