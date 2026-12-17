import { z } from "zod";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { IndexNowRepository } from "@/server/features/indexnow/IndexNowRepository";
import {
  groupByHost,
  INDEXNOW_ENDPOINT,
  INDEXNOW_REPEAT_WINDOW_MS,
  keyFileUrl,
  postBatch,
  toBatches,
} from "@/server/features/indexnow/indexNowProtocol";
import { ProjectRepository } from "@/server/features/projects/repositories/ProjectRepository";
import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { AppError } from "@/server/lib/errors";
import { publicFetch } from "@/server/lib/public-fetch";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { readBoundedText } from "@/server/lib/scrape";
import { WriteLock } from "@/server/lib/writeLock";
import { INDEXNOW_USER_AGENT, PRODUCT_NAME } from "@/shared/branding";
import {
  BUILT_IN_BUILDERS,
  INDEXNOW_ATTESTATION,
  INDEXNOW_BUILDER_NAMES,
  INDEXNOW_MAX_HOSTS,
  INDEXNOW_TAKEN_OUTCOMES,
  NO_FILE_BUILDERS,
  type IndexNowBuilder,
  type IndexNowOutcome,
  type IndexNowSource,
} from "@/shared/indexnow";

const KEY_CHECK_TIMEOUT_MS = 10_000;
// How long a host's send holds its lock: three tries with their waits
// (indexNowProtocol) finish well inside it.
const SEND_LOCK_MS = 2 * 60_000;
const HISTORY_LIMIT = 50;

interface ProjectScope {
  projectId: string;
  organizationId: string;
}

/** Who is sending: a person in the app (who ticked the box), or an agent or
 *  API client acting for them. */
export interface IndexNowCaller {
  userId: string;
  role: string;
  source: IndexNowSource;
  attested: boolean;
}

type KeyFileStatus =
  | "found"
  | "missing"
  | "wrong_content"
  // Any redirect: IndexNow reads the file itself, not where it points.
  | "moved"
  // No answer, a block page, a server error, or an unreadable body.
  | "unreachable";

interface SubmitHostResult {
  host: string;
  urlCount: number;
  status: IndexNowOutcome | "not_sent";
  message: string;
  retryAt: string | null;
}

type LeftOut = {
  url: string;
  reason: "off_site" | "duplicate" | "sent_recently" | "too_many_hosts";
};

async function loadProject(scope: ProjectScope) {
  const project = await ProjectRepository.getProjectForOrganization(
    scope.projectId,
    scope.organizationId,
  );
  if (!project) throw new AppError("NOT_FOUND");
  return project;
}

async function getSetup(scope: ProjectScope) {
  const [project, builder] = await Promise.all([
    loadProject(scope),
    IndexNowRepository.getBuilder(scope.projectId),
  ]);
  return { domain: project.domain, key: project.indexnowKey, builder };
}

/** The project's key, created on first use. The project needs a website. */
async function setUp(scope: ProjectScope) {
  const project = await loadProject(scope);
  if (!project.domain) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Add the project's website before using IndexNow.",
    );
  }
  if (project.indexnowKey) {
    return { domain: project.domain, key: project.indexnowKey };
  }
  await ProjectRepository.setIndexNowKeyIfMissing(
    scope.projectId,
    scope.organizationId,
    crypto.randomUUID().replaceAll("-", ""),
  );
  // Re-read: a concurrent first use may have saved its key instead.
  const saved = await loadProject(scope);
  if (!saved.indexnowKey) throw new AppError("NOT_FOUND");
  return { domain: project.domain, key: saved.indexnowKey };
}

/** Saves what the site is built on. Choosing "other" means sending from
 *  here, which needs the key. */
async function setBuilder(
  scope: ProjectScope,
  caller: Pick<IndexNowCaller, "userId" | "role">,
  builder: IndexNowBuilder,
) {
  requireOrgPermission(caller, { integration: ["manage"] });
  if (builder === "other") await setUp(scope);
  await IndexNowRepository.setBuilder(scope.projectId, builder, caller.userId);
  return { builder };
}

