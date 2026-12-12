import { sortBy } from "remeda";
import { z } from "zod";
import { fullDay, num } from "@/server/features/reports/blocks/format";
import { Table, Tiles, type Tile } from "@/server/features/reports/blocks/kit";
import { readLocal } from "@/server/features/reports/blocks/sources/local";
import {
  empty,
  notConnected,
  type ReportContext,
  type Resolved,
} from "@/server/features/reports/blocks/types";
import { SavedResultRepository } from "@/server/features/saved-results/SavedResultRepository";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import type { ReportBlock } from "@/shared/report-blocks";

/*
 * Maryland data blocks, from the Maryland Local Data API (public statewide
 * data; spec at /v1/docs/openapi.json). Each answer is kept in saved results
 * and reused for 30 days, so a report reads the API at most once a month per
 * place. Free: the API is ours and bills nothing per call.
 */

const KEEP_DAYS = 30;
const NOT_CONNECTED = "Maryland data isn't connected for this workspace yet.";
const NO_PLACE =
  "Pick a Maryland place (a ZIP, town or county) in this block's settings, or set the address of a Google Maps tracker.";

const meta = z.object({ release: z.string().optional(), generated_at: z.string().optional() }).loose();
const valueRow = z
  .object({
    metric_id: z.string(),
    value: z.number().nullable(),
    unit: z.string(),
    period: z.string(),
    as_of: z.string().optional(),
    publishable: z.boolean().optional(),
    comparisons: z
      .object({
        county: z.object({ geo_id: z.string(), value: z.number().nullable() }).optional(),
        state: z.object({ geo_id: z.string(), value: z.number().nullable() }).optional(),
      })
      .optional(),
  })
  .loose();
const metricRow = z
  .object({ metric_id: z.string(), label: z.string(), unit: z.string(), kind: z.string().optional() })
  .loose();
const placeRow = z
  .object({ geo_id: z.string(), display_name: z.string(), county_id: z.string().nullable().optional() })
  .loose();
const rankRow = z
  .object({ geo_id: z.string(), display_name: z.string(), value: z.number().nullable(), rank: z.number() })
  .loose();
const notableRow = z
  .object({
    metric_id: z.string(),
    label: z.string(),
    formatted: z.string(),
    reasons: z.array(z.object({ text: z.string() }).loose()),
  })
  .loose();
const page = <T extends z.ZodType>(row: T) => z.object({ data: z.array(row), meta: meta.optional() }).loose();

