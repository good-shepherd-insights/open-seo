import type {
  DashboardSetupStepId,
  OverviewCardId,
} from "@/types/schemas/dashboard";

/** The Overview cards Get started fills, in the order its progress bar shows them. */
export const SETUP_CARDS: { id: OverviewCardId; label: string }[] = [
  { id: "gsc", label: "Search Console" },
  { id: "newQueries", label: "New keywords" },
  { id: "audit", label: "Site health" },
  { id: "ga4", label: "Google Analytics" },
  { id: "keywordResearch", label: "Keyword research" },
  { id: "savedKeywords", label: "Saved keywords" },
  { id: "rankTracking", label: "Rank tracking" },
  { id: "localSeo", label: "Local SEO" },
  { id: "backlinks", label: "Backlinks" },
  { id: "domainOverview", label: "Domain overview" },
  { id: "competitors", label: "Competitors" },
];

const cardLabel = (id: OverviewCardId) =>
  SETUP_CARDS.find((card) => card.id === id)?.label ?? id;

export type SetupStep = {
  id: DashboardSetupStepId;
  title: string;
  /** What the step does, under its heading. */
  description: string;
  /** The Overview cards the step fills; none for the website, business and agent. */
  cards: OverviewCardId[];
};

/** In the order they are asked. */
export const SETUP_STEPS: SetupStep[] = [
  {
    id: "website",
    title: "Your website",
    description:
      "The site this dashboard is about. Every card reads from it.",
    cards: [],
  },
  {
    id: "business",
    title: "Your business and competitors",
    description:
      "What you sell and who you compete with. The Competitors card lists these sites.",
    cards: [],
  },
  {
    id: "gsc",
    title: "Connect Search Console",
    description:
      "See which Google searches bring people to your site, and which searches are new this week.",
    cards: ["gsc", "newQueries"],
  },
  {
    id: "ga4",
    title: "Connect Google Analytics",
    description:
      "Bring your organic sessions, users and key events into your dashboard.",
    cards: ["ga4"],
  },
  {
    id: "audit",
    title: "Scan your site",
    description:
      "Finds broken links, missing titles and other problems that hold your pages back. The result goes on your dashboard as Site health.",
    cards: ["audit"],
  },
  {
    id: "keywords",
    title: "Research keywords",
    description:
      "Start from one keyword and see what people search for. Save the ones you want to go after.",
    cards: ["keywordResearch", "savedKeywords"],
  },
  {
    id: "rank_tracking",
    title: "Track your rankings",
    description: "See where your site ranks on Google for the keywords you track.",
    cards: ["rankTracking"],
  },
  {
    id: "local_seo",
    title: "Track your business on Google Maps",
    description:
      "See where your business shows up on Google Maps across the area you serve.",
    cards: ["localSeo"],
  },
  {
    id: "backlinks",
    title: "Check your backlinks",
    description: "See which sites link to yours, and the links you gained and lost.",
    cards: ["backlinks"],
  },
  {
    id: "competitors",
    title: "Look at your competitors",
    description:
      "Look up a competitor's traffic and top keywords. Each competitor you look up shows on the Competitors card.",
    cards: ["domainOverview", "competitors"],
  },
  {
    id: "agent",
    title: "Connect your AI agent",
    description: "Work with your SEO data from Claude, ChatGPT or another agent.",
    cards: [],
  },
];

/** "Fills Search Console and New keywords". */
export function fillsLine(step: SetupStep) {
  const labels = step.cards.map(cardLabel);
  if (labels.length === 0) return null;
  return `Fills ${labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`}`;
}
