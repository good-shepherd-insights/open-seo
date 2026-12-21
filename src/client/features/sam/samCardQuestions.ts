/* eslint-disable max-lines -- question table for every card */
/**
 * The common questions "Ask about this" offers for each card, sent to SAM as
 * the question, keyed by the card label passed to useAnalyzeWithSam. Labels built from a template
 * (`Site audit: ${title}`, `Keyword: ${keyword}`) match by prefix or suffix.
 * Each card has four; cards not listed get GENERIC.
 */
const GENERIC: string[] = [
  "What stands out here?",
  "What should I do first?",
  "Explain this card in plain words",
  "How does this compare to competitors?",
];

const SITE_HEALTH: string[] = [
  "What should I fix first?",
  "Explain these issues in plain words",
  "Write the missing titles and descriptions",
  "What changed since the last scan?",
];

const SITE_AUDIT_SECTION: string[] = [
  "What should I fix first here?",
  "Explain this in plain words",
  "How do I fix this?",
  "Which pages are affected most?",
];

const AUDIT_ISSUE: string[] = [
  "Why does this issue matter?",
  "How do I fix it?",
  "Which pages should I fix first?",
  "Is this safe to ignore?",
];

const KEYWORD_TABLE: string[] = [
  "Which keywords should I focus on?",
  "Which keywords are close to page one?",
  "Which pages should I improve?",
  "What content should I write next?",
];

const STRIKING_DISTANCE: string[] = [
  "Which keywords can I push into the top 10?",
  "What should I change on each page?",
  "Which one is the quickest win?",
  "Do any of these compete with each other?",
];

const BACKLINK_TABLE: string[] = [
  "Which links could hurt me?",
  "Which links matter most?",
  "Who should I get links from next?",
  "Fix my broken backlinks",
];

const LOST_BACKLINKS: string[] = [
  "Which lost links are worth winning back?",
  "Why did I lose these links?",
  "Write outreach to get them back",
  "Did losing them hurt my rankings?",
];

const NEW_BACKLINKS: string[] = [
  "Which new links are worth the most?",
  "Are any of these spam?",
  "Where are these links coming from?",
  "How can I get more links like these?",
];

const BACKLINKS_OVERVIEW: string[] = [
  "Which links could hurt me?",
  "Who should I get links from next?",
  "Fix my broken backlinks",
  "How do my links compare to competitors?",
];

const BUSINESS_CONTEXT: string[] = [
  "What’s missing from my business profile?",
  "Is this description accurate?",
  "Who are my real competitors?",
  "Suggest what to add here",
];