async function checkKeyFile(host: string, key: string): Promise<KeyFileStatus> {
  let response: Response;
  try {
    // publicFetch, not fetch: the standalone edition's gateway pins the
    // address it checked, so a domain can't rebind to an internal host.
    response = await publicFetch(
      await normalizeAndValidateStartUrl(keyFileUrl(host, key)),
      {
        headers: {
          "user-agent": INDEXNOW_USER_AGENT,
        },
        redirect: "manual",
        signal: AbortSignal.timeout(KEY_CHECK_TIMEOUT_MS),
      },
    );
  } catch {
    return "unreachable";
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    if (response.status === 404 || response.status === 410) return "missing";
    if (response.status >= 300 && response.status < 400) return "moved";
    return "unreachable";
  }
  // null: no body, or over the size cap.
  const body = await readBoundedText(response).catch(() => null);
  if (body === null) return "unreachable";
  return body.trim() === key ? "found" : "wrong_content";
}

/** The key file on the bare domain and its www host. */
async function checkKeyFiles(
  scope: ProjectScope,
  caller: Pick<IndexNowCaller, "userId" | "role">,
) {
  requireOrgPermission(caller, { integration: ["manage"] });
  const project = await loadProject(scope);
  const domain = project.domain;
  const key = project.indexnowKey;
  if (!domain || !key) return { hosts: [] };
  const hosts = await Promise.all(
    [domain, `www.${domain}`].map(async (host) => ({
      host,
      status: await checkKeyFile(host, key),
    })),
  );
  return { hosts };
}

const KEY_FILE_PROBLEMS: Record<Exclude<KeyFileStatus, "found">, string> = {
  missing: "The key file isn't at the top folder of {host}.",
  wrong_content: "The key file on {host} doesn't hold only the key.",
  moved:
    "The key file on {host} sends visitors to another address. IndexNow needs it to open where it is.",
  unreachable: "Couldn't open the key file on {host}.",
};

const OUTCOME_MESSAGES: Record<IndexNowOutcome, string> = {
  received: "IndexNow received them.",
  key_pending:
    "IndexNow received them and is still checking your key file. Keep it in place.",
  bad_request: "IndexNow refused the request.",
  key_rejected:
    "IndexNow didn't accept your key file. Check that it opens and holds only the key.",
  wrong_host:
    "IndexNow said these pages aren't on {host}. Check the key file on that exact address.",
  rate_limited: `IndexNow asked to slow down. ${PRODUCT_NAME} won't send for {host} before the time shown.`,
  unreachable: "IndexNow didn't answer after three tries. Try again later.",
};

/** Where lists go: INDEXNOW_ENDPOINT (a stand-in on dev) or the real one. */
async function endpoint() {
  const configured = await getOptionalEnvValue("INDEXNOW_ENDPOINT");
  if (configured === undefined) return INDEXNOW_ENDPOINT;
  const parsed = z.string().url().safeParse(configured);
  if (!parsed.success) {
    throw new AppError(
      "INTERNAL_ERROR",
      `INDEXNOW_ENDPOINT must be a full URL, such as https://host/indexnow: got "${configured}".`,
    );
  }
  return parsed.data;
}

function refusalFor(builder: IndexNowBuilder | null): string | null {
  if (builder === "other") return null;
  if (!builder)
    return "Set up IndexNow in Site Audit first: choose what your site is built on.";
  const name = INDEXNOW_BUILDER_NAMES[builder];
  if (BUILT_IN_BUILDERS.includes(builder))
    return `${name} already sends your changes to IndexNow, so ${PRODUCT_NAME} doesn't send for this site.`;
  if (NO_FILE_BUILDERS.includes(builder))
    return `${name} can't host the key file IndexNow needs, so ${PRODUCT_NAME} can't send for this site.`;
  return `Your ${name} plugin sends your changes. To send from ${PRODUCT_NAME} instead, choose to add the key file in Site Audit.`;
}

