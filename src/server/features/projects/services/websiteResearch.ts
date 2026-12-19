import { generateText, NoObjectGeneratedError, Output } from "ai";
import { z } from "zod";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { chargeResearch } from "@/server/billing/researchSpend";
import { prices } from "@/shared/prices";
import { LOCATIONS } from "@/shared/keyword-locations";
import { normalizeBacklinksTarget } from "@/server/lib/dataforseoBacklinksTarget";
import { AppError } from "@/server/lib/errors";
import {
  buildChatAgentModel,
  requireOpenRouterAccess,
} from "@/server/lib/openrouter";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { spendSteps } from "@/server/lib/modelSpend";
import { explainUnreadableSite, readSite } from "@/server/lib/scrape";
import {
  MAX_SUGGESTED_KEYWORDS,
  websiteResearchSchema,
} from "@/types/schemas/projectWebsite";
import { generatedAiTopicSchema } from "@/types/schemas/aiPromptSuggestions";
import {
  SEEDED_TRACKING_TOPICS,
  toTopicName,
} from "@/shared/ai-prompt-suggestions";
import {
  draftOutputSchema,
  researchInstructions,
} from "./websiteResearchDraft";
import { dropRepeatedTopics } from "./websiteResearchSuggestions";
import {
  classifyCompetitors,
  competitorSearchSchema,
  findCandidates,
} from "./competitorResearch";
import { ownBrandName } from "@/shared/ai-visibility";
import { COMPETITOR_RESEARCH } from "@/shared/competitor-research";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { AiVisibilityRepository } from "@/server/features/ai-visibility/repositories/AiVisibilityRepository";

const OUTPUT_RETRIES = 2;

// The model occasionally ends with text that isn't valid JSON. One deadline
// covers every attempt of a call, so its retries stay inside the setup step.
async function retryInvalidOutput<T>(
  generate: (abortSignal: AbortSignal) => Promise<T>,
) {
  const abortSignal = AbortSignal.timeout(120_000);
  for (let attempt = 0; ; attempt++) {
    try {
      return await generate(abortSignal);
    } catch (error) {
      // The deadline aborts mid-request with a bare TimeoutError.
      if (abortSignal.aborted)
        throw new AppError(
          "INTERNAL_ERROR",
          "Website research took too long. Please try again.",
        );
      if (
        attempt === OUTPUT_RETRIES ||
        !NoObjectGeneratedError.isInstance(error)
      )
        throw error;
    }
  }
}

type ResearchedProject = {
  id: string;
  name: string;
  brandName: string | null;
  domain: string | null;
  locationCode: number;
  languageCode: string;
};