const EXACT: Record<string, string[]> = {
  // Dashboard
  "Site health": SITE_HEALTH,
  GSC: [
    "Why did my clicks change?",
    "Which pages bring the most clicks?",
    "Where am I losing clicks?",
    "What should I do this week?",
  ],
  "Google Search Console": [
    "Why did my clicks change?",
    "Which pages bring the most clicks?",
    "Where am I losing clicks?",
    "What should I do this week?",
  ],
  "Google Analytics": [
    "Where does my traffic come from?",
    "Which pages convert best?",
    "Why did my traffic change?",
    "Which pages lose visitors?",
  ],
  "New keywords": KEYWORD_TABLE,
  "New keywords table": KEYWORD_TABLE,
  "Top keywords table": [
    "Which top keywords are at risk?",
    "Why do these keywords work?",
    "How do I get more clicks from them?",
    "What related keywords should I target?",
  ],
  "Striking distance table": STRIKING_DISTANCE,
  "New backlinks": NEW_BACKLINKS,
  "New backlinks table": NEW_BACKLINKS,
  "Lost backlinks table": LOST_BACKLINKS,
  "Active backlinks table": BACKLINK_TABLE,

  // Search performance
  Performance: [
    "Why did my clicks change?",
    "Is my click-through rate healthy?",
    "What’s driving my impressions?",
    "What should I do this week?",
  ],
  "Biggest changes": [
    "Why did these pages drop?",
    "What made these pages grow?",
    "Which drop should I fix first?",
    "Is this seasonal or a real problem?",
  ],
  "queries table": KEYWORD_TABLE,
  "pages table": [
    "Which pages should I improve first?",
    "Why is this page losing traffic?",
    "Which pages compete with each other?",
    "What should I add to my best pages?",
  ],

  // Keywords
  "Keyword ideas": [
    "Which keywords should I target first?",
    "Which ones are easy wins?",
    "Group these into topics",
    "Which match my business?",
  ],
  "Keyword research, before a search": [
    "What keywords should I research?",
    "Find keywords my competitors rank for",
    "What do my customers search for?",
    "Where should a new site start?",
  ],
  "Keyword research, no results": [
    "Why didn’t this search return anything?",
    "Suggest similar keywords to try",
    "Is there demand for this topic at all?",
    "What would my competitors target instead?",
  ],
  "Saved keywords": [
    "Which saved keywords should I work on first?",
    "Group these into pages",
    "Which ones do I already rank for?",
    "Are any of these not worth it?",
  ],

  // Rank tracking
  Rankings: [
    "Which keywords are close to the top 3?",
    "Why did some keywords drop?",
    "How do I move up for one keyword?",
    "How do I rank against competitors?",
  ],
  "Tracked Domains": [
    "Which domain needs attention?",
    "How are my rankings trending?",
    "What should I track next?",
    "How do I compare to competitors?",
  ],

  // Local SEO
  "Local rank tracker": [
    "Where in the area am I weakest?",
    "Who beats me locally?",
    "How do I rank higher in the map pack?",
    "What changed since the last check?",
  ],
  "Tracked Businesses": [
    "Which business needs attention?",
    "How are my local rankings trending?",
    "What should I track next?",
    "How do I compare to local competitors?",
  ],

  // Domain and backlinks
  "Domain overview": [
    "What are this domain’s strengths?",
    "Where can I beat this domain?",
    "Which of its pages get the most traffic?",
    "How does it compare to my site?",
  ],

  "Domain top keywords": [
    "Which of these keywords should I target?",
    "Where does this domain rank but I don’t?",
    "Group these into topics",
    "Which keywords bring it the most traffic?",
  ],
  "Domain top pages": [
    "Why do these pages work?",
    "Which pages should I build?",
    "Which keywords does each page win?",
    "How do my pages compare?",
  ],

  // Site audit
  "Site audit report": SITE_HEALTH,
  "Audit results": SITE_HEALTH,
  "Site audit fixes": [
    "Which fix should I do first?",
    "How do I make this fix?",
    "Write the missing titles and descriptions",
    "Can any of these wait?",
  ],
  "Site audit pages": [
    "Which pages have the worst problems?",
    "Which important pages need work?",
    "Are any pages hidden from Google?",
    "Which pages are too thin?",
  ],
  "Audit history": [
    "Is my site getting healthier?",
    "What changed since the last audit?",
    "Which problems keep coming back?",
    "When should I audit again?",
  ],
  "Lighthouse issues": [
    "What slows my pages down most?",
    "How do I fix the top issue?",
    "Is mobile or desktop worse?",
    "Which fixes are quick wins?",
  ],

  // AI search and visibility
  "Prompt tracking": [
    "Where am I missing from AI answers?",
    "Who do AI answers mention instead?",
    "How do I get mentioned more?",
    "Which prompts should I track next?",
  ],
  "Visibility over time": [
    "Why did my visibility change?",
    "Which AI tool mentions me most?",
    "Am I gaining on competitors?",
    "What should I do to grow it?",
  ],
  "Prompt answers": [
    "What do AI answers say about me?",
    "Which sources do they cite?",
    "Why am I not mentioned?",
    "Is anything said about me wrong?",
  ],
  "Relevant keywords": [
    "Which keywords should I turn into prompts?",
    "Which ones match my business best?",
    "Group these into topics",
    "What content would AI tools cite?",
  ],
  "Brand lookup citations": [
    "Which sources mention my brand?",
    "Where should I get mentioned next?",
    "Is my brand described correctly?",
    "Which citations matter most?",
  ],
  "Brand Lookup": [
    "How do AI tools describe my brand?",
    "Who do they mention alongside me?",
    "Where should I get mentioned next?",
    "Is anything said about me wrong?",
  ],
  "Prompt Explorer": [
    "Which prompts should I track?",
    "Where am I missing from AI answers?",
    "Who wins these prompts?",
    "What content would get me cited?",
  ],

  // Action plan
  Reports: [
    "Make a report for this month",
    "Save my latest site audit as a report",
    "Update my action plan",
    "Make a report template",
  ],
  "Report templates": [
    "Make a report template",
    "Make a template from my last report",
    "Make a report from a template",
    "Improve my templates",
  ],
  "Your action plan": [
    "What should I do next?",
    "Do the next step for me",
    "Is the plan working?",
    "Explain the plan in plain words",
  ],
  "Action plan goal": [
    "Is this the right goal for me?",
    "What would change the plan most?",
    "Explain the plan in plain words",
    "How long until I see results?",
  ],
  "Action plan: where you stand": [
    "Where is the most room to grow?",
    "Explain these numbers",
    "What are the quickest wins?",
    "What should I check again?",
  ],
  "Action plan: what can wait": [
    "Should any of these come first?",
    "Which is quickest to do?",
    "Explain why these can wait",
    "Can SAM do any of these for me?",
  ],

  // Project context
  "Business context": BUSINESS_CONTEXT,
  "Custom sections": BUSINESS_CONTEXT,
  Competitors: [
    "Are these my real competitors?",
    "Who else should I add?",
    "Where do they beat me?",
    "What can I learn from them?",
  ],
  "Key pages": [
    "Are these my most important pages?",
    "How are these pages doing?",
    "Which key page needs work first?",
    "Which pages should I add?",
  ],
  "Research log": [
    "Summarize what I’ve researched",
    "What should I research next?",
    "What did I decide last time?",
    "Turn this into a plan",
  ],
};

