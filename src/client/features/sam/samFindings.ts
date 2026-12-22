/**
 * SAM's one finding per card: a fixed rule over the data the card already
 * loaded from saved results. Pure and free: no fetch, no SAM, no model call.
 * Each rule returns a finding, a quiet line when nothing stands out, or null
 * when the data is too thin to say anything honest.
 */
import { firstBy } from "remeda";
import { formatNumber } from "@/client/features/keywords/utils";
import { DEFAULT_BACKLINKS_SPAM_THRESHOLD } from "@/types/schemas/backlinks";

/** Text, or a number phrase shown in semibold. */
type FindingPart = string | { strong: string };

export type SamFindingResult =
  | {
      kind: "finding";
      parts: FindingPart[];
      /** Label of the "Show them" link, when the card can show the rows. */
      show?: string;
      /** Where the rows the finding counts sit in the rows it was given. */
      matched?: number[];
      /** Questions offered under "Ask about this", about this finding. */
      questions: string[];
    }
  | { kind: "quiet"; text: string };

const SAM_FINDING_RULES = {
  // Google's page 2 and 3: close enough that better content can move them up.
  strikingMin: 11,
  strikingMax: 30,
  // One keyword is chance; two or more on one band or one page is a pattern.
  minPattern: 2,
  // Three keywords on one page is the board's "one page, lifts all three" case.
  minSharedUrl: 3,
  // The app's "easy" keyword difficulty band (ScoreBadge's green pill).
  easyDifficulty: 35,
  // Search Console's striking distance band, as the server builds it (5 to 20):
  // three queries there is a pattern worth a look, fewer is noise.
  minGscStriking: 3,
  // The server sends at most this many (searchPerformanceReport's row limit).
  gscStrikingLimit: 100,
  // Rank tracking's page 2 bucket on the dashboard (11 to 20).
  pageTwoMin: 11,
  pageTwoMax: 20,
  // Rank tracking's page 1: a position at or under this is in the top 10.
  topTenMax: 10,
} as const;