async function sendHost(
  scope: ProjectScope,
  caller: IndexNowCaller,
  input: {
    host: string;
    key: string;
    urls: string[];
    leftOut: LeftOut[];
    endpoint: string;
  },
): Promise<SubmitHostResult> {
  const { host, key } = input;
  const now = new Date();
  const notSent = (message: string, retryAt: Date | null = null) => ({
    host,
    urlCount: 0,
    status: "not_sent" as const,
    message: message.replace("{host}", host),
    retryAt: retryAt?.toISOString() ?? null,
  });

  const file = await checkKeyFile(host, key);
  if (file !== "found") return notSent(KEY_FILE_PROBLEMS[file]);

  const lockKey = `${scope.projectId}:indexnow:${host}`;
  const taken = await WriteLock.take({
    key: lockKey,
    projectId: scope.projectId,
    until: new Date(now.getTime() + SEND_LOCK_MS),
    now,
  });
  if (!taken) {
    const retryAt = await IndexNowRepository.retryAfter(
      scope.projectId,
      host,
      now,
    );
    return retryAt
      ? notSent(OUTCOME_MESSAGES.rate_limited, retryAt)
      : notSent(
          "Another list for {host} is being sent. Try again in a minute.",
        );
  }

  let urlCount = 0;
  let last: Awaited<ReturnType<typeof postBatch>> | undefined;
  try {
    // Holding the lock, so these reads and writes can't race another send.
    await IndexNowRepository.markInterrupted(scope.projectId, host);
    const sent = await IndexNowRepository.sentSince(
      scope.projectId,
      host,
      new Date(now.getTime() - INDEXNOW_REPEAT_WINDOW_MS),
    );
    const urls = input.urls.filter((url) => {
      if (!sent.has(url)) return true;
      input.leftOut.push({ url, reason: "sent_recently" });
      return false;
    });
    if (urls.length === 0)
      return notSent("Every page here was sent in the last 10 minutes.");
    for (const batch of toBatches(host, key, urls)) {
      const id = await IndexNowRepository.start({
        projectId: scope.projectId,
        sentBy: caller.userId,
        source: caller.source,
        host,
        urls: batch.urlList,
        attestationVersion: INDEXNOW_ATTESTATION.version,
        attested: caller.attested,
      });
      last = await postBatch(batch, {
        endpoint: input.endpoint,
        fetch,
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        now: () => new Date(),
      });
      await IndexNowRepository.finish(id, last);
      if (!INDEXNOW_TAKEN_OUTCOMES.includes(last.outcome)) break;
      urlCount += batch.urlList.length;
    }
  } finally {
    // A "too many sends" answer holds the host until IndexNow's time.
    await WriteLock.setUntil(lockKey, last?.retryAt ?? new Date());
  }
  if (!last) return notSent("Nothing was sent.");
  return {
    host,
    urlCount,
    status: last.outcome,
    message: OUTCOME_MESSAGES[last.outcome].replaceAll("{host}", host),
    retryAt: last.retryAt?.toISOString() ?? null,
  };
}

/**
 * The one way pages are sent to IndexNow, from the app, SAM or the API. Only
 * members who manage integrations may send; an agent or API client only once
 * a person on the project has ticked the current confirmation in the app.
 */
async function submit(
  scope: ProjectScope,
  caller: IndexNowCaller,
  urls: string[],
) {
  requireOrgPermission(caller, { integration: ["manage"] });
  const refusal = refusalFor(
    await IndexNowRepository.getBuilder(scope.projectId),
  );
  if (refusal) throw new AppError("VALIDATION_ERROR", refusal);
  const confirmed =
    caller.source === "app"
      ? caller.attested
      : await IndexNowRepository.hasAttestation(
          scope.projectId,
          INDEXNOW_ATTESTATION.version,
        );
  if (!confirmed) {
    throw new AppError(
      // The request is fine; this caller may not send yet.
      "FORBIDDEN",
      "Someone on this project needs to send once from Site Audit and tick the confirmation first.",
    );
  }

  const sendTo = await endpoint();
  const { domain, key } = await setUp(scope);
  const grouped = groupByHost(domain, urls);
  const leftOut: LeftOut[] = [...grouped.leftOut];
  const entries = [...grouped.hosts];
  for (const [, hostUrls] of entries.slice(INDEXNOW_MAX_HOSTS)) {
    for (const url of hostUrls) leftOut.push({ url, reason: "too_many_hosts" });
  }
  // Hosts are independent (each has its own lock), so send them together.
  const hosts = await Promise.all(
    entries.slice(0, INDEXNOW_MAX_HOSTS).map(([host, hostUrls]) =>
      sendHost(scope, caller, {
        host,
        key,
        urls: hostUrls,
        leftOut,
        endpoint: sendTo,
      }),
    ),
  );
  return { hosts, leftOut };
}

async function getHistory(scope: ProjectScope) {
  await loadProject(scope);
  return {
    rows: await IndexNowRepository.history(scope.projectId, HISTORY_LIMIT),
  };
}

export const IndexNowService = {
  getSetup,
  setBuilder,
  checkKeyFiles,
  submit,
  getHistory,
} as const;