/** Template labels: `Site audit: Speed`, `Keyword: running shoes`. */
const PREFIXES: [string, string[]][] = [
  [
    "Action plan step ",
    [
      "Walk me through this step",
      "Do this step for me",
      "Why is this step here?",
      "How will I know it worked?",
    ],
  ],
  ["Site audit: ", SITE_AUDIT_SECTION],
  ["Backlinks overview: ", BACKLINKS_OVERVIEW],
  ["Backlinks table for ", BACKLINK_TABLE],
  [
    "Referring Domains table for ",
    [
      "Which domains matter most?",
      "Which domains could hurt me?",
      "Who should I get links from next?",
      "How do my domains compare to competitors?",
    ],
  ],
  [
    "Top Pages table for ",
    [
      "Why do these pages attract links?",
      "Which pages should I build links to?",
      "Fix my broken backlinks",
      "What content would earn more links?",
    ],
  ],
  [
    "Keyword: ",
    [
      "Can I rank for this keyword?",
      "What does Google want for this search?",
      "Which page should target it?",
      "Find related keywords",
    ],
  ],
  [
    "Search results",
    [
      "What do the top results have in common?",
      "Can I beat these results?",
      "What would a winning page include?",
      "Which results are weakest?",
    ],
  ],
];

const SUFFIXES: [string, string[]][] = [[" issue", AUDIT_ISSUE]];

export function samCardQuestions(card: string): string[] {
  return (
    EXACT[card] ??
    PREFIXES.find(([prefix]) => card.startsWith(prefix))?.[1] ??
    SUFFIXES.find(([suffix]) => card.endsWith(suffix))?.[1] ??
    GENERIC
  );
}
