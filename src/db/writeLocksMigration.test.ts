import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { sort } from "remeda";
import { describe, expect, it } from "vitest";

const LOCKS_MIGRATIONS = [
  "0096_lumpy_black_queen.sql",
  "0097_supreme_hairball.sql",
];

/** Runs one migration file, its statements in order. */
function apply(database: DatabaseSync, name: string) {
  database.exec(
    readFileSync(`drizzle/sqlite/${name}`, "utf8").replaceAll(
      "--> statement-breakpoint",
      "",
    ),
  );
}

describe("0096-0097 write_locks migrations", () => {
  it("keeps every lock and attempt row, and locks follow their project", () => {
    const names = sort(
      readdirSync("drizzle/sqlite").filter((file) => file.endsWith(".sql")),
      (a, b) => a.localeCompare(b),
    );
    const database = new DatabaseSync(":memory:");
    for (const name of names.slice(0, names.indexOf(LOCKS_MIGRATIONS[0])))
      apply(database, name);

    database.exec(`
      INSERT INTO organization (id, name, slug, created_at)
        VALUES ('organization', 'Organization', 'organization', 0);
      INSERT INTO projects (id, organization_id, name, domain)
        VALUES ('project', 'organization', 'OpenSEO', 'openseo.so');
      INSERT INTO google_write_locks (key, locked_until) VALUES
        ('project:sitemap:sc-domain:x', '2026-12-17T00:00:00.000Z'),
        ('gone:sitemap:sc-domain:y', '2026-12-17T00:00:00.000Z');
      INSERT INTO google_write_attempts
        (id, project_id, user_id, kind, site_url, target_url,
         attestation_version, attested, result, created_at)
        VALUES ('a1', 'project', 'u1', 'sitemap', 'sc-domain:x',
          'https://x/sitemap.xml', 'v1', 1, 'submitted', '2026-12-16T00:00:00.000Z');
    `);
    // Earlier files switch foreign keys off; D1 keeps them on.
    database.exec("PRAGMA foreign_keys = on");
    for (const name of LOCKS_MIGRATIONS) apply(database, name);

    expect(
      database
        .prepare(
          "SELECT key, project_id, locked_until FROM write_locks ORDER BY key",
        )
        .all()
        .map((row) => ({ ...row })),
    ).toEqual([
      {
        key: "gone:sitemap:sc-domain:y",
        project_id: null,
        locked_until: "2026-12-17T00:00:00.000Z",
      },
      {
        key: "project:sitemap:sc-domain:x",
        project_id: null,
        locked_until: "2026-12-17T00:00:00.000Z",
      },
    ]);
    expect({
      ...database.prepare("SELECT sent_by FROM google_write_attempts").get(),
    }).toEqual({ sent_by: "u1" });

    // A new lock goes with its project (WriteLock.take sets project_id).
    database.exec(`
      UPDATE write_locks SET project_id = 'project'
        WHERE key = 'project:sitemap:sc-domain:x';
      DELETE FROM projects WHERE id = 'project';
    `);
    expect(
      database
        .prepare("SELECT key FROM write_locks")
        .all()
        .map((row) => ({ ...row })),
    ).toEqual([{ key: "gone:sitemap:sc-domain:y" }]);
  });
});
