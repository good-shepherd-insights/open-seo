import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import type { SearchEngine } from "@/types/schemas/search-performance";

const ENGINES: Array<{ value: SearchEngine; icon: null; label: string }> = [
  { value: "google", icon: null, label: "Google" },
  { value: "bing", icon: null, label: "Bing" },
  { value: "both", icon: null, label: "Both" },
];

/** Picks which search engine Search Performance shows. */
export function SearchEngineSwitch({
  value,
  onChange,
}: {
  value: SearchEngine;
  onChange: (engine: SearchEngine) => void;
}) {
  return (
    <SegmentedToggle
      aria-label="Search engine"
      items={ENGINES}
      value={value}
      onChange={onChange}
      showLabels
    />
  );
}