export const strong = (text: string) => ({ strong: text });
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;
export const sum = (values: (number | null)[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

/** The finding as one plain sentence, for the action plan. */
export function findingText(result: SamFindingResult) {
  return result.kind === "quiet"
    ? result.text
    : result.parts
        .map((part) => (typeof part === "string" ? part : part.strong))
        .join("");
}

type KeywordRow = {
  keyword: string;
  position: number | null;
  searchVolume: number | null;
  /** The ranking page, when the data has it (the Domain overview page). */
  url?: string | null;
};

/**
 * A site's top keywords, ordered by traffic: the ones on page 2 or 3, else
 * several that lead to one page, else where the top keywords rank.
 */
function topKeywords(rows: KeywordRow[]): SamFindingResult | null {
  const ranked = rows.filter((row) => row.position != null);
  if (ranked.length === 0) return null;
  const where = (keep: (row: KeywordRow) => boolean) =>
    rows.flatMap((row, index) => (keep(row) ? [index] : []));
  const top =
    rows.length === 1
      ? "top keyword"
      : `top ${formatNumber(rows.length)} keywords`;
  const striking = ranked.filter(
    (row) =>
      row.position! >= SAM_FINDING_RULES.strikingMin &&
      row.position! <= SAM_FINDING_RULES.strikingMax,
  );
  if (striking.length >= SAM_FINDING_RULES.minPattern) {
    const count = formatNumber(striking.length);
    return {
      kind: "finding",
      parts: [
        strong(`${count} of the ${top}`),
        " sit on page 2 or 3 of Google. Together they get ",
        strong(
          `${formatNumber(sum(striking.map((row) => row.searchVolume)))} searches a month`,
        ),
        ".",
      ],
      show: "Show them",
      matched: where((row) => striking.includes(row)),
      questions: [
        `Which of these ${count} should I start with?`,
        "Why are they stuck on page 2 or 3?",
        "What would move them onto page 1?",
      ],
    };
  }
  const byUrl = new Map<string, number>();
  for (const row of rows)
    if (row.url) byUrl.set(row.url, (byUrl.get(row.url) ?? 0) + 1);
  const [url, shared] =
    firstBy([...byUrl], [([, count]) => count, "desc"]) ?? [];
  if (url && shared && shared >= SAM_FINDING_RULES.minSharedUrl) {
    const path = pathOf(url);
    return {
      kind: "finding",
      parts: [
        strong(`${formatNumber(shared)} of the ${top}`),
        ` lead to one page, ${path}. A stronger page lifts all ${formatNumber(shared)}.`,
      ],
      show: "Show the page",
      matched: where((row) => row.url === url),
      questions: [
        `What should I change on ${path}?`,
        "Which of these keywords is closest to moving up?",
        "Should some of them get their own page?",
      ],
    };
  }
  const positions = ranked.map((row) => row.position!);
  return {
    kind: "quiet",
    text: `Nothing needs you here. ${rankSpan(top, positions)}`,
  };
}

const rankSpan = (top: string, positions: number[]) => {
  const [low, high] = [Math.min(...positions), Math.max(...positions)];
  return low === high
    ? `The ${top} ${positions.length === 1 ? "holds" : "hold"} position ${low}.`
    : `The ${top} hold positions ${low} to ${high}.`;
};

const pathOf = (url: string) => {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
};

type AuditIssue = {
  title: string;
  severity: "critical" | "warning" | "info";
  /** Pages the issue is on. */
  count: number;
};

/**
 * A finished audit's issue types: the critical one on the most pages.
 * `complete` is false for a cut list (the dashboard's top 3): no count then.
 */
function siteHealth(issues: AuditIssue[], complete = true): SamFindingResult {
  const critical = issues.filter((issue) => issue.severity === "critical");
  const worst = firstBy(critical, [(issue) => issue.count, "desc"]);
  if (!worst)
    return {
      kind: "quiet",
      text: "Nothing needs you here. The last scan found no critical issues.",
    };
  return {
    kind: "finding",
    parts: [
      strong(worst.title),
      " is on ",
      strong(plural(worst.count, "page")),
      !complete
        ? "."
        : critical.length > 1
          ? `, the most of your ${formatNumber(critical.length)} critical issues.`
          : ", your only critical issue.",
    ],
    show: "Show them",
    questions: [
      "Why does this issue matter?",
      "How do I fix it?",
      "Which pages should I fix first?",
    ],
  };
}

/** Search Console's striking-distance rows (positions 5 to 20). */
function searchConsole(
  rows: { impressions: number }[],
): SamFindingResult | null {
  if (rows.length < SAM_FINDING_RULES.minGscStriking)
    return rows.length === 0
      ? null
      : {
          kind: "quiet",
          text: `Nothing needs you here. Only ${plural(rows.length, "query", "queries")} sit${rows.length === 1 ? "s" : ""} at positions 5 to 20.`,
        };
  return {
    kind: "finding",
    parts:
      rows.length >= SAM_FINDING_RULES.gscStrikingLimit
        ? [
            "At least ",
            strong(plural(rows.length, "query", "queries")),
            " sit at positions 5 to 20. The top ones get ",
            strong(
              `${formatNumber(sum(rows.map((row) => row.impressions)))} impressions`,
            ),
            " between them.",
          ]
        : [
            strong(plural(rows.length, "query", "queries")),
            " sit at positions 5 to 20, with ",
            strong(
              `${formatNumber(sum(rows.map((row) => row.impressions)))} impressions`,
            ),
            " between them.",
          ],
    show: "Show them",
    questions: [
      "Which of these should I work on first?",
      "What would move them onto page 1?",
      "Which pages do these queries land on?",
    ],
  };
}

/** The top referring domains, by backlinks: the ones with a high spam score. */
function backlinks(
  rows: { spamScore: number | null }[],
): SamFindingResult | null {
  const scored = rows.filter((row) => row.spamScore != null);
  if (scored.length === 0) return null;
  // The app's own spam line: the disavow file and "hide spam" use it too.
  const spammy = scored.filter(
    (row) => row.spamScore! >= DEFAULT_BACKLINKS_SPAM_THRESHOLD,
  );
  const top =
    rows.length === 1
      ? "top referring domain"
      : `top ${formatNumber(rows.length)} referring domains`;
  if (spammy.length === 0)
    return {
      kind: "quiet",
      text:
        rows.length === 1
          ? `Nothing needs you here. The ${top} has a spam score under ${DEFAULT_BACKLINKS_SPAM_THRESHOLD}.`
          : `Nothing needs you here. None of the ${top} has a spam score of ${DEFAULT_BACKLINKS_SPAM_THRESHOLD} or more.`,
    };
  return {
    kind: "finding",
    parts: [
      strong(`${formatNumber(spammy.length)} of the ${top}`),
      ` ${spammy.length === 1 ? "has" : "have"} a spam score of `,
      strong(`${DEFAULT_BACKLINKS_SPAM_THRESHOLD} or more`),
      ".",
    ],
    show: "Show them",
    matched: rows.flatMap((row, index) =>
      spammy.includes(row) ? [index] : [],
    ),
    questions: [
      "Could these links hurt me?",
      "Should I disavow them?",
      "Where did these links come from?",
    ],
  };
}

/** The latest rank check: tracked keywords waiting on page 2. */
function rankTracking(
  rows: { position: number | null; searchVolume: number | null }[],
): SamFindingResult | null {
  if (rows.length === 0) return null;
  const pageTwo = rows.filter(
    (row) =>
      row.position != null &&
      row.position >= SAM_FINDING_RULES.pageTwoMin &&
      row.position <= SAM_FINDING_RULES.pageTwoMax,
  );
  if (pageTwo.length < SAM_FINDING_RULES.minPattern) {
    const topTen = rows.filter(
      (row) =>
        row.position != null && row.position <= SAM_FINDING_RULES.topTenMax,
    ).length;
    // No keyword on page 1 is not "nothing needs you": say nothing.
    if (topTen === 0) return null;
    return {
      kind: "quiet",
      text:
        rows.length === 1
          ? "Nothing needs you here. Your tracked keyword is in the top 10."
          : `Nothing needs you here. ${formatNumber(topTen)} of your ${plural(rows.length, "tracked keyword")} ${topTen === 1 ? "is" : "are"} in the top 10.`,
    };
  }
  return {
    kind: "finding",
    parts: [
      strong(
        `${formatNumber(pageTwo.length)} of your ${plural(rows.length, "tracked keyword")}`,
      ),
      " sit on page 2. Together they get ",
      strong(
        `${formatNumber(sum(pageTwo.map((row) => row.searchVolume)))} searches a month`,
      ),
      ".",
    ],
    show: "Show them",
    questions: [
      "Which of these should I push first?",
      "Why are they stuck on page 2?",
      "What would move them onto page 1?",
    ],
  };
}

/** Saved keywords (all, or the most recently updated): the easy ones with volume. */
function savedKeywords(
  rows: { keywordDifficulty: number | null; searchVolume: number | null }[],
  totalCount: number,
): SamFindingResult | null {
  const measured = rows.filter((row) => row.keywordDifficulty != null);
  if (measured.length === 0) return null;
  const easy = measured.filter(
    (row) =>
      row.keywordDifficulty! <= SAM_FINDING_RULES.easyDifficulty &&
      (row.searchVolume ?? 0) > 0,
  );
  // The dashboard loads the most recently updated page; say so when partial.
  const of =
    rows.length < totalCount
      ? `your ${formatNumber(rows.length)} most recently updated saved keywords`
      : `your ${plural(rows.length, "saved keyword")}`;
  if (easy.length < SAM_FINDING_RULES.minPattern)
    return {
      kind: "quiet",
      text:
        rows.length === 1
          ? `Nothing needs you here. Your saved keyword ${easy.length === 1 ? "is" : "isn't"} easy to rank for.`
          : `Nothing needs you here. ${easy.length === 0 ? "None" : "One"} of ${of} ${easy.length === 1 ? "is" : "are"} easy to rank for.`,
    };
  return {
    kind: "finding",
    parts: [
      strong(`${formatNumber(easy.length)} of ${of}`),
      ` are easy to rank for (difficulty ${SAM_FINDING_RULES.easyDifficulty} or under). Together they get `,
      strong(
        `${formatNumber(sum(easy.map((row) => row.searchVolume)))} searches a month`,
      ),
      ".",
    ],
    show: "Show them",
    questions: [
      "Which of these should I write about first?",
      "Can one page target several of them?",
      "Which of them fit my business best?",
    ],
  };
}

/** The rule for each card, by the card's SAM name. */
export const samFindings = {
  topKeywords,
  siteHealth,
  searchConsole,
  backlinks,
  rankTracking,
  savedKeywords,
  easyDifficulty: SAM_FINDING_RULES.easyDifficulty,
  strikingRange: [
    SAM_FINDING_RULES.strikingMin,
    SAM_FINDING_RULES.strikingMax,
  ] as const,
};
