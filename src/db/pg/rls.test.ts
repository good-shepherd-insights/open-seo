import { readdirSync, readFileSync } from "node:fs";
import postgres from "postgres";
import { sort } from "remeda";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Applies every pg migration and drizzle/pg-rls.sql to an empty Postgres,
// then reads as the request role (seo_app). Needs a disposable database:
// CI starts one (.github/workflows/ci.yml); locally, set RLS_TEST_DATABASE_URL.
const url = process.env.RLS_TEST_DATABASE_URL;

// The same upsert WriteLock.take runs, on a lock carried over without a
// project: its tenant takes it and fills project_id; no other tenant can.
const take = (tx: postgres.TransactionSql, projectId: string) =>
  tx<{ key: string; project_id: string }[]>`
    insert into write_locks (key, project_id, locked_until)
    values ('project-a:sitemap:sc-domain:a.example', ${projectId}, '2999-01-01')
    on conflict (key) do update
      set project_id = excluded.project_id, locked_until = excluded.locked_until
      where write_locks.locked_until < '2026-12-17'
    returning key, project_id`;

describe.skipIf(!url)("pg row-level security", () => {
  const sql = postgres(url ?? "", { max: 1, onnotice: () => {} });

  beforeAll(async () => {
    await sql.unsafe(
      "drop schema if exists public cascade; create schema public;",
    );
    const files = sort(
      readdirSync("drizzle/pg").filter((file) => file.endsWith(".sql")),
      (a, b) => a.localeCompare(b),
    );
    for (const file of files) {
      await sql.unsafe(
        readFileSync(`drizzle/pg/${file}`, "utf8").replaceAll(
          "--> statement-breakpoint",
          "",
        ),
      );
    }
    await sql.unsafe(readFileSync("drizzle/pg-rls.sql", "utf8"));
    await sql.unsafe(`
      insert into organization (id, name, slug, created_at) values
        ('org-a', 'A', 'a', now()), ('org-b', 'B', 'b', now());
      insert into projects (id, organization_id, name) values
        ('project-a', 'org-a', 'A'), ('project-b', 'org-b', 'B');
      insert into write_locks (key, project_id, locked_until) values
        ('project-a:indexnow:a.example', 'project-a', '2999-01-01'),
        ('project-b:indexnow:b.example', 'project-b', '2999-01-01'),
        ('gone:sitemap:sc-domain:old.example', null, '2999-01-01'),
        ('project-a:sitemap:sc-domain:a.example', null, '2000-01-01');
      insert into indexnow_submissions (id, project_id, sent_by, source, host,
        url_count, urls_json, attestation_version, attested, outcome, created_at)
        values ('s1', 'project-a', 'user-2', 'app', 'a.example', 1, '[]', 'v', true, 'received', '2026-12-17');
      insert into google_write_attempts (id, project_id, sent_by, kind, site_url,
        target_url, attestation_version, attested, result, created_at)
        values ('g1', 'project-a', 'user-2', 'sitemap', 'sc-domain:a.example',
          'https://a.example/sitemap.xml', 'v', true, 'submitted', '2026-12-17');
    `);
  });

  afterAll(async () => {
    await sql.end();
  });

  /** Runs a read as a member of `org` (user-1), the way withTenant does. */
  async function asTenant<T>(
    org: string,
    read: (tx: postgres.TransactionSql) => Promise<T>,
  ) {
    return sql.begin(async (tx) => {
      await tx.unsafe("set local role seo_app");
      await tx`select set_config('app.org', ${org}, true), set_config('app.user', 'user-1', true)`;
      return read(tx);
    });
  }

  it("shows a tenant only its own projects' locks, and an orphan lock to none", async () => {
    const keys = await asTenant(
      "org-a",
      (tx) => tx<{ key: string }[]>`select key from write_locks order by key`,
    );
    expect(keys.map((row) => row.key)).toEqual([
      "project-a:indexnow:a.example",
      "project-a:sitemap:sc-domain:a.example",
    ]);
  });

  it("lets another tenant neither see nor take a carried-over lock", async () => {
    const seen = await asTenant(
      "org-b",
      (tx) => tx<{ key: string }[]>`select key from write_locks`,
    );
    expect(seen.map((row) => row.key)).toEqual([
      "project-b:indexnow:b.example",
    ]);
    await expect(
      asTenant("org-b", (tx) => take(tx, "project-b")),
    ).rejects.toThrow(/row-level security/);
  });

  it("lets the project's tenant take a carried-over lock", async () => {
    const taken = await asTenant("org-a", (tx) => take(tx, "project-a"));
    expect([...taken]).toEqual([
      {
        key: "project-a:sitemap:sc-domain:a.example",
        project_id: "project-a",
      },
    ]);
  });

  it("shares a project's IndexNow history and Google submits with its other members", async () => {
    const [indexnow, google] = await asTenant("org-a", (tx) =>
      Promise.all([
        tx<{ id: string }[]>`select id from indexnow_submissions`,
        tx<{ id: string }[]>`select id from google_write_attempts`,
      ]),
    );
    expect(indexnow.map((row) => row.id)).toEqual(["s1"]);
    expect(google.map((row) => row.id)).toEqual(["g1"]);
    const other = await asTenant(
      "org-b",
      (tx) => tx`select id from indexnow_submissions`,
    );
    expect(other).toHaveLength(0);
  });
});
