import { cn } from "cn";

// Tiles grow to fill their row, so no empty cell shows; a number too wide for
// its tile wraps the tile to its own row. One a row under 20rem, else two, or
// three or four from 42rem, by the strip's own width.
export const TILE_STRIP =
  "@container flex flex-wrap gap-px overflow-hidden rounded-xl border border-border bg-border";
export const TILE =
  "grow basis-[calc(50%_-_1px)] bg-card px-5 py-4 @max-xs:basis-full";
export const tileClass = (count: number) =>
  cn(
    TILE,
    count === 3 && "@2xl:basis-[calc(33.333%_-_1px)]",
    count === 4 && "@2xl:basis-[calc(25%_-_1px)]",
  );