/** Internal research for callers that have already checked admission credits. */
export async function researchWebsite(
  website: string,
  project: ResearchedProject,
  customer: BillingCustomerContext,
  {
    // Keyword suggestions only need topics. Competitor research is the costly
    // part and needs the user's review, so it stays with project setup.
    skipCompetitors = false,
    // AI visibility setup seeds tracking with topic prompts. Saved keywords,
    // such as keyword research suggestions, are those topics: only their
    // prompts are written, so the keywords are never generated twice.
    promptSavedTopics = false,
    // Onboarding and Get Started research the site free of charge.
    billed = true,
  } = {},
) {
  const domain =
    project.domain ??
    normalizeBacklinksTarget(website, {
      scope: "domain",
    }).apiTarget;
  const market = {
    locationCode: project.locationCode,
    languageCode: project.languageCode,
  };
  const [sections, competitors, keywords] = await Promise.all([
    ProjectContextRepository.listSections(project.id),
    ProjectContextRepository.listCompetitors(project.id),
    AiVisibilityRepository.listResearchKeywords(project.id),
  ]);
  const overview = sections.find(
    (section) => section.key === "business_overview",
  )?.content;
  const missingOverview = overview === undefined;
  const savedKeys = new Set(sections.map((section) => section.key));
  const missingPositioning = !savedKeys.has("positioning");
  const missingWriting = !savedKeys.has("writing_preferences");
  // The site is read once, for any field it can fill.
  const readsSite = missingOverview || missingPositioning || missingWriting;
  const missingCompetitors = !skipCompetitors && !competitors.length;
  // The searches run in the project's country; never guess one.
  if (missingCompetitors && !LOCATIONS[market.locationCode])
    throw new AppError(
      "VALIDATION_ERROR",
      "Choose your project's country before researching competitors.",
    );
  const missingTopics = !keywords.length;
  const savedTopics = promptSavedTopics
    ? keywords.slice(0, SEEDED_TRACKING_TOPICS)
    : [];
  const needsTopics = missingTopics || savedTopics.length > 0;
  const preserved = {
    name: ownBrandName(project),
    domain,
    overview,
    competitors: [],
    preserveCompetitors: !missingCompetitors,
    suggestedTopics: [],
    suggestedKeywords: [],
  };
  if (!readsSite && !missingCompetitors && !needsTopics)
    return websiteResearchSchema.parse(preserved);
  // Each field is independent: saved context supplies the evidence, and the
  // model only receives output fields for the missing information.
  const outputSchema = draftOutputSchema({
    askName: !project.brandName,
    missingOverview,
    missingPositioning,
    missingWriting,
    missingCompetitors,
    topicCount: needsTopics ? (missingTopics ? 5 : savedTopics.length) : 0,
    missingTopics,
  });
  const run = async (spend: (costUsd: number) => void) => {
    const siteUrl = project.domain ? `https://${domain}` : website;
    const site = readsSite
      ? await readSite(
          siteUrl,
          // Ten reaches the about, services, pricing and contact pages of
          // most small business sites.
          10,
        )
      : null;
    if (missingOverview && site && site.pages.length === 0)
      throw new AppError(
        "VALIDATION_ERROR",
        await explainUnreadableSite(siteUrl),
      );
    const model = buildChatAgentModel(
      await requireOpenRouterAccess(),
      await getOptionalEnvValue("OPENROUTER_MODEL"),
      "low",
    );
    const result = await retryInvalidOutput((abortSignal) =>
      spendSteps(spend, (onStepFinish) =>
        generateText({
          model,
          output: Output.object({
            schema: outputSchema,
          }),
          maxOutputTokens: 6000,
          seed: COMPETITOR_RESEARCH.seed,
          abortSignal,
          system: researchInstructions({
            missingOverview,
            missingPositioning,
            missingWriting,
            missingCompetitors,
            missingTopics,
            savedTopics: savedTopics.length > 0,
          }),
          prompt: JSON.stringify({
            domain,
            market,
            name: preserved.name,
            sections: sections.map(({ key, content }) => ({
              key,
              content: content.slice(0, 3500),
            })),
            competitors: competitors.map(
              ({ name, domain: competitorDomain, notes }) => ({
                name,
                domain: competitorDomain,
                notes,
              }),
            ),
            websitePages: site?.pages,
            savedTopics: savedTopics.length ? savedTopics : undefined,
          }),
          onStepFinish,
        }),
      ),
    );
    // Strict providers always send these drafts (null when there is nothing
    // to draft); others may leave them out.
    const output = outputSchema.parse({
      positioning: null,
      writingPreferences: null,
      ...result.output,
    });
    const suggestedKeywords = z
      .array(z.string())
      .parse(output.suggestedKeywords ?? []);
    const research = websiteResearchSchema.parse({
      ...preserved,
      ...output,
      positioning:
        "positioning" in output ? (output.positioning ?? undefined) : undefined,
      writingPreferences:
        "writingPreferences" in output
          ? (output.writingPreferences ?? undefined)
          : undefined,
      suggestedTopics: z
        .array(generatedAiTopicSchema)
        .parse(output.suggestedTopics ?? [])
        .map((topic, index) => ({
          ...topic,
          // Saved topics keep their names, whatever the model wrote.
          name: savedTopics[index] ?? toTopicName(topic.name),
        })),
      suggestedKeywords: suggestedKeywords
        .filter(
          (keyword) =>
            websiteResearchSchema.shape.suggestedKeywords.element.safeParse(
              keyword,
            ).success,
        )
        .slice(0, MAX_SUGGESTED_KEYWORDS),
    });
    // Recover from a weak suggestion instead of failing a run that is already
    // billed: drop a topic that repeats a name or prompt.
    research.suggestedTopics = dropRepeatedTopics(research.suggestedTopics);
    // Never keep a voice or positioning the model wrote without the pages.
    if (!site?.pages.length) {
      delete research.positioning;
      delete research.writingPreferences;
    }
    if (missingCompetitors) {
      // Queries come from config, filled with what the business sells and
      // where. Without search the review starts empty for the user to fill.
      const search = competitorSearchSchema.parse(output.competitorSearch);
      const { area, candidates } = await findCandidates(
        search,
        domain,
        market,
        spend,
      );
      research.competitors = await retryInvalidOutput((abortSignal) =>
        classifyCompetitors(
          candidates,
          { ...search, area, domain, overview: research.overview },
          model,
          abortSignal,
          spend,
        ),
      );
    }
    return research;
  };
  return billed
    ? chargeResearch(
        customer,
        missingCompetitors ? prices.competitorResearch : prices.research,
        { detail: domain },
        run,
      )
    : run(() => {});
}