/** One API read, kept in saved results; null when the API isn't set up. */
async function mdGet<T extends z.ZodType>(
  ctx: ReportContext,
  path: string,
  query: Record<string, string | undefined>,
  schema: T,
): Promise<z.infer<T> | null> {
  const [base, key] = await Promise.all([
    getOptionalEnvValue("MI_API_BASE"),
    getOptionalEnvValue("MI_API_KEY"),
  ]);
  if (!base || !key) return null;
  const url = new URL(path, base);
  for (const [k, v] of Object.entries(query)) if (v) url.searchParams.set(k, v);
  const requestKey = `maryland:${url.pathname}${url.search}`;
  return ctx.once(requestKey, async () => {
    const saved = await SavedResultRepository.getNewest(ctx.project.id, [requestKey]).catch(() => null);
    if (saved && Date.now() - Date.parse(saved.fetchedAt) < KEEP_DAYS * 86_400_000) {
      const parsed = schema.safeParse(saved.payload);
      if (parsed.success) return parsed.data;
    }
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Maryland data API ${res.status}`);
    const payload: unknown = await res.json();
    const parsed = schema.parse(payload);
    await SavedResultRepository.save({
      projectId: ctx.project.id,
      kind: "maryland_data",
      target: url.pathname,
      requestKey,
      payload,
      fetchedAt: new Date().toISOString(),
      market: { locationCode: null, locationName: null, languageCode: null, reportedLocationCode: null, reportedLocationName: null },
    }).catch((error: unknown) => console.error("report-block.maryland save failed:", error));
    return parsed;
  });
}

/** The block's place, else the ZIP in a Google Maps tracker's address. */
async function readPlace(block: ReportBlock, ctx: ReportContext) {
  let q = block.options?.place?.trim();
  if (!q) {
    const local = await readLocal(ctx).catch(() => null);
    q = local?.detail.tracker.address?.match(/\b2[01]\d{3}\b/)?.[0];
  }
  if (!q) return null;
  if (/^(zip|county|city|place|zcta|state):/.test(q)) {
    const one = await mdGet(ctx, `/v1/places/${encodeURIComponent(q)}`, {}, z.object({ data: placeRow }).loose());
    return one?.data ?? null;
  }
  const found = await mdGet(ctx, "/v1/places", { q, limit: "5" }, page(placeRow));
  return found?.data[0] ?? null;
}

async function readMetrics(ctx: ReportContext) {
  const list = await mdGet(ctx, "/v1/metrics", {}, page(metricRow));
  return new Map((list?.data ?? []).map((m) => [m.metric_id, m]));
}

function format(value: number | null, unit: string) {
  if (value === null) return "–";
  if (unit === "usd") return `$${num(value)}`;
  if (unit === "percent") return `${num(value, 1)}%`;
  if (unit.startsWith("per_")) return `${num(value, 1)} per ${unit.slice(4).replaceAll("_", " ").replace(/^1000\b/, "1,000")}`;
  if (unit === "year") return String(Math.round(value));
  return num(value, value % 1 ? 1 : 0);
}

type Ready = {
  place: z.infer<typeof placeRow>;
  values: (z.infer<typeof valueRow> & { label: string })[];
  release: string | null;
};

async function withPlace(
  block: ReportBlock,
  ctx: ReportContext,
  draw: (data: Ready, base: Resolved) => Resolved | Promise<Resolved>,
): Promise<Resolved> {
  try {
    if (!(await getOptionalEnvValue("MI_API_KEY"))) return notConnected(NOT_CONNECTED);
    const place = await readPlace(block, ctx);
    if (!place) return empty(NO_PLACE);
    const [values, metrics] = await Promise.all([
      mdGet(
        ctx,
        `/v1/places/${encodeURIComponent(place.geo_id)}/values`,
        { publishable: "true", include: "comparisons", limit: "200" },
        page(valueRow),
      ),
      readMetrics(ctx),
    ]);
    const rows = (values?.data ?? []).flatMap((row) => {
      const metric = metrics.get(row.metric_id);
      return metric && row.value !== null ? [{ ...row, label: metric.label }] : [];
    });
    if (rows.length === 0) return empty(`No Maryland data is published for ${place.display_name} yet.`);
    const asOf = sortBy(rows.flatMap((r) => (r.as_of ? [r.as_of] : [])), [(d) => d, "desc"])[0] ?? null;
    const base: Resolved = {
      state: "ready",
      date: asOf,
      facts: rows.slice(0, 30).map(
        (r) =>
          `${place.display_name}, ${r.label} (${r.period}): ${format(r.value, r.unit)}${r.comparisons?.county?.value != null ? `; county ${format(r.comparisons.county.value, r.unit)}` : ""}${r.comparisons?.state?.value != null ? `; Maryland ${format(r.comparisons.state.value, r.unit)}` : ""}.`,
      ),
      method: {
        label: "Maryland data",
        detail: `Maryland Insights public records${values?.meta?.release ? ` · release ${values.meta.release}` : ""}${asOf ? ` · as of ${fullDay(asOf)}` : ""}`,
      },
    };
    return await draw({ place, values: rows, release: values?.meta?.release ?? null }, base);
  } catch (error) {
    console.error("report-block.maryland failed:", error);
    return notConnected("Maryland data couldn't be read just now.");
  }
}

const compareLine = (r: Ready["values"][number]) =>
  [
    r.comparisons?.county?.value != null ? `County ${format(r.comparisons.county.value, r.unit)}` : "",
    r.comparisons?.state?.value != null ? `Maryland ${format(r.comparisons.state.value, r.unit)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

const isAcs = (id: string) => id.startsWith("acs_");
const isBusiness = (label: string) => /business|establishment|employ/i.test(label);

export function mdFacts(block: ReportBlock, ctx: ReportContext) {
  return withPlace(block, ctx, ({ place, values }, base) => {
    const rows = values.filter((r) => !isAcs(r.metric_id) && !isBusiness(r.label)).slice(0, 8);
    if (rows.length === 0) return empty(`No home or property data is published for ${place.display_name}.`);
    const tiles: Tile[] = rows.map((r) => ({ label: r.label, value: format(r.value, r.unit), change: { rest: compareLine(r) } }));
    return { ...base, title: `Facts for ${place.display_name}`, body: <Tiles tiles={tiles} /> };
  });
}

export function mdCompare(block: ReportBlock, ctx: ReportContext) {
  return withPlace(block, ctx, ({ place, values }, base) => {
    const rows = values.filter((r) => isAcs(r.metric_id)).slice(0, block.options?.limit ?? 8);
    if (rows.length === 0) return empty(`No Census figures are published for ${place.display_name}.`);
    return {
      ...base,
      title: `${place.display_name}, county and Maryland`,
      caption: `Census ACS ${rows[0]?.period ?? ""}`,
      body: (
        <Table
          rows={rows}
          columns={[
            { header: "", cell: (r) => r.label },
            { header: place.display_name, right: true, cell: (r) => <b>{format(r.value, r.unit)}</b> },
            { header: "County", right: true, cell: (r) => format(r.comparisons?.county?.value ?? null, r.unit) },
            { header: "Maryland", right: true, cell: (r) => format(r.comparisons?.state?.value ?? null, r.unit) },
          ]}
        />
      ),
    };
  });
}

export function mdBusiness(block: ReportBlock, ctx: ReportContext) {
  return withPlace(block, ctx, ({ place, values }, base) => {
    const rows = values.filter((r) => isBusiness(r.label)).slice(0, 4);
    if (rows.length === 0) return empty(`No business counts are published for ${place.display_name}.`);
    const tiles: Tile[] = rows.map((r) => ({ label: r.label, value: format(r.value, r.unit), change: { rest: compareLine(r) } }));
    return { ...base, title: `Local businesses, ${place.display_name}`, caption: rows[0]?.period, body: <Tiles tiles={tiles} /> };
  });
}

export function mdRanking(block: ReportBlock, ctx: ReportContext) {
  return withPlace(block, ctx, async ({ place, values }, base) => {
    const metric = block.options?.metric?.trim() || values.find((r) => r.metric_id === "homes_count")?.metric_id || values[0]?.metric_id;
    if (!metric) return empty("Pick what to rank the places by.");
    const label = values.find((r) => r.metric_id === metric)?.label ?? metric;
    const ranked = await mdGet(
      ctx,
      `/v1/metrics/${encodeURIComponent(metric)}/rankings`,
      { within: place.county_id ?? undefined, place_type: "zip", limit: String(block.options?.limit ?? 10) },
      page(rankRow),
    );
    const rows = ranked?.data ?? [];
    if (rows.length === 0) return empty(`No ranking of ${label.toLowerCase()} is published here.`);
    return {
      ...base,
      title: `${label}: where places rank`,
      facts: [...(base.facts ?? []), ...rows.map((r) => `${r.display_name} ranks #${r.rank} for ${label.toLowerCase()} (${num(r.value ?? 0)}).`)],
      body: (
        <Table
          rows={rows}
          me={(r) => r.geo_id === place.geo_id}
          columns={[
            { header: "#", cell: (r) => r.rank },
            { header: "Place", cell: (r) => r.display_name },
            { header: label, right: true, cell: (r) => <b>{r.value === null ? "–" : num(r.value)}</b> },
          ]}
        />
      ),
    };
  });
}

export function mdStandout(block: ReportBlock, ctx: ReportContext) {
  return withPlace(block, ctx, async ({ place }, base) => {
    const notable = await mdGet(ctx, `/v1/content/notable/${encodeURIComponent(place.geo_id)}`, {}, page(notableRow));
    const rows = (notable?.data ?? []).slice(0, block.options?.limit ?? 4);
    if (rows.length === 0) return empty(`Nothing about ${place.display_name} stands out from its county.`);
    return {
      ...base,
      title: `What stands out in ${place.display_name}`,
      facts: [...(base.facts ?? []), ...rows.flatMap((r) => r.reasons.map((reason) => `${r.label} in ${place.display_name}: ${r.formatted}; ${reason.text}.`))],
      body: (
        <ul className="lst2">
          {rows.map((r) => (
            <li key={r.metric_id}>
              {r.label}: {r.formatted}
              <span>{r.reasons[0]?.text ?? ""}</span>
            </li>
          ))}
        </ul>
      ),
    };
  });
}
