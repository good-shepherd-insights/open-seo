import type { ReactNode } from "react";
import {
  resolveTagColor,
  tagChipClass,
  tagDotClass,
} from "@/shared/tag-colors";
import type { SavedKeywordTag } from "@/types/keywords";

export function TagDot({
  tag,
}: {
  tag: Pick<SavedKeywordTag, "id" | "color">;
}) {
  return (
    <span
      className={`size-2 shrink-0 rounded-full ${tagDotClass(resolveTagColor(tag))}`}
    />
  );
}

type Size = "xs" | "sm";

const SIZE_CLASS: Record<Size, string> = {
  xs: "min-h-5 px-1.5 py-0.5 text-[11px]",
  sm: "min-h-6 px-2 py-1 text-xs",
};

export function TagChip({
  tag,
  size = "sm",
  trailing,
  onClick,
  selected,
  title,
}: {
  tag: Pick<SavedKeywordTag, "id" | "name" | "color">;
  size?: Size;
  trailing?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  title?: string;
}) {
  const color = resolveTagColor(tag);
  const base = `inline-flex items-center gap-1.5 rounded-md font-medium ${SIZE_CLASS[size]} ${tagChipClass(color)}`;
  const interactive = onClick
    ? "cursor-pointer hover:brightness-110 transition"
    : "";
  const ring = selected ? "ring-2 ring-offset-1 ring-offset-background" : "";

  const content = (
    <>
      <span
        className={`size-1.5 shrink-0 rounded-full ${tagDotClass(color)}`}
      />
      {/* Tag names are customer data: they wrap in full and the chip grows. */}
      <span className="min-w-0 [overflow-wrap:anywhere]">{tag.name}</span>
      {trailing}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        title={title}
        className={`${base} ${interactive} ${ring}`}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }
  return (
    <span title={title} className={`${base} ${ring}`}>
      {content}
    </span>
  );
}
