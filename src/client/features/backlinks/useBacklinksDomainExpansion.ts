import { useCallback, useEffect, useMemo, useState } from "react";
import { skipToken, useQuery } from "@tanstack/react-query";
import type {
  BacklinksRow,
  BacklinksRowsPageData,
  BacklinksSearchState,
} from "./backlinksPageTypes";
import { hidesSpam } from "@/client/features/backlinks/backlinksPageUtils";
import { deriveRows } from "@/client/features/backlinks/backlinksLocalView";

export type BacklinksDomainEntry =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; rows: BacklinksRow[] };

export type BacklinksDomainExpansion = {
  expandedDomains: ReadonlySet<string>;
  /** One entry per expanded domain; keyed by the row's raw domainFrom. */
  entriesByDomain: Record<string, BacklinksDomainEntry>;
  toggleDomain: (domain: string) => void;
};

/**
 * The links of each referring domain the user expands in the one-per-domain
 * view, read from the Backlinks run already saved: expanding never buys.
 */
export function useBacklinksDomainExpansion({
  projectId,
  searchState,
}: {
  projectId: string;
  searchState: BacklinksSearchState;
}): BacklinksDomainExpansion {
  const { target, scope, includeSpam } = searchState;
  const [expanded, setExpanded] = useState<string[]>([]);

  // Collapse everything when the lookup changes.
  useEffect(() => {
    setExpanded([]);
  }, [projectId, target, scope]);

  // The saved run the Backlinks tab loads (useBacklinksPageData); never fetched here.
  const saved = useQuery<BacklinksRowsPageData>({
    queryKey: ["backlinksRows", projectId, scope, target],
    queryFn: skipToken,
  }).data;

  const entriesByDomain = useMemo(() => {
    const map: Record<string, BacklinksDomainEntry> = {};
    for (const domain of expanded)
      map[domain] = saved
        ? {
            status: "ready",
            rows: deriveRows(saved, {
              sortField: "rank",
              sortOrder: "desc",
              filters: { domainFrom: domain },
              mode: "as_is",
              hideSpam: hidesSpam(includeSpam),
            }).rows,
          }
        : { status: "loading" };
    return map;
  }, [expanded, saved, includeSpam]);

  const expandedDomains = useMemo(() => new Set(expanded), [expanded]);

  const toggleDomain = useCallback((domain: string) => {
    setExpanded((current) =>
      current.includes(domain)
        ? current.filter((entry) => entry !== domain)
        : [...current, domain],
    );
  }, []);

  return { expandedDomains, entriesByDomain, toggleDomain };
}
